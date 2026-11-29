import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export interface TextoPdf {
  /** Texto de cada página, na ordem, com espaços normalizados. Índice 0 = página 1. */
  paginas: string[];
}

/**
 * Média mínima de caracteres por página para considerar que o PDF tem texto
 * pesquisável. Abaixo disso o PDF é, na prática, imagem (achado real: em
 * Piatã o RREO do 6º bimestre de 2025 é a edição do Diário Oficial
 * escaneada, 35 páginas sem texto) e só OCR resolve.
 */
const MEDIA_MINIMA_CARACTERES_POR_PAGINA = 200;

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

export function temTextoPesquisavel(texto: TextoPdf): boolean {
  if (texto.paginas.length === 0) return false;
  const total = texto.paginas.reduce((soma, pagina) => soma + pagina.length, 0);
  return total / texto.paginas.length >= MEDIA_MINIMA_CARACTERES_POR_PAGINA;
}
