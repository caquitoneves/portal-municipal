import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { revalidationSchema, type Revalidation } from "@portal/contracts";
import { sql } from "drizzle-orm";
import { fromDrizzle, PgBoss } from "pg-boss";
import { API_ENV, type Env } from "../../env.ts";
import { DatabaseService } from "../db/database.service.ts";
import type { OrgTransaction } from "../db/with-org.ts";
import { queueName, queueSchema } from "./schema.ts";

@Injectable()
export class RevalidationQueue implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RevalidationQueue.name);
  private boss?: PgBoss;

  constructor(
    @Inject(API_ENV) private readonly env: Env,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async onApplicationBootstrap() {
    const { DATABASE_URL, SITE_REVALIDATION_ORIGIN, SITE_REVALIDATION_TOKEN } = this.env;
    if (!DATABASE_URL || !SITE_REVALIDATION_ORIGIN || !SITE_REVALIDATION_TOKEN) return;

    // Validate the runtime role before starting a second pool for the queue.
    await this.database.access();
    const boss = new PgBoss({
      connectionString: DATABASE_URL,
      schema: queueSchema,
      migrate: false,
      schedule: false,
    });
    boss.on("error", (error) => this.logger.error(error.message));
    try {
      await boss.start();
      await boss.work(queueName, { pollingIntervalSeconds: 0.5 }, async ([job]) => {
        const response = await fetch(new URL("/api/revalidate", SITE_REVALIDATION_ORIGIN), {
          method: "POST",
          redirect: "error",
          headers: {
            authorization: "Bearer " + SITE_REVALIDATION_TOKEN,
            "content-type": "application/json",
          },
          body: JSON.stringify(revalidationSchema.parse(job?.data)),
          signal: AbortSignal.timeout(3000),
        });
        if (!response.ok) throw new Error("Revalidação do site retornou " + response.status);
      });
      this.boss = boss;
    } catch (error) {
      await boss.stop({ graceful: false });
      throw error;
    }
  }

  async enqueue(tx: OrgTransaction, publication: Revalidation) {
    if (!this.boss) return;
    const id = await this.boss.send(queueName, revalidationSchema.parse(publication), {
      db: fromDrizzle(tx, sql),
    });
    if (!id) throw new Error("A publicação não pôde ser enfileirada.");
  }

  async onApplicationShutdown() {
    await this.boss?.stop();
  }
}
