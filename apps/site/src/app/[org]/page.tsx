import { NewsCards, entryHref } from "../../components/content.tsx";
import { portalContext } from "../../portal-context.ts";
import { publishedEntries } from "../../site-api.ts";

export default async function OrgHome({ params }: { params: Promise<{ org: string }> }) {
  const { host, profile } = await portalContext((await params).org);
  const [pages, news] = await Promise.all([
    publishedEntries(host, "page"),
    publishedEntries(host, "news"),
  ]);
  return (
    <>
      <section className="home-hero">
        <div className="portal-wrap hero-body">
          <h1>{profile.name}</h1>
          <p>Consulte informações da prefeitura e acompanhe as notícias do município.</p>
          <div className="hero-links">
            <a href="/paginas">
              Informações da prefeitura <span aria-hidden="true">↗</span>
            </a>
            <a href="/noticias">
              Notícias <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </section>
      {pages.length > 0 && (
        <section className="portal-wrap portal-section" aria-labelledby="informacoes">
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
      <section className="portal-wrap portal-section" aria-labelledby="noticias">
        <div className="section-heading">
          <h2 id="noticias">Últimas notícias</h2>
          <a href="/noticias">Ver todas as notícias</a>
        </div>
        <NewsCards entries={news.slice(0, 3)} />
      </section>
    </>
  );
}
