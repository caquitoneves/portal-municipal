import { parse as parseYaml } from "yaml";
import { z } from "zod";
import type { Evidencia } from "./evidencia.ts";
import { paginasIlegiveis, temTextoPesquisavel, type TextoPdf } from "./pdf-texto.ts";

const listaAnexosSchema = z.object({
  obrigatorios: z.array(z.number().int().min(1).max(20)).min(1),
  condicionais: z.record(z.string(), z.string()).default({}),
});

const arquivoAnexosSchema = z.object({
  versao: z.string(),
  bimestres_1_a_5: listaAnexosSchema,
  bimestre_6: listaAnexosSchema,
});

export interface RegrasAnexosRreo {
  versao: string;
  /** Enquanto for rascunho (não validado contra o MDF da STN), nada vira "atende" nem "nao_atende". */
  rascunho: boolean;
  bimestres1a5: number[];
  bimestre6: number[];
}

export function carregarRegrasAnexosRreo(textoYaml: string): RegrasAnexosRreo {
  const bruto = arquivoAnexosSchema.parse(parseYaml(textoYaml));
  return {
    versao: bruto.versao,
    rascunho: /rascunho/i.test(bruto.versao),
    bimestres1a5: bruto.bimestres_1_a_5.obrigatorios,
    bimestre6: bruto.bimestre_6.obrigatorios,
  };
}

/**
 * Cabeçalho de demonstrativo do RREO, como sai dos sistemas contábeis:
 * "RREO - Anexo 1 (LRF, Art. 52 ...)", "RREO – ANEXO 12 (LC 141/2012 ...)".
 * Exige o prefixo "RREO" para não confundir com menções no corpo do texto
 * (achado real: "Meta fixada no Anexo de Metas Fiscais da LDO" aparece
 * dentro do Anexo 6 e do Anexo 14).
 */
const REGEX_CABECALHO_ANEXO = /RREO\s*[-–—]\s*ANEXO\s*(?:N[º°o.]?\s*)?(\d{1,2}|[IVX]{1,5})\b/gi;
/**
 * Nas páginas lidas por OCR, a palavra "Anexo" pode sair truncada ou
 * trocada (achado real: "RREO - Anes 7 (LRF, ..." na p. 15 do RREO de
 * Piatã, 6º bim. 2025). O prefixo "RREO -" e o número continuam exigidos.
 */
const REGEX_CABECALHO_ANEXO_OCR =
  /RREO\s*[-–—]\s*AN\p{L}{1,4}\.?\s*(?:N[º°o.]?\s*)?(\d{1,2}|[IVX]{1,5})\b/giu;

const ROMANOS: Record<string, number> = { I: 1, V: 5, X: 10 };

/** "8" → 8; "VIII" → 8; "XIV" → 14. */
function numeroDoAnexo(texto: string): number {
  if (/^\d+$/.test(texto)) return Number(texto);
  const letras = texto.toUpperCase().split("");
  return letras.reduce((total, letra, i) => {
    const valor = ROMANOS[letra]!;
    const proximo = ROMANOS[letras[i + 1] ?? ""] ?? 0;
    return total + (valor < proximo ? -valor : valor);
  }, 0);
}

/**
 * Título de cada demonstrativo do RREO de municípios (Manual de
 * Demonstrativos Fiscais da STN). Achado real (Jitaúna, 4º bim. 2026,
 * sistema Contabilis): várias páginas trazem só o título, sem
 * "RREO - Anexo N". O título só vale no topo da página
 * (`ZONA_CABECALHO`), para não confundir com citações no corpo, como as
 * linhas do Demonstrativo Simplificado (Anexo 14).
 */
