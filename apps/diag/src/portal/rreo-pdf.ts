import { capturaPdfDaLinhaSai } from "../platforms/sai.ts";
import type { ArquivoBaixado, CapturaPorClique, Coletor } from "../rede/coletar.ts";
import { verificarAnexosRreo, type RegrasAnexosRreo } from "./anexos-rreo.ts";
import type { Evidencia } from "./evidencia.ts";
import { completarComOcr, type LeitorOcr } from "./ocr-pdf.ts";
import { extrairTextoPdf } from "./pdf-texto.ts";
import { extrairPeriodos } from "./rreo-rgf.ts";

const REGEX_LINHA_TABELA = /<tr[^>]*>[\s\S]*?<\/tr>/gi;
const REGEX_HREF = /href\s*=\s*["']([^"']+)["']/gi;
/** Link que aponta para um PDF: extensão .pdf no caminho ou na query (ex.: `Handler.ashx?f=f&query=<guid>.pdf`, SAI). */
const REGEX_LINK_PDF = /\.pdf(?:$|[?#&])/i;

export interface DocumentoDoPeriodo {
  periodo: number;
  ano: number;
  trecho: string;
  /** Links de PDF da mesma linha da listagem, absolutos, na ordem em que aparecem. */
  pdfs: string[];
  /** Linha sem href, cujo PDF só aparece ao clicar (SAI): como achá-la e capturar o link. */
  captura?: CapturaPorClique;
}

function decodificarEntidades(texto: string): string {
  return texto.replace(/&amp;/g, "&").replace(/&#38;/g, "&");
}

/**
 * Para cada linha da listagem de RREO com bimestre e ano reconhecidos,
 * os links de PDF da mesma linha (achado real: em Souto Soares/IPM a linha
 * "RREO 1º BIMESTRE - 2026" tem um link para a edição do Diário no
 * ipmbrasil.org.br e outro, "Anexo", para `upload/<hash>.pdf`). Linhas sem
 * período reconhecido ficam de fora; linhas com período e sem PDF entram
 * com `pdfs` vazio.
 */
export function extrairDocumentosPorPeriodo(html: string, urlBase: string): DocumentoDoPeriodo[] {
  const documentos: DocumentoDoPeriodo[] = [];

  for (const linha of html.match(REGEX_LINHA_TABELA) ?? []) {
    const periodo = extrairPeriodos(`<table>${linha}</table>`).find((p) => p.tipo === "bimestre");
    if (!periodo) continue;

    const pdfs: string[] = [];
    for (const m of linha.matchAll(REGEX_HREF)) {
      const href = decodificarEntidades(m[1]!.trim());
      if (!REGEX_LINK_PDF.test(href)) continue;
      try {
        const absoluto = new URL(href, urlBase).toString();
        if (!pdfs.includes(absoluto)) pdfs.push(absoluto);
      } catch {
        // href inválido: ignora este link, não a linha.
      }
    }

    const captura = pdfs.length === 0 ? capturaPdfDaLinhaSai(linha) : null;
    documentos.push({
      periodo: periodo.periodo,
      ano: periodo.ano,
      trecho: periodo.trecho,
      pdfs,
      ...(captura ? { captura } : {}),
    });
  }

  return documentos;
}

function maisRecente(a: DocumentoDoPeriodo, b: DocumentoDoPeriodo): number {
  return b.ano - a.ano || b.periodo - a.periodo;
}

/**
 * Quais períodos têm os anexos conferidos: o bimestre mais recente listado
 * e, se for outro, o 6º bimestre mais recente (o de fechamento do ano, que
 * exige mais anexos -- achado real: em Piatã é justamente o 6º bimestre de
 * 2025 que saiu como edição escaneada do Diário). Entre linhas do mesmo
 * período (republicação), fica a primeira que tiver PDF.
 */
export function escolherPeriodosParaAnexos(documentos: DocumentoDoPeriodo[]): DocumentoDoPeriodo[] {
  const porPeriodo = new Map<string, DocumentoDoPeriodo>();
  for (const documento of documentos) {
    const chave = `${documento.ano}-${documento.periodo}`;
    const existente = porPeriodo.get(chave);
    if (!existente) {
      porPeriodo.set(chave, { ...documento, pdfs: [...documento.pdfs] });
    } else {
      for (const pdf of documento.pdfs) {
        if (!existente.pdfs.includes(pdf)) existente.pdfs.push(pdf);
      }
      existente.captura ??= documento.captura;
    }
  }

  const ordenados = [...porPeriodo.values()].sort(maisRecente);
  const escolhidos: DocumentoDoPeriodo[] = [];
  if (ordenados[0]) escolhidos.push(ordenados[0]);
  const fechamento = ordenados.find((d) => d.periodo === 6);
  if (fechamento && fechamento !== ordenados[0]) escolhidos.push(fechamento);
  return escolhidos;
}

function pareceSerPdf(arquivo: ArquivoBaixado): boolean {
  if (!arquivo.bytes || arquivo.bytes.length < 5) return false;
  // Assinatura "%PDF-" -- não confia só no content-type (servidores mandam application/octet-stream).
  return String.fromCharCode(...arquivo.bytes.slice(0, 5)) === "%PDF-";
}

/**
 * Baixa o PDF do período (tentando, em ordem, os links da linha) e confere
 * os anexos. Qualquer falha de coleta ou de leitura vira "nao_verificado",
 * com o motivo -- nunca "ausente".
 */
export async function verificarAnexosDoPeriodo(
  coletor: Coletor,
  documento: DocumentoDoPeriodo,
  urlListagem: string,
  regras: RegrasAnexosRreo,
  opcoes: { semCache: boolean },
  ocr?: LeitorOcr,
): Promise<Evidencia> {
  const rotulo = `${documento.periodo}º bimestre de ${documento.ano}`;
  let pdfs = documento.pdfs;

  if (pdfs.length === 0 && documento.captura) {
    const capturado = await coletor.capturarUrlAoClicar(urlListagem, documento.captura, opcoes);
    if (!capturado.url) {
      return {
        item: "rreo:anexos",
        resultado: "nao_verificado",
        url: urlListagem,
        coletadoEm: capturado.coletadoEm,
        trecho: `O PDF do RREO do ${rotulo} só abre pelo botão "Visualizar arquivo", e o link não pôde ser capturado (${capturado.motivo ?? "motivo desconhecido"}); os anexos não foram conferidos.`,
      };
    }
    pdfs = [capturado.url];
  }

  if (pdfs.length === 0) {
    return {
      item: "rreo:anexos",
      resultado: "nao_verificado",
      url: urlListagem,
      coletadoEm: new Date().toISOString(),
      trecho: `A linha do RREO do ${rotulo} ("${documento.trecho}") não tem link direto para PDF; os anexos não foram conferidos.`,
    };
  }

  const falhas: string[] = [];
  let coletadoEm = "";
  for (const url of pdfs) {
    const arquivo = await coletor.baixarArquivo(url, opcoes);
    coletadoEm = arquivo.coletadoEm;

    if (!pareceSerPdf(arquivo)) {
      falhas.push(`${url}: ${arquivo.motivo ?? "a resposta não é um PDF"}`);
      continue;
    }

    let texto;
    try {
      texto = await extrairTextoPdf(arquivo.bytes!);
    } catch {
      falhas.push(`${url}: o PDF não pôde ser lido`);
      continue;
    }

    let falhaOcr = "";
    if (ocr) {
      try {
        texto = await completarComOcr(texto, arquivo.bytes!, ocr);
      } catch (erro) {
        // Sem OCR, as páginas ilegíveis continuam ilegíveis: a regra dos anexos já as trata como "não verificado".
        falhaOcr = ` O OCR das páginas sem texto falhou (${erro instanceof Error ? erro.message : String(erro)}).`;
      }
    }

    const evidencia = verificarAnexosRreo(
      texto,
      { url, coletadoEm: arquivo.coletadoEm, periodo: documento.periodo, ano: documento.ano },
      regras,
    );
    return falhaOcr ? { ...evidencia, trecho: evidencia.trecho + falhaOcr } : evidencia;
  }

  return {
    item: "rreo:anexos",
    resultado: "nao_verificado",
    url: pdfs[0]!,
    coletadoEm: coletadoEm || new Date().toISOString(),
    trecho: `O PDF do RREO do ${rotulo} não pôde ser conferido (${falhas.join("; ")}).`,
  };
}
