import {
  estimatedRadarScore,
  radarItemId,
  type RadarItem,
  type RadarItemId,
  type RadarReport,
} from "@portal/contracts";
import { desc, eq } from "drizzle-orm";
import { gazetteReleases } from "../../platform/db/schema/gazette.ts";
import type { MediaStorage } from "../../platform/storage/local-storage.ts";
import { digestPdf, pdfKey, publicationRows } from "../gazette/editions.ts";
import { dateInBahia, remainingDays } from "../../platform/attendance/terms.ts";

/** "2026-12-09" → "09/12/2026", para os textos que a pessoa lê. */
const dataBr = (iso: string) => iso.split("-").reverse().join("/");
import { orgAppearance } from "../../platform/db/schema/appearance.ts";
import { manifestations } from "../../platform/db/schema/ombudsman.ts";
import { orgModules } from "../../platform/db/schema/orgs.ts";
import { radarEvidence, radarExpiries } from "../../platform/db/schema/radar.ts";
import { sicRequests } from "../../platform/db/schema/sic.ts";
import { siteEntries } from "../../platform/db/schema/site.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { consultar, exportarCsv, exportarJson } from "../transparency/consulta.ts";
import { readPublishedScopes } from "../transparency/publication.ts";
import { procurementFindings } from "../pncp/radar.ts";
import { brokenEditorialLinks } from "./broken-links.ts";
import { alert, cycle, lrfDeadlines, rules } from "./rules.ts";

type Observation = Pick<RadarItem, "status" | "evidence"> & {
  attachment?: RadarItem["attachment"];
};
const outside = (): Observation => ({
  status: "outside",
  evidence: "Módulo inativo para este órgão.",
});
const check = (pass: boolean, evidence: string): Observation => ({
  status: pass ? "passed" : "failed",
  evidence,
});
function summarize(
  rows: readonly { deadline: string; answer: Date | undefined }[],
  today: string,
): Observation {
  if (!rows.length) return { status: "missing", evidence: "Ainda não há solicitações para medir." };
  const late = rows.filter((row) =>
    row.answer ? dateInBahia(row.answer) > row.deadline : today > row.deadline,
  ).length;
  return check(
    late === 0,
    rows.length +
      " registro(s) conferidos. " +
      late +
      " sem resposta no prazo ou respondidos com atraso.",
  );
}