const TITULOS_DEMONSTRATIVOS: Array<{ numero: number; titulo: RegExp }> = [
  { numero: 1, titulo: /balan[çc]o\s+or[çc]ament[áa]rio/i },
  {
    numero: 2,
    titulo: /demonstrativo\s+da\s+execu[çc][ãa]o\s+das\s+despesas\s+por\s+fun[çc][ãa]o/i,
  },
  { numero: 3, titulo: /demonstrativo\s+da\s+receita\s+corrente\s+l[íi]quida/i },
  {
    numero: 4,
    titulo: /demonstrativo\s+das\s+receitas\s+e\s+despesas\s+previdenci[áa]rias/i,
  },
  { numero: 6, titulo: /demonstrativo\s+dos?\s+resultados?\s+prim[áa]rio\s+e\s+nominal/i },
  { numero: 7, titulo: /demonstrativo\s+dos\s+restos\s+a\s+pagar/i },
  {
    numero: 8,
    titulo:
      /demonstrativo\s+das\s+receitas\s+e\s+despesas\s+com\s+manuten[çc][ãa]o\s+e\s+desenvolvimento\s+do\s+ensino/i,
  },
  {
    numero: 9,
    titulo: /demonstrativo\s+das\s+receitas\s+de\s+opera[çc][õo]es\s+de\s+cr[ée]dito/i,
  },
  { numero: 10, titulo: /demonstrativo\s+da\s+proje[çc][ãa]o\s+atuarial/i },
  { numero: 11, titulo: /demonstrativo\s+da\s+receita\s+de\s+aliena[çc][ãa]o\s+de\s+ativos/i },
  {
    numero: 12,
    titulo:
      /demonstrativo\s+das\s+receitas\s+e\s+despesas\s+com\s+a[çc][õo]es\s+e\s+servi[çc]os\s+p[úu]blicos\s+de\s+sa[úu]de/i,
  },
  { numero: 13, titulo: /demonstrativo\s+das\s+parcerias\s+p[úu]blico[\s-]*privadas/i },
  { numero: 14, titulo: /demonstrativo\s+simplificado\s+do\s+relat[óo]rio\s+resumido/i },
];

/**
 * Caracteres do início da página em que um título conta como cabeçalho. Nas
 * edições do Diário, o carimbo ("Sexta-feira 25 de Setembro de 2026 ...
 * CERTIFICAÇÃO DIGITAL: ...") ocupa os primeiros ~230 caracteres.
 */
const ZONA_CABECALHO = 600;

/** "1º Bimestre de 2026", "(Janeiro a Fevereiro) - 1º Bimestre de 2026". */
const REGEX_PERIODO_NO_PDF = /(\d)\s*º?\s*bimestre\s+de\s+(20\d{2})/gi;

export interface AnexoEncontrado {
  numero: number;
  /** Primeira página (1-indexada) onde o cabeçalho aparece. */
  pagina: number;
  trecho: string;
  /** O cabeçalho foi lido por OCR nessa página. */
  porOcr: boolean;
  /** Reconhecido só pelo título do demonstrativo, sem "RREO - Anexo N". */
  porTitulo: boolean;
}

export function detectarAnexosRreo(texto: TextoPdf): AnexoEncontrado[] {
  const porNumero = new Map<number, AnexoEncontrado>();
  const paginasOcr = new Set(texto.paginasOcr ?? []);

  texto.paginas.forEach((conteudo, indice) => {
    const porOcr = paginasOcr.has(indice + 1);
    const regex = porOcr ? REGEX_CABECALHO_ANEXO_OCR : REGEX_CABECALHO_ANEXO;
    for (const m of conteudo.matchAll(regex)) {
      const numero = numeroDoAnexo(m[1]!);
      if (numero < 1 || numero > 20 || porNumero.has(numero)) continue;
      porNumero.set(numero, {
        numero,
        pagina: indice + 1,
        trecho: m[0].replace(/\s+/g, " "),
        porOcr,
        porTitulo: false,
      });
    }
  });

  // Segunda passada, só para os anexos sem cabeçalho "RREO - Anexo N":
  // o título do demonstrativo no topo da página.
  texto.paginas.forEach((conteudo, indice) => {
    const topo = conteudo.slice(0, ZONA_CABECALHO);
    for (const { numero, titulo } of TITULOS_DEMONSTRATIVOS) {
      if (porNumero.has(numero)) continue;
      const m = titulo.exec(topo);
      if (!m) continue;
      porNumero.set(numero, {
        numero,
        pagina: indice + 1,
        trecho: m[0].replace(/\s+/g, " "),
        porOcr: paginasOcr.has(indice + 1),
        porTitulo: true,
      });
    }
  });

  return [...porNumero.values()].sort((a, b) => a.numero - b.numero);
}

