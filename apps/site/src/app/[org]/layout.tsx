import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { AccessibilityBar } from "../../components/accessibility.tsx";
import { portalContext } from "../../portal-context.ts";
import { publishedEntries } from "../../site-api.ts";
import { readableBrand } from "../../theme.ts";

type Props = { params: Promise<{ org: string }> };
const builtInPaths = new Set(["/", "/paginas", "/noticias", "/acessibilidade", "/busca"]);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { profile } = await portalContext((await params).org);
  return {
    title: { default: profile.name, template: "%s | " + profile.name },
    description: "Informações institucionais e notícias de " + profile.name + ".",
  };
}

export default async function PortalLayout({ children, params }: Props & { children: ReactNode }) {
  const { host, profile } = await portalContext((await params).org);
  const menus = await publishedEntries(host, "menu");
  const links = menus.flatMap(({ payload }) => (payload.kind === "menu" ? payload.links : []));
  const optionalLinks = links.filter(
    ({ href }) =>
      (href.startsWith("https://") ||
        href.startsWith("http://") ||
        /^\/(?:paginas|noticias)\/[a-z0-9-]+$/.test(href)) &&
      !builtInPaths.has(href),
  );
  return (
    <div
      className="portal"
      style={{ "--portal-brand": readableBrand(profile.theme.primary) } as CSSProperties}
    >
      <header>
        <AccessibilityBar />
        <div className="brand-strip">
          <div className="portal-wrap brand-row">
            <a className="brand-link" href="/">
              <span className="brand-mark" aria-hidden="true">
                {profile.name
                  .split(/\s+/)
                  .filter((word) => word.length > 2)
                  .map((word) => word[0])
                  .slice(0, 3)
                  .join("")
                  .toUpperCase()}
              </span>
              <span>{profile.name}</span>
            </a>
            <form className="site-search" role="search" action="/busca">
              <label className="sr-only" htmlFor="busca">
                Buscar páginas e notícias
              </label>
              <input
                type="search"
                id="busca"
                name="q"
                placeholder="O que você procura?"
                required
                maxLength={100}
              />
              <button type="submit">Buscar</button>
            </form>
          </div>
        </div>
        <nav className="menu-band" id="menu" tabIndex={-1} aria-label="Menu principal">
          <ul className="portal-wrap menu-links">
            <li>
              <a href="/">Início</a>
            </li>
            <li>
              <a href="/paginas">Páginas</a>
            </li>
            <li>
              <a href="/noticias">Notícias</a>
            </li>
            {optionalLinks.map(({ href, label }, index) => (
              <li key={index}>
                <a href={href}>{label}</a>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main className="portal-main" id="conteudo" tabIndex={-1}>
        {children}
      </main>
      <footer className="portal-footer" id="rodape" tabIndex={-1}>
        <div className="portal-wrap footer-row">
          <div>
            <strong>{profile.name}</strong>
            <p>Portal institucional</p>
          </div>
          <nav aria-label="Links do rodapé">
            <a href="/acessibilidade">Acessibilidade</a>
            <a href="#conteudo">Voltar ao conteúdo</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
