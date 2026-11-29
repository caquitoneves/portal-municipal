import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export interface TextoPdf {
  /** Texto de cada página, na ordem, com espaços normalizados. Índice 0 = página 1. */
  paginas: string[];
  /** Páginas (1-indexadas) cujo texto veio do OCR, não da camada de texto do PDF. */
  paginasOcr?: number[];
}

/**
 * Mínimo de caracteres para uma página contar como "com conteúdo em texto".
 * Achado real (Piatã, RREO do 5º bim. 2026): a edição do Diário tem páginas
 * que são só imagem, com a camada de texto restrita ao carimbo do Diário
 * ("Quinta-feira 26 de Novembro de 2026 ... CERTIFICAÇÃO DIGITAL: ...",
 * cerca de 184 caracteres). Uma média por documento escondia isso.
 */
const MINIMO_CARACTERES_PAGINA = 300;
/**
 * Fração mínima de letras entre os caracteres não brancos. Achado real
 * (Piatã, RREO do 6º bim. 2025): o PDF tem camada de texto, mas a fonte
 * não mapeia para Unicode e sai `!!"#$% & '() *+ ,"-,.%` -- na prática,
 * ilegível. Uma tabela fiscal legível passa bem acima disto, mesmo cheia
 * de números.
 */
const FRACAO_MINIMA_LETRAS = 0.3;
/**
 * Fração máxima de caracteres de controle entre os não brancos. Achado real
 * (Piatã, RREO do 6º bim. 2025, p. 21 e 33): a fonte sem mapeamento sai como
 * caracteres de controle (U+0002, U+0011...), mas o carimbo do Diário e a
 * nota "Fonte: Sistema Contábil" no rodapé estão legíveis e bastavam para
 * passar na fração de letras. Nos PDFs legíveis dos pilotos (Souto Soares e
 * Ibitiara) essa fração é zero em todas as páginas.
 */
const FRACAO_MAXIMA_CONTROLE = 0.05;

export function paginaLegivel(texto: string): boolean {
  if (texto.length < MINIMO_CARACTERES_PAGINA) return false;
  const naoBrancos = texto.replace(/\s/g, "");
  if (naoBrancos.length === 0) return false;
  const letras = naoBrancos.match(/\p{L}/gu)?.length ?? 0;
  const controle = naoBrancos.match(/\p{Cc}/gu)?.length ?? 0;
  return (
    letras / naoBrancos.length >= FRACAO_MINIMA_LETRAS &&
    controle / naoBrancos.length <= FRACAO_MAXIMA_CONTROLE
  );
}

/** Páginas (1-indexadas) sem texto legível: imagem escaneada, só carimbo ou fonte sem mapeamento. */
export function paginasIlegiveis(texto: TextoPdf): number[] {
  return texto.paginas.flatMap((pagina, indice) => (paginaLegivel(pagina) ? [] : [indice + 1]));
}

/**
 * Extrai o texto de cada página com pdf.js (build "legacy", a recomendada
 * para Node). Não renderiza nada nem usa canvas -- só a camada de texto.
 * Lança erro se os bytes não forem um PDF legível; quem chama trata isso
 * como "não verificado", nunca como ausência de conteúdo.
 */
export async function extrairTextoPdf(bytes: Uint8Array): Promise<TextoPdf> {
  // pdf.js transfere (e esvazia) o buffer recebido; copiar preserva o do chamador.
  const tarefa = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });

  try {
    const documento = await tarefa.promise;
    const paginas: string[] = [];
    for (let numero = 1; numero <= documento.numPages; numero++) {
      const pagina = await documento.getPage(numero);
      const conteudo = await pagina.getTextContent();
      const texto = conteudo.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      paginas.push(texto);
      pagina.cleanup();
    }
    return { paginas };
  } finally {
    // Em pdf.js 6, quem libera documento e worker é a tarefa de carregamento.
    await tarefa.destroy();
  }
}

/** Pelo menos uma página com texto legível. */
export function temTextoPesquisavel(texto: TextoPdf): boolean {
  return texto.paginas.some(paginaLegivel);
}
