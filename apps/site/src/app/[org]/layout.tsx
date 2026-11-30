import type { Metadata } from "next";
import type { ReactNode } from "react";
import { modulosBarra, type Appearance } from "@portal/contracts";
import { Acessibilidade, scriptPreferencias } from "../../components/acessibilidade.tsx";
import { Icone } from "../../components/icone.tsx";
import { portalContext } from "../../portal-context.ts";
import { publishedEntries } from "../../site-api.ts";
import { appearanceStyle, filtrosDuotone, visibleAppearance } from "../../appearance.ts";

type Props = { params: Promise<{ org: string }> };
const builtInPaths = new Set([
  "/",
  "/paginas",
  "/noticias",
  "/servicos",
  "/acessibilidade",
  "/busca",
  "/protecao-de-dados",
  "/mapa-do-site",
  "/estrutura-organizacional",
]);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { profile } = await portalContext((await params).org);
  return {
    title: { default: profile.name, template: "%s | " + profile.name },
    description: "Serviços, notícias e informações institucionais de " + profile.name + ".",
  };
}

/** Marca oficial (brasão e nome num só arquivo); sem ela, o brasão com o nome em texto. */
function Marca({
  appearance,
  name,
  fundoEscuro = false,
}: {
  appearance: Appearance;
  name: string;
  fundoEscuro?: boolean;
}) {
  const marca = fundoEscuro ? (appearance.marcaEscura ?? appearance.marca) : appearance.marca;
  if (marca) {
    const placa = fundoEscuro && !appearance.marcaEscura;
    return (
      <a className={"marca" + (placa ? " marca-placa" : "")} href="/">
        <img
          className="marca-imagem"
          src={"/api/media/" + marca.assetId}
          alt={name + ", página inicial"}
          height={58}
        />
      </a>
    );
  }
  return (
    <a className="marca" href="/">
      {appearance.brasao ? (
        <img className="brasao" src={"/api/media/" + appearance.brasao.assetId} alt="" />
      ) : null}
      <strong>{name}</strong>
    </a>
  );
}

