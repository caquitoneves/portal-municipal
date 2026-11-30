import { chromium } from "playwright";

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

const ESTILO = `
  @page { size: A4; margin: 18mm 16mm 20mm; }
  body { font-family: "Segoe UI", Arial, Helvetica, sans-serif; font-size: 10.5pt;
         line-height: 1.45; color: #1a1a1a; margin: 0; }
  h1 { font-size: 17pt; margin: 0 0 10pt; }
  h2 { font-size: 12.5pt; margin: 16pt 0 6pt; border-bottom: 1px solid #ccc; padding-bottom: 2pt; }
  p, li { overflow-wrap: anywhere; }
  ul { padding-left: 16pt; }
  li { margin-bottom: 4pt; }
  a { color: #1a4f8b; text-decoration: none; }
  hr { border: none; border-top: 1px solid #ccc; margin: 18pt 0 8pt; }
  hr + p { font-size: 9pt; color: #555; }
  h2, li { break-inside: avoid; }
  h2 { break-after: avoid; }
  @media screen { body { max-width: 960px; margin: 0 auto; padding: 24px 16px; } }
`;

export function montarHtmlRelatorio(markdown: string): string {
  const titulo = /^# (.+)$/m.exec(markdown)?.[1] ?? "Diagnóstico";
  return [
    "<!doctype html>",
    '<html lang="pt-BR">',
    "<head>",
    '<meta charset="utf-8">',
    `<title>${escaparHtml(titulo)}</title>`,
    `<style>${ESTILO}</style>`,
    "</head>",
    "<body>",
    markdownParaHtml(markdown),
    "</body>",
    "</html>",
  ].join("\n");
}

const RODAPE_PAGINA =
  '<div style="font-size:8pt;color:#777;width:100%;text-align:center;">' +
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
