import type { RadarItem } from "@portal/contracts";
import { and, eq, gte, lte } from "drizzle-orm";
import { calendar } from "../../platform/attendance/calendar.ts";
import { countBusinessDays, dateInBahia } from "../../platform/attendance/terms.ts";
import { pncpProcesses } from "../../platform/db/schema/pncp.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import { pdfSummary } from "./package.ts";

type Finding = Pick<RadarItem, "status" | "evidence">;
export async function procurementFindings(
  tx: OrgTransaction,
  now: Date,
  enabled: boolean,
): Promise<{
  deadline: Finding;
  documents: Finding;
  link: Finding;
}> {
  const uniform = (finding: Finding) => ({ deadline: finding, documents: finding, link: finding });
  if (!enabled) return uniform({ status: "outside", evidence: "Módulo inativo para este órgão." });
  const start = new Date(now.getTime() - 30 * 86_400_000);
  const records = await tx
    .select({
      form: pncpProcesses.form,
      publishedAt: pncpProcesses.publishedAt,
      package: pncpProcesses.package,
    })
    .from(pncpProcesses)
    .where(
      and(
        eq(pncpProcesses.status, "simulated"),
        gte(pncpProcesses.publishedAt, start),
        lte(pncpProcesses.publishedAt, now),
      ),
    );
  if (!records.length)
    return uniform({
      status: "missing",
      evidence:
        "/licitacoes-e-contratos · nenhuma contratação publicada localmente nos últimos 30 dias.",
    });

  const holidays = await calendar(tx, dateInBahia(start));
  let within = 0;
  let withFiles = 0;
  for (const row of records) {
    if (!row.publishedAt || !row.package) continue;
    const { closing, modality, items } = row.form;
    const required = modality === "dispensa" ? 3 : items.some((item) => item.type === "S") ? 10 : 8;
    if (countBusinessDays(dateInBahia(row.publishedAt), closing.slice(0, 10), holidays) >= required)
      within++;
    if (
      pdfSummary(row.form.notice)?.sha256 === row.package.documento.sha256 &&
      pdfSummary(row.form.reference)?.sha256 === row.package.anexo.sha256
    )
      withFiles++;
  }
  return {
    deadline: {
      status: within === records.length ? "passed" : "failed",
      evidence:
        "/licitacoes-e-contratos · " +
        within +
        " de " +
        records.length +
        " publicações locais atingiram a antecedência de referência. Janela de amostragem de 30 dias.",
    },
    documents: {
      status: withFiles === records.length ? "passed" : "failed",
      evidence:
        "/licitacoes-e-contratos · " +
        withFiles +
        " de " +
        records.length +
        " processos com instrumento e TR íntegros.",
    },
    link: {
      status: "missing",
      evidence:
        "/licitacoes-e-contratos · recibos de simulação local. Referência oficial pendente de transmissão confirmada no PNCP.",
    },
  };
}
