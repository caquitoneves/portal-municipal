import type { PublicSiteEntry } from "@portal/contracts";
import { entryHref, isNews, PublishedDate } from "../../components/content.tsx";
import { PortalSearch } from "../../components/portal-search.tsx";
import { portalContext } from "../../portal-context.ts";
import { publishedEntries } from "../../site-api.ts";
import { visibleAppearance } from "../../appearance.ts";

function Silhouette() {
  return (
    <svg
      className="ilustracao"
      viewBox="0 0 650 190"
      fill="none"
      stroke="currentColor"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 75Q135 19 257 54T650 38M0 185V136l32-23 31 23v49m7 0v-80h38v80m14 0v-67l31-26 29 26v67m-29-93V68m-7 8h14m41 176v-85l30-23 34 23v18m18 0V92h17V73h22v19h17v93m18 0v-55l29-21 28 21v55m17 0v-48l16-19h55l16 19v48m22 0v-75l27-22 30 22v75m17 0v-92l11-16 12 16v92m14 0v-56l27-20 27 20v56M0 185h650" />
    </svg>
  );
}

function NewsCard({
  entry,
  index,
  demo,
  lead = false,
}: {
  entry: PublicSiteEntry;
  index: number;
  demo: boolean;
  lead?: boolean;
}) {
  if (!isNews(entry)) return null;
  const image = entry.payload.image;
  const sample = demo
    ? ["/fotos/escola.avif", "/fotos/saude.avif", "/fotos/calcamento.avif"][index]
    : undefined;
  return (
    <article className={lead ? "cartao cartao-destaque" : "cartao"}>
      {(image || sample) && (
        <div className="cartao-foto">
          <img
            src={image ? "/api/media/" + image.assetId : sample}
            alt={image?.alt ?? ""}
            width={800}
            height={480}
            loading={lead ? "eager" : "lazy"}
            decoding="async"
          />
        </div>
      )}
      <div className="cartao-texto">
        <PublishedDate date={entry.publishedAt} />
        <h3>
          <a href={entryHref(entry)}>{entry.payload.title}</a>
        </h3>
      </div>
    </article>
  );
}

export default async function OrgHome({ params }: { params: Promise<{ org: string }> }) {
  const { host, profile } = await portalContext((await params).org);
  const [{ appearance, configured }, pages, news, services] = await Promise.all([
    visibleAppearance(host, profile.slug),
    publishedEntries(host, "page"),
    publishedEntries(host, "news"),
    publishedEntries(host, "service"),
  ]);
  const demo = profile.slug === "demo";
  const showSamples = configured || demo;
  const shortcuts = showSamples
    ? appearance.atalhos
    : services.slice(0, 6).map((entry) => ({
        rotulo: entry.payload.title,
        href: "/busca?q=" + encodeURIComponent(entry.payload.title),
      }));
  const inUse = shortcuts.length > 0;
  const lead = news[0];
  return (
    <>
      <div className="abertura">
        <section className="capa" aria-labelledby="pergunta">
          {appearance.capa === "foto" && appearance.fotoCapa && (
            <div className="capa-imagem">
              <img src={"/api/media/" + appearance.fotoCapa.assetId} alt="" fetchPriority="high" />
            </div>
          )}
          {appearance.capa === "ilustracao" && <Silhouette />}
          <div className="wrap capa-conteudo">
            <h1 id="pergunta">Encontre serviços da prefeitura</h1>
            <PortalSearch />
            {showSamples && (
              <nav className="exemplos" aria-label="Exemplos de busca">
                <span>Por exemplo</span>
                {shortcuts.slice(0, 3).map(({ rotulo, href }) => (
                  <a key={rotulo} href={href}>
                    {rotulo}
                  </a>
                ))}
              </nav>
            )}
          </div>
        </section>
      </div>
      {(inUse || lead) && (
        <div className={"wrap vitrine" + (!inUse || !lead ? " vitrine-unica" : "")}>
          {inUse && (
            <section className="atalhos-secao" aria-labelledby="titulo-atalhos">
              <div className="wrap">
                <h2 id="titulo-atalhos">Serviços mais procurados</h2>
                <ul className="atalhos">
                  {shortcuts.map(({ rotulo, href }, i) => (
                    <li key={i}>
                      <a href={href}>
                        <span>{rotulo}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}
          {lead && (
            <section className="noticia-principal" aria-labelledby="destaque-titulo">
              <h2 id="destaque-titulo">Em destaque</h2>
              <NewsCard entry={lead} index={0} demo={demo} lead />
            </section>
          )}
        </div>
      )}
      <section className="secao" id="servicos" aria-labelledby="titulo-servicos">
        <div className="wrap">
          <div className="titulo-secao">
            <h2 id="titulo-servicos">Serviços por assunto</h2>
            <a className="ver-todos" href="/busca">
              Buscar no portal <span aria-hidden="true">→</span>
            </a>
          </div>
          {showSamples ? (
            <ul className="temas">
              {appearance.temas.map(({ nome, palavras, href }, i) => (
                <li key={i}>
                  <a className="tema" href={href}>
                    <strong>{nome}</strong>
                    <span className="palavras">{palavras.join(" · ")}</span>
                  </a>
                </li>
              ))}
              <li className="so-celular">
                <a className="tema tema-todos" href="/busca">
                  <strong>Buscar no portal</strong>
                </a>
              </li>
            </ul>
          ) : services.length > 0 ? (
            <ul className="temas">
              {services.map((entry) => (
                <li key={entry.id}>
                  <a className="tema" href={"/busca?q=" + encodeURIComponent(entry.payload.title)}>
                    <strong>{entry.payload.title}</strong>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty-state">Nenhum serviço publicado.</p>
          )}
        </div>
      </section>
      {pages.length > 0 && (
        <section className="wrap portal-section" aria-labelledby="informacoes">
          <h2 id="informacoes">Informações da prefeitura</h2>
          <ul className="quick-grid">
            {pages
              .filter((entry) => !entry.parentId)
              .slice(0, 6)
              .map((entry) => (
                <li key={entry.id}>
                  <a href={entryHref(entry)}>
                    {entry.payload.title}
                    <span aria-hidden="true">→</span>
                  </a>
                </li>
              ))}
          </ul>
        </section>
      )}
      <section className="secao noticias" id="noticias" aria-labelledby="titulo-noticias">
        <div className="wrap">
          <div className="titulo-secao">
            <h2 id="titulo-noticias">{lead ? "Mais notícias" : "Notícias"}</h2>
            <a className="ver-todos" href="/noticias">
              Ver todas as notícias <span aria-hidden="true">→</span>
            </a>
          </div>
          {news.length > 1 ? (
            <ul className="cartoes">
              {news.slice(1, 3).map((entry, i) => (
                <li key={entry.id}>
                  <NewsCard entry={entry} index={i + 1} demo={demo} />
                </li>
              ))}
            </ul>
          ) : (
            !lead && <p className="empty-state">Nenhuma notícia publicada.</p>
          )}
        </div>
      </section>
    </>
  );
}
