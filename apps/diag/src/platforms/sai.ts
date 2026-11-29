import type { CapturaPorClique } from "../rede/coletar.ts";

/**
 * SAI (sai2.io.org.br): app Angular. Na listagem de RREO, cada linha tem
 * células com `data-title` ("Período", "Ano", "Data"...) e um botão
 * "Visualizar arquivo" que abre um modal com pdf.js; só nesse momento o PDF
 * é pedido, em `https://sai2.io.org.br/Handler.ashx?f=f&query=<guid>.pdf`
 * (achado real em Piatã, 29/11/2026). Não há href na linha.
 */
const REGEX_BOTAO_VISUALIZAR = /visualizar\s+arquivo/i;
const REGEX_MODAL_PDF = /data-bs-target\s*=\s*["']#modalViewPdf["']/i;
const REGEX_REQUISICAO_PDF = /\.pdf(?:$|[?#&])/i;
const REGEX_CELULA = (titulo: string) =>
  new RegExp(`data-title=["']${titulo}["'][^>]*>([\\s\\S]*?)<\\/td>`, "i");

function textoDaCelula(linha: string, titulo: string): string | null {
  const m = REGEX_CELULA(titulo).exec(linha);
  if (!m) return null;
  return m[1]!
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Se a linha da tabela é uma linha da SAI com o botão "Visualizar
 * arquivo", devolve como achá-la no navegador e capturar o PDF; senão, null.
 */
export function capturaPdfDaLinhaSai(linhaHtml: string): CapturaPorClique | null {
  const temBotao =
    REGEX_MODAL_PDF.test(linhaHtml) ||
    REGEX_BOTAO_VISUALIZAR.test(linhaHtml.replace(/<[^>]+>/g, " "));
  if (!temBotao) return null;

  const periodo = textoDaCelula(linhaHtml, "Período");
  const ano = textoDaCelula(linhaHtml, "Ano");
  if (!periodo || !ano) return null;

  return {
    celulas: { Período: periodo, Ano: ano },
    textoBotao: REGEX_BOTAO_VISUALIZAR,
    requisicao: REGEX_REQUISICAO_PDF,
  };
}