export async function evaluate(
  tx: OrgTransaction,
  now: Date,
  readGazettePdf: (key: string) => ReturnType<MediaStorage["read"]>,
): Promise<{
  report: RadarReport;
  contact?: string;
  brokenLinks: ReturnType<typeof brokenEditorialLinks>;
}> {
  const today = dateInBahia(now);
  const month = today.slice(0, 7);
  const [modules, scopes, appearances, site, sic, ombudsman, evidence, documents] =
    await Promise.all([
      tx.select().from(orgModules),
      readPublishedScopes(tx),
      tx.select({ published: orgAppearance.published }).from(orgAppearance).limit(1),
      tx
        .select({
          kind: siteEntries.kind,
          slug: siteEntries.slug,
          published: siteEntries.published,
        })
        .from(siteEntries),
      tx.select({ deadline: sicRequests.deadline, history: sicRequests.history }).from(sicRequests),
      tx
        .select({ deadline: manifestations.deadline, answer: manifestations.answeredAt })
        .from(manifestations),
      tx
        .select({
          item: radarEvidence.item,
          link: radarEvidence.link,
          fileName: radarEvidence.fileName,
          confirmedAt: radarEvidence.confirmedAt,
        })
        .from(radarEvidence)
        .where(eq(radarEvidence.cycle, cycle)),
      tx.select().from(radarExpiries),
    ]);
  const active = new Set(modules.filter((row) => row.enabled).map((row) => row.module));
  const profile = appearances[0]?.published?.perfil;
  const contactEvidence = (fields: string[], path: string) => {
    const missing = fields.filter(
      (field) => !profile?.[field as keyof NonNullable<typeof profile>]?.trim(),
    );
    return check(
      missing.length === 0,
      missing.length
        ? path + " · campos vazios: " + missing.join(", ")
        : path + " · contatos e horário publicados na aparência.",
    );
  };
  const available = scopes.filter(
    ({ payload, publishedAt }) => payload.period <= month.replace("-", "") && publishedAt <= now,
  );

  function freshness(section: "receitas" | "despesas"): Observation {
    if (!active.has("transparencia")) return outside();
    const rows = available
      .filter(({ payload }) =>
        section === "receitas" ? payload.revenues.length : payload.expenses.length,
      )
      .sort(
        (a, b) =>
          b.payload.period.localeCompare(a.payload.period) ||
          b.publishedAt.getTime() - a.publishedAt.getTime(),
      );
    const latest = rows[0];
    if (!latest) return check(false, "Não há dados publicados nesta consulta.");
    const period = latest.payload.period;
    const end = new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(4)), 0))
      .toISOString()
      .slice(0, 10);
    const coverage = end < today ? end : today;
    const published = dateInBahia(latest.publishedAt);
    return check(
      remainingDays(coverage, today) <= 30 && remainingDays(published, today) <= 30,
      "Competência " +
        period.slice(4) +
        "/" +
        period.slice(0, 4) +
        ", publicada em " +
        dataBr(published) +
        ". Verificação local de 30 dias.",
    );
  }

  function exportsFor(section: "receitas" | "despesas"): Observation {
    if (!active.has("transparencia")) return outside();
    const withData = available.findLast(({ payload }) =>
      section === "receitas" ? payload.revenues.length : payload.expenses.length,
    );
    if (!withData) return check(false, "Não há linha publicada para conferir as exportações.");
    const exercise = withData.payload.period.slice(0, 4);
    const result = consultar(section, available, { exercicio: exercise }, { tudo: true });
    const json = JSON.parse(exportarJson(result)) as { linhas: unknown[] };
    const csv = exportarCsv(result);
    const pass =
      result.linhas.length > 0 &&
      json.linhas.length === result.linhas.length &&
      csv.includes(
        section === "receitas" ? '"Arrecadado no período (centavos)"' : '"Pago (centavos)"',
      );
    return check(
      pass,
      "/transparencia/" +
        section +
        " · " +
        exercise +
        " · CSV e JSON exercitados no gerador da consulta, " +
        result.linhas.length +
        " linha(s).",
    );
  }

  function document(id: RadarItemId): Observation {
    const item = evidence.find((row) => row.item === id);
    if (!item)
      return { status: "missing", evidence: "Aguardando anexo e confirmação do responsável." };
    return {
      status: item.confirmedAt ? "passed" : "review",
      evidence: item.confirmedAt
        ? "Conferência declarada pelo responsável em " + dataBr(dateInBahia(item.confirmedAt)) + "."
        : "Evidência anexada, aguardando confirmação.",
      attachment: {
        link: item.link,
        fileName: item.fileName,
        confirmedAt: item.confirmedAt?.toISOString() ?? null,
      },
    };
  }

  let gazetteFresh = outside();
  let gazetteAccessible = outside();
  if (active.has("diario-oficial")) {
    const [latest] = await publicationRows(tx)
      .orderBy(desc(gazetteReleases.year), desc(gazetteReleases.number))
      .limit(1);
    gazetteFresh = check(false, "/diario-oficial · nenhuma edição publicada.");
    gazetteAccessible = gazetteFresh;
    if (latest) {
      const edition = latest.snapshot;
      const route = "/diario-oficial/" + edition.year + "/" + edition.number;
      const age = remainingDays(edition.date, today);
      const pdf = await readGazettePdf(pdfKey(edition.id, latest.hash)).catch(() => null);
      const intact = pdf !== null && digestPdf(pdf) === latest.hash;
      gazetteFresh = check(
        age >= 0 && age <= 30,
        route + " · data da edição: " + edition.date + " · janela interna de 30 dias.",
      );
      gazetteAccessible = check(
        edition.acts.length > 0 && intact,
        route +
          " · " +
          edition.acts.length +
          " ato(s) indexados · " +
          (intact ? "PDF íntegro." : "PDF indisponível para conferência."),
      );
    }
  }
  const procurement = await procurementFindings(tx, now, active.has("licitacoes-e-contratos"));
  const units = site.filter((row) => row.kind === "org-unit" && row.published !== null).length;
  const results: Record<RadarItemId, Observation> = {
    receitas: freshness("receitas"),
    despesas: freshness("despesas"),
    "receitas-exportacao": exportsFor("receitas"),
    "despesas-exportacao": exportsFor("despesas"),
    "sic-prazos": active.has("esic")
      ? summarize(
          sic.map((row) => {
            const first = row.history.find((event) => event.kind === "answer");
            return { deadline: row.deadline, answer: first ? new Date(first.at) : undefined };
          }),
          today,
        )
      : outside(),
    "ouvidoria-prazos": active.has("ouvidoria")
      ? summarize(
          ombudsman.map((row) => ({
            deadline: row.deadline,
            answer: row.answer ?? undefined,
          })),
          today,
        )
      : outside(),
    "sic-contatos": active.has("esic")
      ? contactEvidence(["endereco", "telefone", "email", "horario"], "/acesso-a-informacao")
      : outside(),
    "ouvidoria-contatos": active.has("ouvidoria")
      ? contactEvidence(["endereco", "telefone", "horario"], "/ouvidoria")
      : outside(),
    estrutura: {
      status: "review",
      evidence:
        "/estrutura-organizacional · " +
        units +
        " unidade(s) publicadas. Conteúdo pendente de conferência.",
    },
    "relatorio-rreo": document("relatorio-rreo"),
    "relatorio-rgf": document("relatorio-rgf"),
    "diario-atualidade": gazetteFresh,
    "diario-acervo": gazetteAccessible,
    "licitacoes-prazos": procurement.deadline,
    "licitacoes-documentos": procurement.documents,
    "licitacoes-pncp": procurement.link,
  };
  const items: RadarItem[] = radarItemId.options
    .map((id) => ({ id, ...rules[id], attachment: null, ...results[id] }))
    .sort((a, b) => b.weight - a.weight);
  const alerts = [
    ...lrfDeadlines(today),
    ...documents.map((d) => alert("document", d.id, d.title, d.due, today)),
  ].sort((a, b) => a.due.localeCompare(b.due));
  return {
    report: {
      cycle,
      month,
      checkedAt: now.toISOString(),
      items,
      alerts,
      ...estimatedRadarScore(items),
    },
    contact: profile?.email || undefined,
    brokenLinks: brokenEditorialLinks(site),
  };
}
