import type { RadarReport } from "@portal/contracts";

const criticalItems = new Set([
  "receitas",
  "despesas",
  "receitas-exportacao",
  "despesas-exportacao",
]);

export function RadarRisks({
  report,
  brokenLinks,
}: {
  report: RadarReport;
  brokenLinks: readonly { source: string; target: string }[];
}) {
  const due = report.alerts.filter(
    (alert) => alert.kind !== "document" && alert.daysLeft >= 0 && alert.daysLeft <= 30,
  );
  const failures = report.items.filter(
    (item) => item.level === "automatic" && item.status === "failed" && criticalItems.has(item.id),
  );
  return (
    <section className="radar-risks" aria-labelledby="radar-risks-title">
      <h2 id="radar-risks-title">Próximos riscos (30 dias)</h2>
      {due.length + failures.length + brokenLinks.length === 0 ? (
        <p>Nenhum prazo fiscal próximo ou falha crítica detectada no recorte.</p>
      ) : (
        <ul>
          {due.map((entry) => (
            <li key={entry.key}>
              <strong>{entry.title}</strong> · {entry.due.split("-").reverse().join("/")} (
              {entry.daysLeft === 0 ? "vence hoje" : "em " + entry.daysLeft + " dia(s)"})
            </li>
          ))}
          {failures.map((item) => (
            <li key={item.id}>
              <strong>{item.label}</strong> · {item.evidence}
            </li>
          ))}
          {brokenLinks.slice(0, 3).map(({ source, target }) => (
            <li key={source + ":" + target}>
              <strong>Link editorial indisponível</strong> · {source} aponta para {target}
            </li>
          ))}
        </ul>
      )}
      {brokenLinks.length > 3 && (
        <details>
          <summary>Ver outros links editoriais indisponíveis ({brokenLinks.length - 3})</summary>
          <ul>
            {brokenLinks.slice(3).map(({ source, target }) => (
              <li key={source + ":" + target}>
                {source} aponta para {target}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