export default async function PortalLayout({ children, params }: Props & { children: ReactNode }) {
  const { host, profile } = await portalContext((await params).org);
  const [{ appearance, modulos }, menus] = await Promise.all([
    visibleAppearance(host),
    publishedEntries(host, profile.orgId, "menu"),
  ]);
  const links = menus.flatMap(({ payload }) => (payload.kind === "menu" ? payload.links : []));
  const optional = links.filter(
    ({ href }) =>
      !builtInPaths.has(href) &&
      (/^https:\/\//i.test(href) || /^\/(?:paginas|noticias)\/[a-z0-9-]+$/.test(href)),
  );
  // Link de módulo inativo não aparece (§5.1): só entra o que tem endereço e módulo ativo.
  const barra = modulosBarra.flatMap(({ modulo, rotulo }) => {
    const href = appearance.links[modulo];
    return href && (/^https:\/\//i.test(href) || modulos.includes(modulo))
      ? [{ modulo, href, rotulo }]
      : [];
  });
  const link = (modulo: string) => barra.find((item) => item.modulo === modulo);
  const duotone = filtrosDuotone(appearance);
  const { perfil } = appearance;
  const demo = profile.slug === "demo" || profile.slug === "isolamento";
  return (
    <div className={"portal capa-" + appearance.capa} style={appearanceStyle(appearance)}>
      <script dangerouslySetInnerHTML={{ __html: scriptPreferencias }} />
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        focusable="false"
        style={{ position: "absolute" }}
      >
        {(
          [
            ["duotone-capa", duotone.capa],
            ["duotone-foto", duotone.foto],
          ] as const
        ).map(([id, tabela]) => (
          <filter key={id} id={id} colorInterpolationFilters="sRGB">
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncR type="table" tableValues={tabela[0]} />
              <feFuncG type="table" tableValues={tabela[1]} />
              <feFuncB type="table" tableValues={tabela[2]} />
            </feComponentTransfer>
          </filter>
        ))}
      </svg>
      <nav className="pular" aria-label="Atalhos de teclado">
        <a href="#conteudo" accessKey="1">
          Ir para o conteúdo
        </a>
        <a href="#menu" accessKey="2">
          Ir para o menu
        </a>
        <a href="/busca#busca" accessKey="3">
          Ir para a busca
        </a>
        <a href="#rodape" accessKey="4">
          Ir para o rodapé
        </a>
      </nav>
      <header>
        {barra.length > 0 && (
          <div className="barra-topo">
            <div className="wrap">
              <nav aria-label="Acesso à informação">
                <ul>
                  {barra.map(({ href, rotulo }, i) => (
                    <li className={i >= 3 ? "so-largo" : undefined} key={rotulo}>
                      <a href={href}>{rotulo}</a>
                    </li>
                  ))}
                </ul>
              </nav>
              {barra.length > 3 && (
                <details className="gov-mais">
                  <summary>Mais</summary>
                  <ul aria-label="Mais links de acesso à informação">
                    {barra.slice(3).map(({ href, rotulo }) => (
                      <li key={rotulo}>
                        <a href={href}>{rotulo}</a>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </div>
        )}
        <div className="cabecalho">
          <div className="wrap">
            <Marca appearance={appearance} name={profile.name} />
            <nav className="menu" id="menu" tabIndex={-1} aria-label="Menu principal">
              <a href="/servicos">Serviços</a>
              <a href="/noticias">Notícias</a>
              {link("transparencia") && <a href={link("transparencia")!.href}>Transparência</a>}
              <a href="/paginas">A Prefeitura</a>
              {optional.map(({ href, label }, index) => (
                <a key={index} href={href}>
                  {label}
                </a>
              ))}
            </nav>
          </div>
        </div>
      </header>
      <main className="portal-main" id="conteudo" tabIndex={-1}>
        {children}
      </main>
      <footer className="rodape" id="rodape" tabIndex={-1}>
        <div className="wrap">
          <div className="rodape-grade">
            <div className="rodape-orgao">
              <Marca appearance={appearance} name={profile.name} fundoEscuro />
              {Object.keys(perfil).length > 0 && (
                <ul className="contatos">
                  {perfil.endereco && (
                    <li>
                      <Icone nome="map-pin" />
                      {perfil.endereco}
                    </li>
                  )}
                  {perfil.horario && (
                    <li>
                      <Icone nome="clock" />
                      {perfil.horario}
                    </li>
                  )}
                  {perfil.telefone && (
                    <li>
                      <Icone nome="phone" />
                      {perfil.telefone}
                    </li>
                  )}
                  {perfil.email && (
                    <li>
                      <Icone nome="envelope-simple" />
                      <a href={"mailto:" + perfil.email}>{perfil.email}</a>
                    </li>
                  )}
                </ul>
              )}
            </div>
            <nav aria-labelledby="rodape-participacao">
              <h2 id="rodape-participacao">Participação</h2>
              <ul>
                {link("ouvidoria") && (
                  <li>
                    <a href={link("ouvidoria")!.href}>Ouvidoria</a>
                  </li>
                )}
                {link("esic") && (
                  <li>
                    <a href={link("esic")!.href}>e-SIC: pedido de informação</a>
                  </li>
                )}
                <li>
                  <a href="/servicos">Carta de Serviços</a>
                </li>
              </ul>
            </nav>
            <nav aria-labelledby="rodape-informacao">
              <h2 id="rodape-informacao">Informação</h2>
              <ul>
                {barra
                  .filter(({ modulo }) => modulo !== "ouvidoria" && modulo !== "esic")
                  .map(({ href, rotulo }) => (
                    <li key={rotulo}>
                      <a href={href}>{rotulo}</a>
                    </li>
                  ))}
                <li>
                  <a href="/noticias">Notícias</a>
                </li>
              </ul>
            </nav>
            <nav aria-labelledby="rodape-institucional">
              <h2 id="rodape-institucional">Institucional</h2>
              <ul>
                <li>
                  <a href="/paginas">A Prefeitura</a>
                </li>
                <li>
                  <a href="/estrutura-organizacional">Estrutura organizacional</a>
                </li>
                <li>
                  <a href="/protecao-de-dados">Proteção de dados (LGPD)</a>
                </li>
                <li>
                  <a href="/acessibilidade">Acessibilidade</a>
                </li>
                <li>
                  <a href="/mapa-do-site">Mapa do site</a>
                </li>
              </ul>
            </nav>
          </div>
          <div className="radar">
            <span>{demo ? "Ambiente de demonstração. Informações fictícias." : profile.name}</span>
            <a href="https://radardatransparencia.atricon.org.br/">
              Radar da Transparência Pública <Icone nome="arrow-right" />
            </a>
          </div>
        </div>
      </footer>
      <Acessibilidade />
      {/* Trecho oficial do VLibras Widget (documentação 7.0.0):
          https://vlibras.gov.br/doc/widget/installation/webpageintegration.html
          Carrega sem bloquear a página; se o servidor não responder, o site segue normal. */}
      <script src="https://vlibras.gov.br/app/vlibras-plugin.js" async />
    </div>
  );
}