/** Bimestres (ano + número) que o próprio PDF declara, do mais citado para o menos citado. */
export function detectarPeriodosNoPdf(texto: TextoPdf): { periodo: number; ano: number }[] {
  const contagem = new Map<string, number>();
  for (const conteudo of texto.paginas) {
    for (const m of conteudo.matchAll(REGEX_PERIODO_NO_PDF)) {
      const chave = `${m[2]}-${m[1]}`;
      contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
    }
  }
  return [...contagem.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([chave]) => {
      const [ano, periodo] = chave.split("-").map(Number) as [number, number];
      return { periodo, ano };
    });
}

export interface PdfParaVerificacao {
  url: string;
  coletadoEm: string;
  periodo: number;
  ano: number;
}

function listar(numeros: number[]): string {
  return numeros.join(", ");
}

/** [1, 2, 3, 5] → "1–3, 5". */
export function listarPaginas(paginas: number[]): string {
  const faixas: string[] = [];
  let inicio = paginas[0];
  for (let i = 1; i <= paginas.length; i++) {
    const atual = paginas[i];
    const anterior = paginas[i - 1]!;
    if (atual !== anterior + 1) {
      faixas.push(inicio === anterior ? `${anterior}` : `${inicio}–${anterior}`);
      inicio = atual;
    }
  }
  return faixas.join(", ");
}

/** Frase sobre as páginas lidas por OCR, para o trecho; vazia se não houve OCR. */
function notaOcr(texto: TextoPdf): string {
  const paginas = texto.paginasOcr ?? [];
  return paginas.length > 0
    ? ` Texto de ${paginas.length} de ${texto.paginas.length} páginas (p. ${listarPaginas(paginas)}) obtido por OCR, porque o PDF não tem texto legível nelas.`
    : "";
}

/**
 * Anexos do RREO (Cartilha PNTP 11.6, disponibilidade: "todos os anexos
 * obrigatórios"). Compara os cabeçalhos "RREO - Anexo N" achados no texto
 * do PDF com a lista de `rules/lrf/rreo-anexos.yaml` para o bimestre.
 *
 * Regras de conclusão (spec M1 §3.3.6 e CLAUDE.md regra 4):
 * - PDF sem nenhuma página legível (nem depois do OCR): "nao_verificado";
 * - o PDF declara outro bimestre que não o da listagem: "nao_verificado";
 * - nenhum cabeçalho reconhecido: "nao_verificado" (pode ser outro formato
 *   de cabeçalho, não ausência);
 * - anexo da lista ausente com alguma página ilegível: "nao_verificado" --
 *   o anexo pode estar justamente na página escaneada (achado real: Piatã,
 *   5º bim. 2026, 22 de 33 páginas só com o carimbo do Diário);
 * - anexo da lista ausente com alguma página lida por OCR: "nao_verificado"
 *   -- o OCR pode errar o cabeçalho (achado real: "RREO - Anes 7" no RREO
 *   de Piatã, 6º bim. 2025); a presença achada por OCR, essa, vale;
 * - anexo da lista ausente com todas as páginas legíveis no próprio PDF:
 *   "parcial" enquanto a lista for rascunho, nunca "nao_atende";
 * - todos os anexos da lista presentes: "atende" só com a lista validada;
 *   enquanto for rascunho, "nao_verificado", com os anexos achados no
 *   trecho -- a prova é dos cabeçalhos, mas a lista de referência ainda
 *   pode estar incompleta.
 */
