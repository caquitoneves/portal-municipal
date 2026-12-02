import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { eq, sql } from "drizzle-orm";
import { fromDrizzle, PgBoss } from "pg-boss";
import { z } from "zod";
import { API_ENV, type Env } from "../../env.ts";
import { DatabaseService } from "../../platform/db/database.service.ts";
import { pncpProcesses } from "../../platform/db/schema/pncp.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { pncpQueueName, queueSchema } from "../../platform/queue/schema.ts";
import { appendAudit, hashPublishedContent } from "../audit/index.ts";
import { validatePncpPackage } from "./package.ts";

const jobSchema = z.object({
  orgId: z.uuid(),
  id: z.uuid(),
  actor: z.uuid(),
  ip: z.string(),
  revision: z.number().int().positive(),
});
type Job = z.infer<typeof jobSchema>;

@Injectable()
export class PncpWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private boss?: PgBoss;
  private readonly logger = new Logger(PncpWorker.name);
  constructor(
    @Inject(API_ENV) private readonly env: Env,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async onApplicationBootstrap() {
    if (!this.env.DATABASE_URL || this.env.PNCP_DEMO !== "1" || this.env.NODE_ENV === "production")
      return;
    await this.database.access();
    const boss = new PgBoss({
      connectionString: this.env.DATABASE_URL,
      schema: queueSchema,
      migrate: false,
      schedule: false,
    });
    boss.on("error", (error) => this.logger.error(error.message));
    try {
      await boss.start();
      await boss.work(pncpQueueName, { pollingIntervalSeconds: 0.5 }, async ([job]) => {
        await this.simulate(jobSchema.parse(job?.data));
      });
      this.boss = boss;
    } catch (error) {
      await boss.stop({ graceful: false });
      throw error;
    }
  }

  async enqueue(tx: OrgTransaction, job: Job) {
    if (
      !this.boss ||
      !(await this.boss.send(pncpQueueName, jobSchema.parse(job), { db: fromDrizzle(tx, sql) }))
    ) {
      throw new ServiceUnavailableException("A fila de simulação do PNCP está indisponível.");
    }
  }

  private async simulate({ orgId, id, revision, actor, ip }: Job) {
    const db = await this.database.access();
    await db.withOrg(orgId, async (tx) => {
      const [row] = await tx
        .select()
        .from(pncpProcesses)
        .where(eq(pncpProcesses.id, id))
        .for("update");
      if (!row || row.status !== "queued" || row.revision !== revision) return;
      const validated = validatePncpPackage(row.form);
      const packageHash = hashPublishedContent(row.package);
      if (!validated.package || hashPublishedContent(validated.package) !== packageHash) {
        await tx
          .update(pncpProcesses)
          .set({
            status: "error",
            revision: revision + 1,
            package: null,
            issues:
              validated.issues.length > 0
                ? validated.issues
                : [
                    {
                      field: "package",
                      message: "O pacote mudou. Valide a contratação novamente.",
                    },
                  ],
          })
          .where(eq(pncpProcesses.id, id));
        return;
      }
      const publishedAt = new Date(Date.now());
      const receipt = {
        code: "SIM-PNCP-" + id.replaceAll("-", "").toUpperCase(),
        simulatedAt: publishedAt.toISOString(),
        packageHash,
      };
      await tx
        .update(pncpProcesses)
        .set({
          status: "simulated",
          revision: revision + 1,
          publishedAt,
          receipt,
        })
        .where(eq(pncpProcesses.id, id));
      await appendAudit(
        tx,
        { orgId, userId: actor, ip, role: "publicador" },
        {
          action: "pncp.simulate",
          objectId: id,
          before: null,
          after: null,
          publishedVersion: revision + 1,
          publishedHash: hashPublishedContent([row.package, receipt, row.sourceId]),
        },
      );
    });
  }

  async onApplicationShutdown() {
    await this.boss?.stop();
  }
}
