import { IconeGov } from "./icone.tsx";

/**
 * Preferências salvas, aplicadas antes de pintar a página (sem piscar). Fica no
 * início do <body>; o painel abaixo grava no mesmo formato.
 */
export const scriptPreferencias = `try{var a=JSON.parse(localStorage.getItem("portal-acessibilidade")||"{}");if(a.escala)document.documentElement.style.setProperty("--escala",a.escala);if(a.contraste)document.documentElement.dataset.contraste="alto"}catch(e){}`;

/**
 * Painel de acessibilidade sem React no navegador: <dialog> nativo e um script
 * pequeno. Tamanho do texto (PNTP 13.4, Cartilha p. 179), alto contraste (13.3,
 * p. 178), "Abrir VLibras" e atalhos. O botão com o símbolo de acessibilidade
 * fica sempre visível (13.1, p. 176). No celular, o botão oficial do VLibras
 * desce para o canto inferior direito, junto deste (só a posição; o visual é o
 * do fornecedor).
 */
// Integração oficial com inicialização automática:
// https://vlibras.gov.br/doc/widget/installation/webpageintegration.html
const scriptPainel = `(function(){var busca=document.getElementById("busca"),atalho=document.querySelector('[accesskey="3"]');if(busca&&atalho)atalho.addEventListener("click",function(v){if(v.metaKey||v.ctrlKey||v.shiftKey||v.altKey)return;v.preventDefault();location.hash="busca";busca.focus()});
var d=document.getElementById("acessibilidade"),b=document.getElementById("abrir-acessibilidade"),h=document.documentElement,e=document.getElementById("painel-estado");
var p={};try{p=JSON.parse(localStorage.getItem("portal-acessibilidade")||"{}")}catch(x){}
var escalas=[0.9,1,1.15,1.3];
function aplicar(){h.style.setProperty("--escala",p.escala||1);if(p.contraste)h.dataset.contraste="alto";else delete h.dataset.contraste;d.querySelector("[data-contraste]").setAttribute("aria-pressed",String(!!p.contraste));try{localStorage.setItem("portal-acessibilidade",JSON.stringify(p))}catch(x){}}
b.addEventListener("click",function(){d.showModal()});
d.addEventListener("click",function(v){if(v.target===d)d.close()});
d.addEventListener("close",function(){b.focus()});
d.querySelector(".fechar").addEventListener("click",function(){d.close()});
d.querySelectorAll("[data-escala]").forEach(function(k){k.addEventListener("click",function(){var i=escalas.indexOf(p.escala||1),passo=Number(k.dataset.escala);i=passo===0?1:Math.max(0,Math.min(3,i+passo));p.escala=escalas[i];aplicar()})});
d.querySelector("[data-contraste]").addEventListener("click",function(){p.contraste=!p.contraste;aplicar()});
d.querySelector("[data-restaurar]").addEventListener("click",function(){p={};aplicar()});
function marcarLibras(){var c=document.getElementById("vlibras-access-wrapper");if(!c)return false;c.setAttribute("role","region");c.setAttribute("aria-label","Tradução em Libras");return true}
function vlibras(){var w=window.VLibrasWidget;return w&&w.initBtn}
function posicionar(){var t=vlibras(),c=t&&t.closest&&t.closest("#vlibras-access");if(!c)return false;var r=c.getRootNode();if(r.host){r.host.setAttribute("role","region");r.host.setAttribute("aria-label","Tradução em Libras")}var cel=matchMedia("(max-width: 48rem)").matches;c.style.setProperty("top",cel?"auto":"","important");c.style.setProperty("bottom",cel?"calc(16px + env(safe-area-inset-bottom))":"","important");c.style.setProperty("right",cel?"12px":"","important");return true}

function noVLibras(sel){var hs=document.querySelectorAll("div");for(var i=0;i<hs.length;i++){var r=hs[i].shadowRoot;if(r){var el=r.querySelector(sel);if(el)return el}}return null}
function focarJanela(){var n=0,f=setInterval(function(){var m=noVLibras("#header-menu-button");if(m&&m.getClientRects().length){clearInterval(f);m.focus()}else if(++n>120)clearInterval(f)},250)}
var l=d.querySelector("[data-vlibras]"),carregando=false;
var scriptLibras,janelaMovel=matchMedia("(max-width: 48rem)");
function falhaLibras(){
  scriptLibras?.remove();scriptLibras=undefined;carregando=false;l.removeAttribute("aria-disabled");
  e.textContent="Não foi possível carregar o VLibras. Tente novamente.";
}
function abrirLibras(t){
  marcarLibras();posicionar();janelaMovel.addEventListener("change",posicionar);
  e.textContent="";if(d.open){d.close();t.click();focarJanela()}
}
l?.addEventListener("click",function(){
  if(carregando)return;
  var t=vlibras();if(t){abrirLibras(t);return}
  carregando=true;l.setAttribute("aria-disabled","true");e.textContent="Carregando VLibras…";
  scriptLibras=document.createElement("script");
  scriptLibras.src="https://vlibras.gov.br/app/vlibras-plugin.js";
  var n=0,espera=setInterval(function(){
    var t=vlibras();
    if(t){clearInterval(espera);carregando=false;l.removeAttribute("aria-disabled");abrirLibras(t)}
    else if(++n>=80){clearInterval(espera);falhaLibras()}
  },250);
  scriptLibras.addEventListener("error",function(){clearInterval(espera);falhaLibras()},{once:true});
  document.body.append(scriptLibras);
});
aplicar();
})();`;

