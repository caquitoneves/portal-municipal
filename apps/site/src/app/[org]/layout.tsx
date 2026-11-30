import type { Metadata } from "next";
import type { ReactNode } from "react";
import { modulosBarra } from "@portal/contracts";
import { AccessibilityBar } from "../../components/accessibility.tsx";
import { PortalSearch } from "../../components/portal-search.tsx";
import { portalContext } from "../../portal-context.ts";
import { publishedEntries } from "../../site-api.ts";
import { appearanceStyle, visibleAppearance } from "../../appearance.ts";

type Props = { params: Promise<{ org: string }> };
const builtInPaths = new Set([
  "/",
  "/paginas",
  "/noticias",
  "/acessibilidade",
  "/busca",
  "/protecao-de-dados",
]);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { profile } = await portalContext((await params).org);
  return {
    title: { default: profile.name, template: "%s | " + profile.name },
    description: "Serviços, notícias e informações institucionais de " + profile.name + ".",
  };
}

function Crest({ asset, name, demo }: { asset?: string; name: string; demo: boolean }) {
  if (asset)
    return <img className="brasao" src={"/api/media/" + asset} alt="" width={44} height={52} />;
  if (demo)
    return (
      <svg className="brasao" viewBox="0 0 64 76" aria-hidden="true" focusable="false">
        <path fill="var(--tom1)" d="M32 2 60 12v24c0 19-12 31-28 38C16 67 4 55 4 36V12Z" />
        <path fill="var(--tom3)" d="M10 16 32 8l22 8v20c0 15-9 25-22 31-13-6-22-16-22-31Z" />
        <path fill="white" d="M22 50V34h4v-5h4v5h4v-5h4v5h4v16Z" />
        <path fill="var(--tom3)" d="M29 50v-7a3 3 0 0 1 6 0v7Z" />
        <circle fill="white" cx="32" cy="19" r="2.2" />
      </svg>
    );
  const initials = name
    .split(/\s+/)
    .filter((word) => word.length > 2)
    .map((word) => word[0])
    .slice(0, 3)
    .join("")
    .toUpperCase();
  return (
    <span className="brand-mark" aria-hidden="true">
      {initials}
    </span>
  );
}

export default async function PortalLayout({ children, params }: Props & { children: ReactNode }) {
  const { host, profile, isHome } = await portalContext((await params).org);
  const [{ appearance, modulos }, menus] = await Promise.all([
    visibleAppearance(host, profile.slug),
    publishedEntries(host, profile.orgId, "menu"),
  ]);
  const links = menus.flatMap(({ payload }) => (payload.kind === "menu" ? payload.links : []));
  const optional = links.filter(
    ({ href }) =>
      !builtInPaths.has(href) &&
      (/^https?:\/\//i.test(href) || /^\/(?:paginas|noticias)\/[a-z0-9-]+$/.test(href)),
  );
  const publicLinks = modulosBarra.flatMap(({ modulo, rotulo }) => {
    const href = appearance.links[modulo];
    return href && (/^https?:\/\//i.test(href) || modulos.includes(modulo))
      ? [{ href, rotulo }]
      : [];
  });
  const name = profile.name;
  const brand = (
    <a className="marca" href="/">
      <Crest asset={appearance.brasao?.assetId} name={name} demo={profile.slug === "demo"} />
      <strong>{name}</strong>
    </a>
  );
  return (
    <div
      className={"portal capa-" + appearance.capa}
      data-tema={appearance.tema}
      data-textura={appearance.textura ? "papel" : undefined}
      style={appearanceStyle(appearance)}
    >
      <nav className="pular" aria-label="Atalhos de teclado">
        <a href="#conteudo" accessKey="1">
          Ir para o conteúdo
        </a>
        <a href="#menu" accessKey="2">
          Ir para o menu
        </a>
        <a href="#busca" accessKey="3">
          Ir para a busca
        </a>
        <a href="#rodape" accessKey="4">
          Ir para o rodapé
        </a>
      </nav>
      <header>
        {publicLinks.length > 0 && (
          <div className="barra-topo">
            <div className="wrap">
              <nav className="barra-gov" aria-label="Acesso à informação">
                <ul className="gov-principais">
                  {publicLinks.map(({ href, rotulo }, i) => (
                    <li className={i >= 3 ? "so-largo" : undefined} key={rotulo}>
                      <a href={href}>{rotulo}</a>
                    </li>
                  ))}
                </ul>
                {publicLinks.length > 3 && (
                  <details className="gov-mais">
                    <summary>Mais</summary>
                    <ul>
                      {publicLinks.slice(3).map(({ href, rotulo }) => (
                        <li key={rotulo}>
                          <a href={href}>{rotulo}</a>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </nav>
            </div>
          </div>
        )}
        <div className="cabecalho">
          <div className="wrap">
            {brand}
            <nav className="menu portal-menu" id="menu" tabIndex={-1} aria-label="Menu principal">
              <a href="/servicos">Serviços</a>
              <a href="/noticias">Notícias</a>
              <a href="/paginas">A Prefeitura</a>
              {optional.map(({ href, label }, index) => (
                <a key={index} href={href}>
                  {label}
                </a>
              ))}
            </nav>
          </div>
        </div>
        {!isHome && (
          <div className="wrap busca-interna">
            <PortalSearch />
          </div>
        )}
      </header>
      <main className="portal-main" id="conteudo" tabIndex={-1}>
        {children}
      </main>
      <footer className="rodape" id="rodape" tabIndex={-1}>
        <div className="wrap footer-row">
          <div>
            {brand}
            {(profile.slug === "demo" || profile.slug === "isolamento") && (
              <p>Ambiente de demonstração. Informações fictícias.</p>
            )}
            {!!Object.keys(appearance.perfil).length && (
              <ul className="contatos">
                {appearance.perfil.endereco && <li>{appearance.perfil.endereco}</li>}
                {appearance.perfil.horario && <li>{appearance.perfil.horario}</li>}
                {appearance.perfil.telefone && <li>{appearance.perfil.telefone}</li>}
                {appearance.perfil.email && (
                  <li>
                    <a href={"mailto:" + appearance.perfil.email}>{appearance.perfil.email}</a>
                  </li>
                )}
              </ul>
            )}
          </div>
          <nav aria-label="Links do rodapé">
            {publicLinks.map(({ href, rotulo }) => (
              <a key={rotulo} href={href}>
                {rotulo}
              </a>
            ))}
            <a href="/estrutura-organizacional">Estrutura organizacional</a>
            <a href="/mapa-do-site">Mapa do site</a>
            <a href="/acessibilidade">Acessibilidade</a>
            <a href="/protecao-de-dados">Proteção de dados</a>
            <a href="#conteudo">Voltar ao conteúdo</a>
          </nav>
        </div>
      </footer>
      <AccessibilityBar />
    </div>
  );
}
