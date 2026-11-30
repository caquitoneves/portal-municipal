import type { PublicSiteEntry, SiteKind } from "@portal/contracts";
import { entryHref } from "./content.tsx";

export const directorySections = {
  servicos: { title: "Carta de Serviços", kind: "service" },
  "estrutura-organizacional": { title: "Estrutura organizacional", kind: "org-unit" },
} as const satisfies Record<string, { title: string; kind: SiteKind }>;

type DirectoryRoute = keyof typeof directorySections;

export function directorySection(section: string | undefined) {
  return section && Object.hasOwn(directorySections, section)
    ? directorySections[section as DirectoryRoute]
    : null;
}

export function Directory({
  title,
  kind,
  entries,
}: {
  title: string;
  kind: "service" | "org-unit";
  entries: PublicSiteEntry[];
}) {
  const sorted = [...entries].sort((a, b) =>
    a.payload.title.localeCompare(b.payload.title, "pt-BR"),
  );
  return (
    <div className="portal-wrap interior">
      <a className="back-link" href="/">
        ← Início
      </a>
      <h1>{title}</h1>
      {sorted.length ? (
        <ul className="quick-grid">
          {sorted.map((entry) => (
            <li key={entry.id}>
              <a href={entryHref(entry)}>
                {entry.payload.title}
                <span aria-hidden="true">→</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-state">
          {kind === "service" ? "Nenhum serviço publicado." : "Nenhuma unidade publicada."}
        </p>
      )}
    </div>
  );
}

export function DirectoryEntry({ entry }: { entry: PublicSiteEntry }) {
  const { payload } = entry;
  const service = payload.kind === "service";
  const fields = service
    ? [
        ["Requisitos", payload.requirements],
        ["Etapas", payload.steps],
        ["Prazo", payload.deadline],
        ["Canal de atendimento", payload.channel],
        ["Custo", payload.cost],
      ]
    : payload.kind === "org-unit"
      ? [
          ["Responsável", payload.responsible],
          ["Endereço", payload.address],
          ["Horário de atendimento", payload.hours],
          ["Contato", payload.contact],
        ]
      : [];
  const directory = directorySections[service ? "servicos" : "estrutura-organizacional"];
  return (
    <div className="portal-wrap interior">
      <nav className="breadcrumbs" aria-label="Caminho da página">
        <a href="/">Início</a>
        <span aria-hidden="true">/</span>
        <a href={service ? "/servicos" : "/estrutura-organizacional"}>{directory.title}</a>
      </nav>
      <article className="article">
        <h1>{payload.title}</h1>
        <dl className="document-body directory-fields">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </article>
    </div>
  );
}
