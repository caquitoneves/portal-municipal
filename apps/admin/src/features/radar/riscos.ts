import type { RadarReport } from "@portal/contracts";

const criticalItems = new Set([
  "receitas",
  "despesas",
  "receitas-exportacao",
  "despesas-exportacao",
]);

/** Riscos dos próximos 30 dias: prazos fiscais, falhas críticas e links quebrados. */
export function radarRisks(
  report: RadarReport,
  brokenLinks: readonly { source: string; target: string }[],
) {
  const due = report.alerts.filter(
    (alert) => alert.kind !== "document" && alert.daysLeft >= 0 && alert.daysLeft <= 30,
  );
  const failures = report.items.filter(
    (item) => item.level === "automatic" && item.status === "failed" && criticalItems.has(item.id),
  );
  return { due, failures, total: due.length + failures.length + brokenLinks.length };
}
