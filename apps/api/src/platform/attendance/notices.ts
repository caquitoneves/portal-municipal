import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { sql } from "drizzle-orm";
import { fromDrizzle, PgBoss } from "pg-boss";
import { z } from "zod";
import { API_ENV, type Env } from "../../env.ts";
import { DatabaseService } from "../db/database.service.ts";
import type { OrgTransaction } from "../db/with-org.ts";
import { noticeQueueName, queueSchema } from "../queue/schema.ts";

const notice = z.object({ to: z.email(), subject: z.string(), text: z.string() });
type Notice = z.infer<typeof notice>;

@Injectable()
export class AttendanceNotices implements OnApplicationBootstrap, OnApplicationShutdown {
  private boss?: PgBoss;
  private readonly logger = new Logger(AttendanceNotices.name);

  constructor(
    @Inject(API_ENV) private readonly env: Env,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async onApplicationBootstrap() {
    const { DATABASE_URL, SIC_MAILPIT, NODE_ENV } = this.env;
    if (!DATABASE_URL || SIC_MAILPIT !== "1" || NODE_ENV === "production") return;
    await this.database.access();
    const boss = new PgBoss({
      connectionString: DATABASE_URL,
      schema: queueSchema,
      migrate: false,
      schedule: false,
    });
    boss.on("error", () => this.logger.error("Falha na fila de avisos locais."));
    try {
      await boss.start();
      await boss.work(noticeQueueName, { pollingIntervalSeconds: 0.5 }, async ([job]) => {
        const message = notice.parse(job?.data);
        const response = await fetch("http://127.0.0.1:8025/api/v1/send", {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(2500),
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            From: { Email: "atendimento@demonstracao.example" },
            To: [{ Email: message.to }],
            Subject: "[Demonstração] " + message.subject,
            Text: message.text,
          }),
        });
        if (!response.ok) throw new Error("Mailpit retornou " + response.status);
      });
      this.boss = boss;
    } catch (error) {
      await boss.stop({ graceful: false });
      throw error;
    }
  }

  get active() {
    return this.boss !== undefined;
  }

  async enqueue(tx: OrgTransaction, message: Notice) {
    if (!this.boss) return;
    if (
      !(await this.boss.send(noticeQueueName, notice.parse(message), { db: fromDrizzle(tx, sql) }))
    ) {
      throw new Error("O aviso local não pôde ser enfileirado.");
    }
  }

  async onApplicationShutdown() {
    await this.boss?.stop();
  }
}
