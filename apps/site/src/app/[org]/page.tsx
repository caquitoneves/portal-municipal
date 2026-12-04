import type { Appearance, Icone as NomeServico } from "@portal/contracts";
import { entryHref, fotoDaNoticia, isNews, NewsDates, Xadrez } from "../../components/content.tsx";
import { Icone } from "../../components/icone.tsx";
import { PortalSearch } from "../../components/portal-search.tsx";
import { portalContext } from "../../portal-context.ts";
import { publishedEntries } from "../../site-api.ts";
import { visibleAppearance } from "../../appearance.ts";

function Silhueta() {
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

/** Abas Cidadão/Empresa: sem JS as duas grades aparecem; com JS, setas, Home e End trocam a aba. */
const scriptAbas = `(function(){var l=document.getElementById("abas-servicos");if(!l)return;var a=[].slice.call(l.querySelectorAll('[role="tab"]'));l.hidden=false;function at(x,f){a.forEach(function(t){var s=t===x;t.setAttribute("aria-selected",String(s));t.tabIndex=s?0:-1;document.getElementById(t.getAttribute("aria-controls")).hidden=!s});if(f)x.focus()}a.forEach(function(t,i){t.addEventListener("click",function(){at(t)});t.addEventListener("keydown",function(e){var n={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:a.length-1}[e.key];if(n!==undefined){e.preventDefault();at(a[(n+a.length)%a.length],true)}})});at(a[0])})();`;

type Bloco = { nome: string; icone: NomeServico; href: string };

// Destinos dos atalhos antigos da demonstração. Portais configurados preservam seus próprios links.
const servicoPorBusca = new Map([
  ["IPTU", "segunda-via-iptu"],
  ["consulta", "agendar-consulta"],
  ["nota fiscal", "nota-fiscal"],
  ["matrícula", "matricula-escolar"],
  ["certidão", "certidao-negativa"],
]);

function Grade({ blocos, id }: { blocos: Bloco[]; id: string }) {
  const impar = blocos.length % 2 === 1;
  return (
    <>
      <ul className={"servicos-para" + (impar ? " servicos-impar" : "")} id={id}>
        {blocos.map(({ nome, icone, href }, i) => (
          <li key={i}>
            <a href={href}>
              <Icone nome={icone} />
              <span>{nome}</span>
            </a>
          </li>
        ))}
        {/* Grade par no celular: com número ímpar, o último bloco é "Ver a Carta". */}
        {impar && (
          <li className="so-celular ver-carta">
            <a href="/servicos">
              <Icone nome="squares-four" />
              <span>Ver a Carta de Serviços</span>
            </a>
          </li>
        )}
      </ul>
      <a className="barra-acao barra-secundaria" href="/servicos">
        Ver a Carta de Serviços <Icone nome="arrow-right" />
      </a>
    </>
  );
}

export default async function OrgHome({ params }: { params: Promise<{ org: string }> }) {
  const { host, profile } = await portalContext((await params).org);
  const [{ appearance, configured, modulos }, news, services] = await Promise.all([
    visibleAppearance(host),
    publishedEntries(host, profile.orgId, "news"),
    publishedEntries(host, profile.orgId, "service"),
  ]);
  const demo = profile.slug === "demo";
  const propria = configured || demo;
  // Sem aparência publicada, a home usa os serviços da Carta, nunca exemplos inventados.
  const deServicos: Bloco[] = services
    .slice(0, 9)
    .map((entry) => ({ nome: entry.payload.title, icone: "file-text", href: entryHref(entry) }));
  const atalhos = propria
    ? appearance.atalhos.map((a) => {
        let href = a.href;
        if (demo && href.startsWith("/busca?")) {
          const termo = new URLSearchParams(href.slice("/busca?".length)).get("q") ?? "";
          const servico = services.find((entry) => entry.slug === servicoPorBusca.get(termo));
          if (servico) href = entryHref(servico);
          if (termo === "ouvidoria" && modulos.includes("ouvidoria")) href = "/ouvidoria";
        }
        return { nome: a.rotulo, icone: a.icone, href };
      })
    : deServicos.slice(0, 6);
  const temas = (publico: Appearance["temas"][number]["publico"]) =>
    appearance.temas
      .filter((t) => t.publico === publico)
      .map((t) => ({ nome: t.nome, icone: t.icone, href: t.href }));
  const cidadao = propria ? temas("cidadao") : deServicos;
  const empresa = propria ? temas("empresa") : [];
  const noticias = news.filter(isNews);
  const [principal, ...demais] = noticias;
  const fotoPrincipal = principal ? fotoDaNoticia(principal, 0, demo) : null;

  return (
    <>
      <section className="capa" aria-labelledby="pergunta">
        {appearance.capa === "foto" && appearance.fotoCapa && (
          <div className="capa-imagem">
            <img
              src={"/api/media/" + appearance.fotoCapa.assetId}
              alt=""
              fetchPriority="high"
              decoding="async"
            />
          </div>
        )}
        {appearance.capa === "ilustracao" && <Silhueta />}
        <div className="wrap capa-conteudo">
          <div className="busca-painel">
            <h1 id="pergunta">Encontre os serviços da Prefeitura</h1>
            <PortalSearch dica="busca-dica" />
            {/* Exemplos reais: os serviços mais procurados cadastrados pela prefeitura. */}
            <p className="exemplos" id="busca-dica">
              Busque pelo nome do serviço
              {atalhos.length > 1 ? (
                <>
                  , como <a href={atalhos[0]!.href}>{atalhos[0]!.nome}</a> ou{" "}
                  <a href={atalhos[1]!.href}>{atalhos[1]!.nome}</a>.
                </>
              ) : (
                "."
              )}
            </p>
          </div>
        </div>
      </section>

      {(atalhos.length > 0 || principal) && (
        <section
          className={"vitrine" + (!atalhos.length || !principal ? " vitrine-unica" : "")}
          aria-label="Serviços mais procurados e notícia principal"
        >
          <div className="wrap">
            {atalhos.length > 0 && (
              <div>
                <h2 className="sr-only">Serviços mais procurados</h2>
                <ul className="mosaico">
                  {atalhos.map(({ nome, icone, href }, i) => (
                    <li key={i}>
                      <a href={href}>
                        <Icone nome="arrow-circle-right" className="ic seta" />
                        <Icone nome={icone} />
                        <span>{nome}</span>
                      </a>
                    </li>
                  ))}
                </ul>
                <a className="barra-acao" href="/servicos">
                  Ver todos os serviços <Icone nome="arrow-right" />
                </a>
              </div>
            )}
            {principal && (
              <article className="principal" aria-labelledby="titulo-principal">
                {fotoPrincipal && (
                  <div className="foto duotone">
                    <img src={fotoPrincipal.src} alt={fotoPrincipal.alt} decoding="async" />
                  </div>
                )}
                <div className="texto">
                  <p className="meta">
                    {principal.payload.category && <strong>{principal.payload.category}</strong>}
                    <NewsDates entry={principal} />
                  </p>
                  <h2 id="titulo-principal">
                    <a href={entryHref(principal)}>{principal.payload.title}</a>
                  </h2>
                </div>
              </article>
            )}
          </div>
        </section>
      )}

      <section className="dupla" aria-label="Serviços por público e notícias">
        <div className="wrap">
          <div id="servicos">
            <h2 className="rotulo-secao">Serviços para</h2>
            {cidadao.length === 0 ? (
              <p className="vazio">Nenhum serviço publicado.</p>
            ) : empresa.length === 0 ? (
              <Grade blocos={cidadao} id="grade-cidadao" />
            ) : (
              <>
                <div
                  role="tablist"
                  className="abas"
                  id="abas-servicos"
                  aria-label="Público do serviço"
                  hidden
                  suppressHydrationWarning
                >
                  <button
                    role="tab"
                    type="button"
                    id="aba-cidadao"
                    aria-controls="painel-cidadao"
                    aria-selected="true"
                    suppressHydrationWarning
                  >
                    Cidadão
                  </button>
                  <button
                    role="tab"
                    type="button"
                    id="aba-empresa"
                    aria-controls="painel-empresa"
                    aria-selected="false"
                    tabIndex={-1}
                    suppressHydrationWarning
                  >
                    Empresa
                  </button>
                </div>
                <div
                  role="tabpanel"
                  id="painel-cidadao"
                  aria-labelledby="aba-cidadao"
                  suppressHydrationWarning
                >
                  <Grade blocos={cidadao} id="grade-cidadao" />
                </div>
                <div
                  role="tabpanel"
                  id="painel-empresa"
                  aria-labelledby="aba-empresa"
                  suppressHydrationWarning
                >
                  <Grade blocos={empresa} id="grade-empresa" />
                </div>
                <script dangerouslySetInnerHTML={{ __html: scriptAbas }} />
              </>
            )}
          </div>
          <div id="noticias">
            <h2 className="rotulo-secao">Notícias</h2>
            {demais.length > 0 ? (
              <div className="bloco-noticias">
                <Xadrez entries={demais.slice(0, 3)} demo={demo} inicio={1} />
                <a className="barra-acao" href="/noticias">
                  Ver todas as notícias <Icone nome="arrow-right" />
                </a>
              </div>
            ) : (
              !principal && <p className="vazio">Nenhuma notícia publicada.</p>
            )}
          </div>
        </div>
      </section>

      {propria && appearance.campanhas.length > 0 && (
        <section className="campanhas" aria-labelledby="titulo-campanhas">
          <div className="wrap">
            <h2 className="rotulo-secao" id="titulo-campanhas">
              Programas e campanhas
            </h2>
            <ul>
              {appearance.campanhas.map(({ titulo, href, foto }, i) => (
                <li key={i}>
                  <a href={href}>
                    {foto && (
                      <span className="foto duotone">
                        <img
                          src={"/api/media/" + foto.assetId}
                          alt=""
                          loading="lazy"
                          decoding="async"
                        />
                      </span>
                    )}
                    <span>{titulo}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
