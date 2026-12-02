import { protocolServices, type PublicSiteEntry, type SiteKind } from "@portal/contracts";
import { entryHref } from "./content.tsx";
import { Icone } from "./icone.tsx";
import { Interna } from "./interna.tsx";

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
    <Interna titulo={title} trilha={[]}>
      <div className="wrap" style={{ paddingBlock: "2rem 3rem" }}>
        {sorted.length ? (
          <ul className="servicos-para">
            {sorted.map((entry) => (
              <li key={entry.id}>
                <a href={entryHref(entry)}>
                  <Icone nome={kind === "service" ? "file-text" : "house-line"} />
                  <span>{entry.payload.title}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="vazio">
            {kind === "service" ? "Nenhum serviço publicado." : "Nenhuma unidade publicada."}
          </p>
        )}
      </div>
    </Interna>
  );
}

export function DirectoryEntry({
  entry,
  withProtocol = false,
}: {
  entry: PublicSiteEntry;
  withProtocol?: boolean;
}) {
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
  const route = service ? "servicos" : "estrutura-organizacional";
  return (
    <Interna
      titulo={payload.title}
      trilha={[{ href: "/" + route, rotulo: directorySections[route].title }]}
      busca={false}
    >
      <article className="leitura">
        <dl className="campos">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {service && withProtocol && protocolServices.some((slug) => slug === entry.slug) && (
          <p>
            <a href={"/protocolo?assunto=" + encodeURIComponent(entry.slug)}>
              Abrir requerimento deste serviço
            </a>
          </p>
        )}
      </article>
    </Interna>
  );
}