export function Acessibilidade({ libras = true }: { libras?: boolean } = {}) {
  return (
    <>
      <button
        type="button"
        id="abrir-acessibilidade"
        className="botao-acessibilidade"
        aria-haspopup="dialog"
        aria-controls="acessibilidade"
      >
        <IconeGov nome="acessibilidade" />
        <span className="sr-only">Acessibilidade</span>
      </button>
      <dialog id="acessibilidade" className="painel-acessibilidade" aria-labelledby="painel-titulo">
        <div className="painel-topo">
          <h2 id="painel-titulo">Acessibilidade</h2>
          <button type="button" className="fechar" aria-label="Fechar o painel de acessibilidade">
            ×
          </button>
        </div>
        <div className="painel-grupo" role="group" aria-labelledby="rotulo-texto">
          <p className="painel-rotulo" id="rotulo-texto">
            Tamanho do texto
          </p>
          <div className="painel-botoes">
            <button type="button" data-escala="-1" aria-label="Diminuir texto">
              A−
            </button>
            <button type="button" data-escala="0" aria-label="Tamanho padrão do texto">
              A
            </button>
            <button type="button" data-escala="1" aria-label="Aumentar texto">
              A+
            </button>
          </div>
        </div>
        <div className="painel-grupo">
          <button
            type="button"
            className="painel-linha"
            data-contraste
            aria-pressed="false"
            suppressHydrationWarning
          >
            <IconeGov nome="contraste" />
            Alto contraste
          </button>
        </div>
        {libras && (
          <div className="painel-grupo">
            <p className="painel-rotulo">Libras</p>
            <button type="button" className="painel-linha" data-vlibras>
              Abrir VLibras
            </button>
            <p className="painel-estado" id="painel-estado" role="status" />
          </div>
        )}
        <div className="painel-grupo">
          <p className="painel-rotulo">Atalhos de teclado</p>
          <p className="painel-estado">
            Alt+1 conteúdo, Alt+2 menu, Alt+3 busca, Alt+4 rodapé.{" "}
            <a href="/acessibilidade">Ver todos os atalhos</a>
          </p>
        </div>
        <div className="painel-grupo">
          <button type="button" className="painel-linha" data-restaurar>
            Restaurar o padrão
          </button>
        </div>
      </dialog>
      <script dangerouslySetInnerHTML={{ __html: scriptPainel }} />
    </>
  );
}