export function verificarAnexosRreo(
  texto: TextoPdf,
  pdf: PdfParaVerificacao,
  regras: RegrasAnexosRreo,
): Evidencia {
  const base = { item: "rreo:anexos", url: pdf.url, coletadoEm: pdf.coletadoEm };
  const rotulo = `${pdf.periodo}º bimestre de ${pdf.ano}`;
  const comOcr = (texto.paginasOcr ?? []).length > 0;
  const ocr = notaOcr(texto);

  if (!temTextoPesquisavel(texto)) {
    return {
      ...base,
      resultado: "nao_verificado",
      trecho: comOcr
        ? `O PDF do RREO do ${rotulo} (${texto.paginas.length} páginas) não tem texto pesquisável, e o OCR também não produziu texto legível; os anexos não puderam ser conferidos.`
        : `O PDF do RREO do ${rotulo} (${texto.paginas.length} páginas) não tem texto pesquisável; os anexos não puderam ser conferidos sem OCR.`,
    };
  }

  const periodosDeclarados = detectarPeriodosNoPdf(texto);
  const principal = periodosDeclarados[0];
  if (principal && (principal.ano !== pdf.ano || principal.periodo !== pdf.periodo)) {
    return {
      ...base,
      resultado: "nao_verificado",
      trecho: `O PDF ligado ao ${rotulo} declara outro período (${principal.periodo}º bimestre de ${principal.ano}); os anexos não foram conferidos.`,
    };
  }

  const exigidos = pdf.periodo === 6 ? regras.bimestre6 : regras.bimestres1a5;
  const encontrados = detectarAnexosRreo(texto);
  const numerosEncontrados = new Set(encontrados.map((a) => a.numero));
  const faltantes = exigidos.filter((n) => !numerosEncontrados.has(n));
  const achadosTexto =
    encontrados.length > 0
      ? `anexos encontrados no PDF: ${encontrados.map((a) => `${a.numero} (p. ${a.pagina}${a.porOcr ? ", OCR" : ""}${a.porTitulo ? ", pelo título" : ""})`).join(", ")}`
      : "nenhum anexo reconhecido no PDF";
  const ilegiveis = paginasIlegiveis(texto);
  const ressalva = regras.rascunho
    ? ` Lista de referência ainda em rascunho (rules/lrf/rreo-anexos.yaml, versão ${regras.versao}), a validar contra o Manual de Demonstrativos Fiscais da STN.`
    : "";

  if (encontrados.length === 0) {
    return {
      ...base,
      resultado: "nao_verificado",
      trecho: `RREO do ${rotulo}: nenhum anexo (cabeçalho "RREO - Anexo N" ou título do demonstrativo) foi reconhecido no texto do PDF (${texto.paginas.length} páginas); os anexos não foram conferidos.${ocr}`,
    };
  }

  if (faltantes.length > 0 && ilegiveis.length > 0) {
    return {
      ...base,
      resultado: "nao_verificado",
      trecho: comOcr
        ? `RREO do ${rotulo}: os anexos ${listar(faltantes)} não foram reconhecidos, e ${ilegiveis.length} de ${texto.paginas.length} páginas (p. ${listarPaginas(ilegiveis)}) continuam sem texto legível mesmo com OCR; ${achadosTexto}.${ocr}`
        : `RREO do ${rotulo}: os anexos ${listar(faltantes)} não aparecem nas páginas com texto, mas ${ilegiveis.length} de ${texto.paginas.length} páginas não têm texto legível (p. ${listarPaginas(ilegiveis)}) e não puderam ser conferidas sem OCR; ${achadosTexto}.`,
    };
  }

  if (faltantes.length > 0 && comOcr) {
    return {
      ...base,
      resultado: "nao_verificado",
      trecho: `RREO do ${rotulo}: os anexos ${listar(faltantes)} não foram reconhecidos, mas parte do texto veio do OCR, que pode errar o cabeçalho; a ausência não foi confirmada; ${achadosTexto}.${ocr}`,
    };
  }

  if (faltantes.length > 0) {
    return {
      ...base,
      resultado: regras.rascunho ? "parcial" : "nao_atende",
      trecho: `RREO do ${rotulo}: não foram encontrados os anexos ${listar(faltantes)}; ${achadosTexto}.${ressalva}`,
    };
  }

  return {
    ...base,
    resultado: regras.rascunho ? "nao_verificado" : "atende",
    trecho: `RREO do ${rotulo}: todos os anexos da lista de referência (${listar(exigidos)}) foram encontrados; ${achadosTexto}.${ocr}${ressalva}`,
  };
}
