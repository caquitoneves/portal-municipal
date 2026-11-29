import { z } from "zod";
import { parseDelimitedText } from "./csv.ts";
import { normalizarUrlPortal } from "../util/url.ts";

/**
 * Quantidade de criterios essenciais do executivo municipal no ciclo 2026.
 * Validado em resultado-oficial.spec.ts contra todas as prefeituras do CSV
 * oficial: o percentual de essenciais de cada uma tem que corresponder a um
 * numero inteiro de criterios sobre este total. Conferir contra a Cartilha
 * PNTP a cada novo ciclo (docs/research/cartilha-pntp-2026.pdf, p. 146-147).
 */
export const ESSENCIAIS_TOTAL_2026 = 38;

const PODERES = [
  "Executivo",
  "Legislativo",
  "Consórcio",
  "Estatais Independentes",
  "Estatais Dependentes",
  "Defensoria Pública",
  "Ministério Público",
  "Tribunal de Contas",
  "Judiciário",
] as const;

const ESFERAS = ["Municipal", "Estadual", "Federal", "Distrital"] as const;

const COLUNAS_ESPERADAS = [
  "codigo",
  "entidade",
  "uf",
  "municipio",
  "ibge",
  "poder",
  "esfera",
  "indice_2022",
  "indice_2023",
  "indice_2024",
  "indice_2025",
  "indice_2026",
  "nivel_2022",
  "nivel_2023",
  "nivel_2024",
  "nivel_2025",
  "nivel_2026",
  "essenciais_2022",
  "essenciais_2023",
  "essenciais_2024",
  "essenciais_2025",
  "essenciais_2026",
  "site",
] as const;

const numeroOuNulo = z
  .string()
  .transform((v) => (v.trim() === "" ? null : Number(v)))
  .refine((v) => v === null || Number.isFinite(v), "numero invalido no CSV do PNTP");

const textoOuNulo = z.string().transform((v) => (v.trim() === "" ? null : v));

const linhaCsvSchema = z.object({
  codigo: z.string(),
  entidade: z.string(),
  uf: z.string(),
  municipio: z.string(),
  ibge: z.string().regex(/^\d{7}$/, "codigo IBGE deve ter 7 digitos"),
  poder: z.enum(PODERES),
  esfera: z.enum(ESFERAS),
  indice_2022: numeroOuNulo,
  indice_2023: numeroOuNulo,
  indice_2024: numeroOuNulo,
  indice_2025: numeroOuNulo,
  indice_2026: numeroOuNulo,
  nivel_2022: textoOuNulo,
  nivel_2023: textoOuNulo,
  nivel_2024: textoOuNulo,
  nivel_2025: textoOuNulo,
  nivel_2026: textoOuNulo,
  essenciais_2022: numeroOuNulo,
  essenciais_2023: numeroOuNulo,
  essenciais_2024: numeroOuNulo,
  essenciais_2025: numeroOuNulo,
  essenciais_2026: numeroOuNulo,
  site: z.string(),
});

export type LinhaPntp = z.infer<typeof linhaCsvSchema>;

export function parseResultadosPntp(textoCsv: string): LinhaPntp[] {
  const semBom = textoCsv.charCodeAt(0) === 0xfeff ? textoCsv.slice(1) : textoCsv;
  const linhas = parseDelimitedText(semBom, ";");
  const [cabecalho, ...dados] = linhas;

  if (!cabecalho || cabecalho.join(";") !== COLUNAS_ESPERADAS.join(";")) {
    throw new Error(
      `Cabecalho inesperado em rules/pntp/resultados/2026.csv. Esperado: ${COLUNAS_ESPERADAS.join(";")}`,
    );
  }

  return dados.map((colunas, index) => {
    const bruto = Object.fromEntries(COLUNAS_ESPERADAS.map((nome, i) => [nome, colunas[i] ?? ""]));
    const resultado = linhaCsvSchema.safeParse(bruto);
    if (!resultado.success) {
      throw new Error(`Linha ${index + 2} do CSV do PNTP invalida: ${resultado.error.message}`);
    }
    return resultado.data;
  });
}

