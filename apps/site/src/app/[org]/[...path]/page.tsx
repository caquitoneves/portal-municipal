import { SearchEmpty } from "@portal/ui";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteSlugSchema, type PublicSiteEntry } from "@portal/contracts";
import {
  contentHref,
  DocumentBody,
  NewsDates,
  Xadrez,
  entryHref,
  fotoDaNoticia,
  isNews,
} from "../../../components/content.tsx";
import { Interna } from "../../../components/interna.tsx";
import { visibleAppearance } from "../../../appearance.ts";
import { portalContext } from "../../../portal-context.ts";
import { Directory, DirectoryEntry, directorySection } from "../../../components/directory.tsx";
import { publishedEntries, publishedEntry, searchPortal } from "../../../site-api.ts";

type Props = {
  params: Promise<{ org: string; path: string[] }>;
  searchParams: Promise<{ q?: string | string[] }>;
};
const sections = {
  paginas: "A Prefeitura",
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
    <ul className="lista-paginas">
      {branch.map((entry) => (
        <li key={entry.id}>
          <a href={entryHref(entry)}>{entry.payload.title}</a>
          <PageTree entries={entries} parent={entry.id} />
        </li>
      ))}
    </ul>
  );
}

const atalhos = [
  ["Alt + 1", "Ir para o conteúdo da página"],
  ["Alt + 2", "Ir para o menu principal"],
  ["Alt + 3", "Ir para o campo de busca"],
  ["Alt + 4", "Ir para o rodapé"],
] as const;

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
  const demo = profile.slug === "demo";
  if (directory) {
    if (!slug) {
      const entries = await publishedEntries(host, profile.orgId, directory.kind);
      return <Directory title={directory.title} kind={directory.kind} entries={entries} />;
    }
    const entry = await publishedEntry(host, profile.orgId, directory.kind, slug);
    if (!entry || entry.payload.kind !== directory.kind) notFound();
    return (
      <DirectoryEntry
        entry={entry}
        withProtocol={
          directory.kind === "service" &&
          (await visibleAppearance(host)).modulos.includes("protocolo")
        }
      />
    );
  }
  const kind = section === "paginas" ? "page" : "news";

  if (section === "mapa-do-site") {
    const pages = await publishedEntries(host, profile.orgId, "page");
    return (
      <Interna titulo={title} trilha={[]}>
        <div className="leitura conteudo-texto">
          <ul className="lista-paginas">
            <li>
              <a href="/paginas">A Prefeitura</a>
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
      </Interna>
    );
  }

  if (section === "protecao-de-dados")
    return (
      <Interna titulo={title} trilha={[]}>
        <div className="leitura conteudo-texto">
          <h2>Cookies</h2>
          <p>
            Este site não usa cookies de rastreamento nem de publicidade. As preferências de
            acessibilidade (tamanho do texto e alto contraste) ficam guardadas só no seu navegador.
          </p>
          <h2>Tradução em Libras</h2>
          <p>
            Para oferecer a tradução do conteúdo em Libras, este site usa o VLibras, ferramenta
            gratuita do Governo Federal. Ao escolher Abrir VLibras, o seu navegador busca a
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
      </Interna>
    );

  if (section === "acessibilidade")
    return (
      <Interna titulo={title} trilha={[]}>
        <div className="leitura conteudo-texto">
          <p>
            O botão com o símbolo de acessibilidade, no canto direito da tela, abre o painel com
            tamanho do texto, alto contraste e tradução em Libras pelo VLibras.
          </p>
          <h2>Atalhos de teclado</h2>
          <p>
            Os atalhos aparecem ao usar a tecla Tab no início da página. No Firefox, use Alt + Shift
            com o número; no Safari, Control + Option.
          </p>
          <div className="tabela">
            <table>
              <thead>
                <tr>
                  <th scope="col">Atalho</th>
                  <th scope="col">O que faz</th>
                </tr>
              </thead>
              <tbody>
                {atalhos.map(([tecla, acao]) => (
                  <tr key={tecla}>
                    <td>
                      <kbd>{tecla}</kbd>
                    </td>
                    <td>{acao}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h2>Navegação</h2>
          <p>
            Use Tab e Shift + Tab para mudar o foco e Enter para abrir um link. O caminho de páginas
            aparece no topo de cada página interna.
          </p>
        </div>
      </Interna>
    );

  if (section === "busca") {
    const groups = [
      { kind: "service", label: "Serviços" },
      { kind: "page", label: "Páginas" },
      { kind: "news", label: "Notícias" },
    ] as const;
    const { q } = await searchParams;
    const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
    const results = query ? await searchPortal(host, query) : [];
    return (
      <Interna titulo={title} trilha={[]} termoBusca={query}>
        <div className="leitura conteudo-texto">
          {!query && <p>Digite um termo no campo de busca acima.</p>}
          {query &&
            (results.length === 0 ? (
              <SearchEmpty
                message={`Nenhum resultado para “${query}”. Tente outro termo ou consulte os serviços do município.`}
                actions={
                  <div className="servico-acoes">
                    <a href="/servicos">Consultar a Carta de Serviços</a>
                    <a href="#rodape">Ver contatos da Prefeitura</a>
                  </div>
                }
              />
            ) : (
              <>
                <p>Resultados para “{query}”</p>
                {groups.map(({ kind, label }) => {
                  const entries = results.filter((entry) => entry.kind === kind);
                  if (!entries.length) return null;
                  return (
                    <section key={kind} aria-labelledby={"busca-" + kind}>
                      <h2 id={"busca-" + kind}>{label}</h2>
                      <ul className="lista-paginas">
                        {entries.map((entry) => (
                          <li key={entry.id}>
                            <a href={contentHref(entry.kind, entry.slug)}>{entry.title}</a>
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
              </>
            ))}
        </div>
      </Interna>
    );
  }

  const entries = !slug || kind === "page" ? await publishedEntries(host, profile.orgId, kind) : [];
  if (!slug)
    return (
      <Interna titulo={title} trilha={[]}>
        <div className="wrap" style={{ paddingBlock: "2rem 3rem" }}>
          {kind === "news" ? (
            <div className="bloco-noticias">
              <Xadrez entries={entries} demo={demo} heading="h2" />
            </div>
          ) : entries.length ? (
            <PageTree entries={entries} />
          ) : (
            <p className="vazio">Nenhuma página publicada.</p>
          )}
        </div>
      </Interna>
    );

  const entry = await publishedEntry(host, profile.orgId, kind, slug);
  if (!entry || (entry.payload.kind !== "page" && entry.payload.kind !== "news")) notFound();
  const parent = entries.find((published) => published.id === entry.parentId);
  const trilha = [
    { href: kind === "news" ? "/noticias" : "/paginas", rotulo: title },
    ...(parent ? [{ href: entryHref(parent), rotulo: parent.payload.title }] : []),
  ];
  if (!isNews(entry))
    return (
      <Interna titulo={entry.payload.title} trilha={trilha} busca={false}>
        <article className="leitura">
          <DocumentBody document={entry.payload.body} />
          <PageTree entries={entries} parent={entry.id} />
        </article>
      </Interna>
    );

  const todas = await publishedEntries(host, profile.orgId, "news");
  const relacionadas = todas.filter((n) => n.id !== entry.id).slice(0, 2);
  const indice = Math.max(
    0,
    todas.findIndex((n) => n.id === entry.id),
  );
  const foto = fotoDaNoticia(entry, indice, demo);
  const endereco = "https://" + host + "/noticias/" + entry.slug;
  return (
    <Interna
      titulo={entry.payload.title}
      trilha={trilha}
      busca={false}
      meta={
        <>
          {entry.payload.category && <strong>{entry.payload.category}</strong>}
          <NewsDates entry={entry} showLabel />
        </>
      }
    >
      <article className="leitura">
        {foto && (
          <figure>
            <img src={foto.src} alt={foto.alt} width={800} height={450} decoding="async" />
            {entry.payload.image?.alt && <figcaption>{entry.payload.image.alt}</figcaption>}
          </figure>
        )}
        <DocumentBody document={entry.payload.body} />
        <div className="compartilhar">
          <span>Compartilhar:</span>
          <a
            href={"https://wa.me/?text=" + encodeURIComponent(entry.payload.title + " " + endereco)}
          >
            WhatsApp
          </a>
          <a
            href={
              "mailto:?subject=" +
              encodeURIComponent(entry.payload.title) +
              "&body=" +
              encodeURIComponent(endereco)
            }
          >
            E-mail
          </a>
        </div>
      </article>
      {relacionadas.length > 0 && (
        <section className="relacionadas" aria-labelledby="titulo-relacionadas">
          <div className="wrap">
            <h2 className="rotulo-secao" id="titulo-relacionadas">
              Notícias relacionadas
            </h2>
            <div className="bloco-noticias">
              <Xadrez entries={relacionadas} demo={demo} inicio={indice + 1} />
            </div>
          </div>
        </section>
      )}
    </Interna>
  );
}
