import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { PublicSiteEntry } from "@portal/contracts";
import {
  DocumentBody,
  documentText,
  NewsCards,
  PublishedDate,
  entryHref,
  isNews,
} from "../../../components/content.tsx";
import { portalContext } from "../../../portal-context.ts";
import { publishedEntries } from "../../../site-api.ts";

type Props = {
  params: Promise<{ org: string; path: string[] }>;
  searchParams: Promise<{ q?: string | string[] }>;
};
const sections = {
  paginas: "Páginas",
  noticias: "Notícias",
  acessibilidade: "Acessibilidade",
  "protecao-de-dados": "Proteção de dados",
  busca: "Busca",
} as const;

function sectionName(section: string | undefined) {
  return section && Object.hasOwn(sections, section)
    ? sections[section as keyof typeof sections]
    : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const {
    path: [section, slug],
  } = await params;
  if (slug) return {};
  return { title: sectionName(section) };
}

function PageTree({
  entries,
  parent = null,
}: {
  entries: PublicSiteEntry[];
  parent?: string | null;
}) {
  const branch = entries.filter((entry) => entry.parentId === parent);
  if (!branch.length) return null;
  return (
    <ul className="page-tree">
      {branch.map((entry) => (
        <li key={entry.id}>
          <a href={entryHref(entry)}>{entry.payload.title}</a>
          <PageTree entries={entries} parent={entry.id} />
        </li>
      ))}
    </ul>
  );
}

function normalized(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function containsQuery(entry: PublicSiteEntry, query: string): boolean {
  if (entry.payload.kind !== "page" && entry.payload.kind !== "news") return false;
  const content = normalized(entry.payload.title + " " + documentText(entry.payload.body));
  return normalized(query)
    .split(/\s+/)
    .every((term) => content.includes(term));
}

export default async function PortalPage({ params, searchParams }: Props) {
  const {
    org,
    path: [section, slug, ...rest],
  } = await params;
  const title = sectionName(section);
  if (!title || rest.length || (slug && section !== "paginas" && section !== "noticias"))
    notFound();
  const { host } = await portalContext(org);
  const back = slug ? (section === "paginas" ? "/paginas" : "/noticias") : "/";
  const kind = section === "paginas" ? "page" : "news";

  if (section === "protecao-de-dados")
    return (
      <div className="portal-wrap interior">
        <a className="back-link" href="/">
          ← Início
        </a>
        <h1>{title}</h1>
        <div className="document-body">
          <h2>Tradução em Libras</h2>
          <p>
            O portal consulta o servidor do VLibras do Governo Federal para oferecer tradução em
            Libras. O conteúdo do portal continua disponível se a ferramenta ficar indisponível.
          </p>
        </div>
      </div>
    );

  if (section === "acessibilidade")
    return (
      <div className="portal-wrap interior">
        <a className="back-link" href="/">
          ← Início
        </a>
        <h1>{title}</h1>
        <div className="document-body">
          <p>
            Os atalhos aparecem ao receber foco. O painel lateral oferece alto contraste e ajustes
            de texto.
          </p>
          <h2>Teclado</h2>
          <p>
            Use Tab e Shift+Tab para mudar o foco e Enter para abrir um link. Os atalhos numéricos
            dependem do navegador.
          </p>
          <ul>
            <li>1 — Conteúdo</li>
            <li>2 — Menu principal</li>
            <li>3 — Busca</li>
            <li>4 — Rodapé</li>
          </ul>
          <h2>VLibras</h2>
          <p>Acione o botão oficial na lateral ou use Abrir VLibras no painel de acessibilidade.</p>
        </div>
      </div>
    );

  if (section === "busca") {
    const { q } = await searchParams;
    const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
    const results = query
      ? (await Promise.all([publishedEntries(host, "page"), publishedEntries(host, "news")]))
          .flat()
          .filter((entry) => containsQuery(entry, query))
      : [];
    return (
      <div className="portal-wrap interior">
        <a className="back-link" href="/">
          ← Início
        </a>
        <h1>{title}</h1>
        {!query && <p>Digite um termo no campo de busca acima.</p>}
        {query &&
          (results.length === 0 ? (
            <p>Nenhum resultado para “{query}”.</p>
          ) : (
            <>
              <p>Resultados para “{query}”</p>
              <ul className="page-tree">
                {results.map((entry) => (
                  <li key={entry.id}>
                    <a href={entryHref(entry)}>{entry.payload.title}</a>
                  </li>
                ))}
              </ul>
            </>
          ))}
      </div>
    );
  }

  const entries = await publishedEntries(host, kind);
  if (!slug)
    return (
      <div className="portal-wrap interior">
        <a className="back-link" href="/">
          ← Início
        </a>
        <h1>{title}</h1>
        {kind === "news" ? (
          <section aria-label="Notícias publicadas">
            <NewsCards entries={entries} heading="h2" />
          </section>
        ) : entries.length ? (
          <PageTree entries={entries} />
        ) : (
          <p className="empty-state">Nenhuma página publicada.</p>
        )}
      </div>
    );

  const entry = entries.find((published) => published.slug === slug);
  if (!entry || (entry.payload.kind !== "page" && entry.payload.kind !== "news")) notFound();
  const parent = entries.find((published) => published.id === entry.parentId);
  const news = isNews(entry) ? entry.payload : null;
  return (
    <div className="portal-wrap interior">
      <nav className="breadcrumbs" aria-label="Caminho da página">
        <a href="/">Início</a>
        <span aria-hidden="true">/</span>
        <a href={back}>{title}</a>
        {parent && (
          <>
            <span aria-hidden="true">/</span>
            <a href={entryHref(parent)}>{parent.payload.title}</a>
          </>
        )}
      </nav>
      <article className="article">
        {news && (
          <p className="article-date">
            <PublishedDate date={entry.publishedAt} />
            {news.category ? " · " + news.category : ""}
          </p>
        )}
        <h1>{entry.payload.title}</h1>
        {news?.image && (
          <img
            className="article-photo"
            src={"/api/media/" + news.image.assetId}
            alt={news.image.alt}
          />
        )}
        <DocumentBody document={entry.payload.body} />
        <PageTree entries={entries} parent={entry.id} />
      </article>
    </div>
  );
}
