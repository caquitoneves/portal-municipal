import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteSlugSchema, type PublicSiteEntry } from "@portal/contracts";
import {
  DocumentBody,
  NewsCards,
  PublishedDate,
  entryHref,
  isNews,
} from "../../../components/content.tsx";
import { portalContext } from "../../../portal-context.ts";
import { Directory, DirectoryEntry, directorySection } from "../../../components/directory.tsx";
import { publishedEntries, publishedEntry, searchPortal } from "../../../site-api.ts";

type Props = {
  params: Promise<{ org: string; path: string[] }>;
  searchParams: Promise<{ q?: string | string[] }>;
};
const sections = {
  paginas: "Páginas",
  noticias: "Notícias",
  acessibilidade: "Acessibilidade",
  "protecao-de-dados": "Proteção de dados",
  "mapa-do-site": "Mapa do site",
  busca: "Busca",
} as const;

function sectionName(section: string | undefined) {
  return section && Object.hasOwn(sections, section)
    ? sections[section as keyof typeof sections]
    : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const {
    org,
    path: [section, slug],
  } = await params;
  const directory = directorySection(section);
  const kind =
    directory?.kind ?? (section === "paginas" ? "page" : section === "noticias" ? "news" : null);
  if (!slug || !kind || !siteSlugSchema.safeParse(slug).success)
    return { title: directory?.title ?? sectionName(section) };
  const { host, profile } = await portalContext(org);
  const entry = await publishedEntry(host, profile.orgId, kind, slug);
  return { title: entry?.payload.title };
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

export default async function PortalPage({ params, searchParams }: Props) {
  const {
    org,
    path: [section, slug, ...rest],
  } = await params;
  const directory = directorySection(section);
  const title = directory?.title ?? sectionName(section);
  if (
    !title ||
    rest.length ||
    (slug &&
      (!siteSlugSchema.safeParse(slug).success ||
        (!directory && section !== "paginas" && section !== "noticias")))
  )
    notFound();
  const { host, profile } = await portalContext(org);
  if (directory) {
    if (!slug) {
      const entries = await publishedEntries(host, profile.orgId, directory.kind);
      return <Directory title={directory.title} kind={directory.kind} entries={entries} />;
    }
    const entry = await publishedEntry(host, profile.orgId, directory.kind, slug);
    if (!entry || entry.payload.kind !== directory.kind) notFound();
    return <DirectoryEntry entry={entry} />;
  }
  const back = slug ? (section === "paginas" ? "/paginas" : "/noticias") : "/";
  const kind = section === "paginas" ? "page" : "news";

  if (section === "mapa-do-site") {
    const pages = await publishedEntries(host, profile.orgId, "page");
    return (
      <div className="portal-wrap interior">
        <a className="back-link" href="/">
          ← Início
        </a>
        <h1>{title}</h1>
        <div className="document-body">
          <ul>
            <li>
              <a href="/paginas">Páginas institucionais</a>
              <PageTree entries={pages} />
            </li>
            <li>
              <a href="/noticias">Notícias</a>
            </li>
            <li>
              <a href="/servicos">Carta de Serviços</a>
            </li>
            <li>
              <a href="/estrutura-organizacional">Estrutura organizacional</a>
            </li>
            <li>
              <a href="/busca">Busca</a>
            </li>
            <li>
              <a href="/acessibilidade">Acessibilidade</a>
            </li>
            <li>
              <a href="/protecao-de-dados">Proteção de dados</a>
            </li>
          </ul>
        </div>
      </div>
    );
  }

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
            Para oferecer a tradução do conteúdo em Libras, este site usa o VLibras, ferramenta
            gratuita do Governo Federal. Quando você abre uma página, o seu navegador busca a
            ferramenta no servidor do VLibras (vlibras.gov.br), que a entrega por meio do jsDelivr,
            um serviço de distribuição de arquivos usado pelo próprio governo. Nessa consulta, esses
            serviços recebem o endereço de internet do seu aparelho, como em qualquer site. A
            prefeitura não envia nenhum dado seu ao VLibras.
          </p>
          <p>
            Se o VLibras estiver fora do ar, o site continua funcionando normalmente; só a tradução
            em Libras fica indisponível.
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
    const results = query ? await searchPortal(host, query) : [];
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
                    <a href={(entry.kind === "news" ? "/noticias/" : "/paginas/") + entry.slug}>
                      {entry.title}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          ))}
      </div>
    );
  }

  const entries = !slug || kind === "page" ? await publishedEntries(host, profile.orgId, kind) : [];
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

  const entry = await publishedEntry(host, profile.orgId, kind, slug);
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