export function encontrarPrefeitura(linhas: LinhaPntp[], ibge: string): LinhaPntp {
  const prefeitura = linhas.find(
    (linha) => linha.ibge === ibge && linha.poder === "Executivo" && linha.esfera === "Municipal",
  );

  if (!prefeitura) {
    throw new Error(
      `Prefeitura com codigo IBGE ${ibge} nao encontrada em rules/pntp/resultados/2026.csv`,
    );
  }
  if (!prefeitura.entidade.startsWith("Prefeitura")) {
    throw new Error(
      `A linha do IBGE ${ibge} nao parece ser uma prefeitura: "${prefeitura.entidade}"`,
    );
  }

  return prefeitura;
}

export function calcularEssenciaisPendentes(
  percentualEssenciais: number,
  totalEssenciais = ESSENCIAIS_TOTAL_2026,
): number {
  const atendidos = Math.round((percentualEssenciais / 100) * totalEssenciais);
  return totalEssenciais - atendidos;
}

const FAIXAS_SELO = [
  { nome: "Diamante", minimo: 95 },
  { nome: "Ouro", minimo: 85 },
  { nome: "Prata", minimo: 75 },
] as const;

export type FaixaSelo = (typeof FAIXAS_SELO)[number];

/**
 * Em que faixa de selo o indice se encaixaria. Usado so para dizer, no
 * relatorio, que o indice esta acima de uma faixa (fato) -- nunca para
 * prometer ou antecipar selo (CLAUDE.md regra 5).
 */
export function classificarFaixaIndice(indice: number): FaixaSelo | null {
  return FAIXAS_SELO.find((faixa) => indice >= faixa.minimo) ?? null;
}

export interface PontoHistorico {
  ano: number;
  indice: number | null;
}

export type Tendencia = "subindo" | "caindo" | "estavel" | "sem_historico";

type ComIndicesHistoricos = Pick<
  LinhaPntp,
  "indice_2022" | "indice_2023" | "indice_2024" | "indice_2025" | "indice_2026"
>;

export function montarHistorico(linha: ComIndicesHistoricos): PontoHistorico[] {
  return [
    { ano: 2022, indice: linha.indice_2022 },
    { ano: 2023, indice: linha.indice_2023 },
    { ano: 2024, indice: linha.indice_2024 },
    { ano: 2025, indice: linha.indice_2025 },
    { ano: 2026, indice: linha.indice_2026 },
  ];
}

export function calcularTendencia(historico: PontoHistorico[]): Tendencia {
  const comIndice = historico.filter(
    (ponto): ponto is { ano: number; indice: number } => ponto.indice !== null,
  );
  if (comIndice.length < 2) {
    return "sem_historico";
  }

  const atual = comIndice[comIndice.length - 1]!.indice;
  const anterior = comIndice[comIndice.length - 2]!.indice;
  const diferenca = atual - anterior;

  if (Math.abs(diferenca) < 0.5) {
    return "estavel";
  }
  return diferenca > 0 ? "subindo" : "caindo";
}

export interface ResultadoOficial {
  ibge: string;
  municipio: string;
  uf: string;
  indice2026: number;
  nivel2026: string | null;
  essenciaisPercentual2026: number | null;
  essenciaisPendentes: number | null;
  faixaIndice: FaixaSelo | null;
  historico: PontoHistorico[];
  tendencia: Tendencia;
  siteOficial: string;
}

export function construirResultadoOficial(linha: LinhaPntp): ResultadoOficial {
  if (linha.indice_2026 === null) {
    throw new Error(`Prefeitura ${linha.municipio} (IBGE ${linha.ibge}) sem indice 2026 no CSV`);
  }

  const historico = montarHistorico(linha);

  return {
    ibge: linha.ibge,
    municipio: linha.municipio,
    uf: linha.uf,
    indice2026: linha.indice_2026,
    nivel2026: linha.nivel_2026,
    essenciaisPercentual2026: linha.essenciais_2026,
    essenciaisPendentes:
      linha.essenciais_2026 === null ? null : calcularEssenciaisPendentes(linha.essenciais_2026),
    faixaIndice: classificarFaixaIndice(linha.indice_2026),
    historico,
    tendencia: calcularTendencia(historico),
    siteOficial: normalizarUrlPortal(linha.site),
  };
}
