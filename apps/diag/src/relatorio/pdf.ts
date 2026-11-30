import { chromium } from "playwright";
import { ESTILO_MENCER } from "./estilo.ts";

/**
 * Relatorio em PDF (spec M1 secao 2): gerado pela impressao do proprio
 * Playwright, sem servico Java. O Markdown que `montarRelatorio` produz usa
 * so um subconjunto pequeno (titulos `#`/`##`, paragrafos, itens `- `,
 * `**negrito**`, `---` e URLs soltas), entao a conversao e feita aqui, sem
 * biblioteca de Markdown (CLAUDE.md regra 3: nada de dependencia nova).
 * Qualquer outra sintaxe sai como texto literal -- nunca some do PDF.
 */

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const REGEX_URL = /https?:\/\/[^\s<]+/g;
const PONTUACAO_FINAL = /[.,;:)]+$/;

/** Caminho de captura de tela citado no relatório (passo 6.4), relativo à pasta de saída. */
const REGEX_CAPTURA = /(?<![\w/])capturas\/[\w.-]+?\.png\b/g;

/** Negrito e links, sobre texto ja escapado. */
function formatarInline(texto: string): string {
  const comLinks = escaparHtml(texto)
    .replace(REGEX_URL, (url) => {
      const sobra = PONTUACAO_FINAL.exec(url)?.[0] ?? "";
      const limpa = sobra ? url.slice(0, -sobra.length) : url;
      return `<a href="${limpa}">${limpa}</a>${sobra}`;
    })
    .replace(REGEX_CAPTURA, (caminho) => `<a href="${caminho}">${caminho}</a>`);
  return comLinks.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

export function markdownParaHtml(markdown: string): string {
  const linhas = markdown.replace(/\r\n/g, "\n").split("\n");
  const saida: string[] = [];
  let paragrafo: string[] = [];
  let lista: string[] = [];

  const fecharParagrafo = () => {
    if (paragrafo.length > 0) {
      // Quebras de linha dentro de um bloco viram <br>: a comparacao com o
      // territorio escreve um dado por linha e deve continuar assim no PDF.
      saida.push(`<p>${paragrafo.map(formatarInline).join("<br>\n")}</p>`);
      paragrafo = [];
    }
  };
  const fecharLista = () => {
    if (lista.length > 0) {
      saida.push(
        `<ul>\n${lista.map((item) => `<li>${formatarInline(item)}</li>`).join("\n")}\n</ul>`,
      );
      lista = [];
    }
  };
  const fecharTudo = () => {
    fecharParagrafo();
    fecharLista();
  };

  for (const linha of linhas) {
    const titulo = /^(#{1,3}) (.+)$/.exec(linha);
    if (titulo) {
      fecharTudo();
      const nivel = titulo[1]!.length;
      saida.push(`<h${nivel}>${formatarInline(titulo[2]!)}</h${nivel}>`);
    } else if (linha.trim() === "---") {
      fecharTudo();
      saida.push("<hr>");
    } else if (linha.startsWith("- ")) {
      fecharParagrafo();
      lista.push(linha.slice(2));
    } else if (linha.trim() === "") {
      fecharTudo();
    } else {
      fecharLista();
      paragrafo.push(linha);
    }
  }
  fecharTudo();

  return saida.join("\n");
}

const ESTILO = `${ESTILO_MENCER}
  @page { size: A4; margin: 16mm 16mm 18mm; }
  body { font-size: 10.5pt; line-height: 1.45; margin: 0; }
  main { background: var(--papel); }
  .voltar { margin-bottom: 20px; font-size: .9rem; }
  .marca { color: var(--verde); margin: 0 0 3mm; }
  h1 { font-size: 23pt; line-height: 1.12; letter-spacing: -.035em; margin: 0 0 5mm;
       padding-bottom: 4mm; border-bottom: 2pt solid var(--verde); }
  h2 { font-size: 13pt; line-height: 1.25; color: var(--marinho); margin: 5.5mm 0 2mm;
       padding-bottom: 1.5mm; border-bottom: 1px solid var(--linha); }
  h3 { font-size: 11pt; }
  p, li { overflow-wrap: anywhere; }
  p { margin: 0 0 3mm; }
  h2:first-of-type + p { background: #e9f5f2; border-left: 3px solid var(--verde);
                         padding: 3mm 4mm; }
  ul { padding-left: 5mm; margin: 2mm 0 4mm; }
  li { padding-left: 1mm; margin-bottom: 1.6mm; }
  li::marker { color: var(--verde); }
  strong { color: var(--marinho); }
  hr { border: 0; border-top: 1px solid var(--linha); margin: 6mm 0 2mm; }
  hr + p { font-size: 9pt; color: var(--suave); }
  h1, h2, h3, hr { break-after: avoid; }
  p, li { orphans: 2; widows: 2; }
  @media print {
    body { print-color-adjust: exact; }
    .voltar { display: none; }
    a { text-decoration: none; }
    li { break-inside: avoid; }
  }
  @media screen {
    body { background: var(--fundo); font-size: 1rem; line-height: 1.55; padding: 32px 16px; }
    main { max-width: 860px; margin: 0 auto; padding: clamp(20px, 5vw, 54px);
           border: 1px solid var(--linha); border-radius: 16px; box-shadow: 0 8px 24px #112e390b; }
    h1 { font-size: clamp(1.85rem, 5vw, 2.85rem); }
    h2 { font-size: 1.3rem; }
  }
`;

export function montarHtmlRelatorio(markdown: string): string {
  const titulo = /^# (.+)$/m.exec(markdown)?.[1] ?? "Diagnóstico";
  return [
    "<!doctype html>",
    '<html lang="pt-BR">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escaparHtml(titulo)}</title>`,
    `<style>${ESTILO}</style>`,
    "</head>",
    "<body><main>",
    '<nav class="voltar" aria-label="Navegação do diagnóstico"><a href="../index.html">← Voltar aos diagnósticos</a></nav>',
    '<p class="marca">Mencer · Portal Municipal</p>',
    markdownParaHtml(markdown),
    "</main></body>",
    "</html>",
  ].join("\n");
}

const RODAPE_PAGINA =
  '<div style="font-size:8pt;color:#4d6068;width:100%;text-align:center;">' +
  'Página <span class="pageNumber"></span> de <span class="totalPages"></span></div>';

/**
 * Imprime o relatorio em PDF A4 num Chromium sem rede e sem JavaScript: o
 * HTML e todo local, entao nenhuma requisicao sai da maquina (CLAUDE.md
 * regra 8 nao se aplica, mas tambem nao ha motivo para tocar a rede aqui).
 */
export async function gerarPdfRelatorio(markdown: string): Promise<Buffer> {
  const browser = await chromium.launch({ headless: true });
  try {
    const contexto = await browser.newContext({ javaScriptEnabled: false });
    await contexto.route("**/*", (rota) => rota.abort());
    const pagina = await contexto.newPage();
    await pagina.setContent(montarHtmlRelatorio(markdown), { waitUntil: "load" });
    return await pagina.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: "<div></div>",
      footerTemplate: RODAPE_PAGINA,
    });
  } finally {
    await browser.close();
  }
}
