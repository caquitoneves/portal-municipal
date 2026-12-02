import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { gazetteKinds, gazetteWarning, type GazetteSnapshot } from "@portal/contracts";
import { eq, sql } from "drizzle-orm";
import { fromDrizzle, PgBoss } from "pg-boss";
import { chromium } from "playwright";
import { z } from "zod";
import { API_ENV, type Env } from "../../env.ts";
import { DatabaseService } from "../../platform/db/database.service.ts";
import { gazetteEditions, gazetteReleases } from "../../platform/db/schema/gazette.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { gazetteQueueName, queueSchema } from "../../platform/queue/schema.ts";
import { LocalStorage } from "../../platform/storage/local-storage.ts";
import { appendAudit, hashPublishedContent } from "../audit/index.ts";
import { digestPdf, lockGazette, pdfKey } from "./editions.ts";

const jobInput = z.object({ orgId: z.uuid(), id: z.uuid() });
type GazetteJob = z.infer<typeof jobInput>;
const escaped = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => escaped[char as keyof typeof escaped]);

export function editionHtml(edition: GazetteSnapshot) {
  const title =
    "Ano " +
    (edition.year - 2025) +
    " · Edição nº " +
    String(edition.number).padStart(3, "0") +
    "/" +
    edition.year;
  const content = edition.acts
    .map(
      (act) => `<article>
    <h2>${escapeHtml(act.title)}</h2>
    <p class="meta">${gazetteKinds[act.kind]} · ${escapeHtml(act.department)}</p>
    ${act.correctionOf ? "<p>Errata da edição " + escapeHtml(act.correctionOf) + "</p>" : ""}
    <p class="body">${escapeHtml(act.body)}</p>
  </article>`,
    )
    .join("");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${title}</title><style>
    @page { size: A4; margin: 18mm; }
    body { font: 11pt/1.5 Arial, sans-serif; color: #172a37; }
    header { padding-bottom: 10pt; border-bottom: 2pt solid #174e78; }
    h1 { font-size: 24pt; margin: 0; } h2 { font-size: 15pt; margin-bottom: 3pt; break-after: avoid; }
    p { overflow-wrap: anywhere; } .body { white-space: pre-wrap; } .meta { margin-top: 0; }
    .warning { border: 1pt solid #174e78; padding: 8pt; }
  </style></head><body><main><header><p>${escapeHtml(edition.organization)}</p>
    <h1>Diário Oficial Eletrônico</h1><p>${title} · ${edition.date.split("-").reverse().join("/")}</p>
    <p class="warning">${gazetteWarning}</p></header>${content}</main></body></html>`;
}

@Injectable()
export class GazetteWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private boss?: PgBoss;
  private readonly logger = new Logger(GazetteWorker.name);
  constructor(
    @Inject(API_ENV) private readonly env: Env,
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(LocalStorage) private readonly storage: LocalStorage,
  ) {}

  async onApplicationBootstrap() {
    if (
      !this.env.DATABASE_URL ||
      this.env.GAZETTE_DEMO !== "1" ||
      this.env.NODE_ENV === "production"
    )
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
      await boss.work(gazetteQueueName, { pollingIntervalSeconds: 0.5 }, async ([job]) => {
        await this.publish(jobInput.parse(job?.data));
      });
      this.boss = boss;
    } catch (error) {
      await boss.stop({ graceful: false });
      throw error;
    }
  }

  async enqueue(tx: OrgTransaction, job: GazetteJob) {
    if (!this.boss)
      throw new ServiceUnavailableException("Worker do Diário de demonstração indisponível.");
    const queued = await this.boss.send(gazetteQueueName, jobInput.parse(job), {
      db: fromDrizzle(tx, sql),
    });
    if (!queued) throw new ServiceUnavailableException("Não foi possível enfileirar a edição.");
  }

  async publish({ orgId, id }: GazetteJob) {
    const access = await this.database.access();
    const release = await access.withOrg(orgId, async (tx) => {
      const [data] = await tx
        .select({ release: gazetteReleases, published: gazetteEditions.id })
        .from(gazetteReleases)
        .leftJoin(gazetteEditions, eq(gazetteEditions.id, gazetteReleases.id))
        .where(eq(gazetteReleases.id, id));
      return data && !data.published ? data.release : null;
    });
    if (!release) return;
    const browser = await chromium.launch({ timeout: 15000 });
    let pdf: Buffer;
    try {
      const page = await browser.newPage({ javaScriptEnabled: false, offline: true });
      await page.setContent(editionHtml(release.snapshot), { timeout: 10000 });
      pdf = await page.pdf({ preferCSSPageSize: true, tagged: true, outline: true });
    } finally {
      await browser.close();
    }
    if (!pdf.subarray(0, 5).equals(Buffer.from("%PDF-")) || !pdf.subarray(-64).includes("%%EOF")) {
      throw new Error("O worker produziu um PDF inválido.");
    }
    const hash = digestPdf(pdf);
    await access.withOrg(orgId, async (tx) => {
      await lockGazette(tx);
      const [existing] = await tx
        .select({ id: gazetteEditions.id })
        .from(gazetteEditions)
        .where(eq(gazetteEditions.id, id));
      if (existing) return;
      const key = pdfKey(id, hash);
      try {
        await this.storage.write(orgId, key, pdf);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      }
      if (digestPdf(await this.storage.read(orgId, key)) !== hash) {
        throw new Error("Os bytes armazenados não correspondem ao PDF gerado.");
      }
      await tx.insert(gazetteEditions).values({ orgId, id, hash, publishedAt: new Date() });
      await appendAudit(
        tx,
        { orgId, userId: release.actorId, ip: release.ip, role: "diario_responsavel" },
        {
          action: release.snapshot.acts.some((act) => act.correctionOf)
            ? "gazette.errata.publish"
            : "gazette.publish",
          objectId: id,
          before: null,
          after: null,
          publishedVersion: 1,
          publishedHash: hashPublishedContent([release.snapshot, hash]),
        },
      );
    });
  }

  async onApplicationShutdown() {
    await this.boss?.stop();
  }
}
