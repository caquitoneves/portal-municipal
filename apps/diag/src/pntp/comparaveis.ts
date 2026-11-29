import { z } from "zod";
import type { LinhaPntp } from "./resultado-oficial.ts";

const NOMES_SELO = new Set(["Prata", "Ouro", "Diamante"]);

const arquivoTerritoriosSchema = z.record(z.string(), z.union([z.array(z.string()), z.string()]));

export interface Territorio {
  nome: string;
  municipiosIbge: string[];
}

/** Le `rules/territorios/<uf>.json`, ignorando chaves de metadado (ex.: `_fonte`). */
export function carregarTerritorios(textoJson: string): Territorio[] {
  const bruto = arquivoTerritoriosSchema.parse(JSON.parse(textoJson));

  return Object.entries(bruto)
    .filter(([chave]) => !chave.startsWith("_"))
    .map(([nome, municipios]) => ({
      nome,
      municipiosIbge: Array.isArray(municipios) ? municipios : [],
    }));
}

export function encontrarTerritorio(territorios: Territorio[], ibge: string): Territorio | null {
  return territorios.find((territorio) => territorio.municipiosIbge.includes(ibge)) ?? null;
}

export interface Comparavel {
  municipio: string;
  ibge: string;
  indice2026: number;
  nivel2026: string | null;
  temSelo: boolean;
}

export type ResultadoComparaveis =
  | {
      disponivel: true;
      territorio: string;
      comparaveis: Comparavel[];
      mediaIndice: number | null;
      melhoresQueAlvo: Comparavel[];
      seloComIndiceMenor: Comparavel[];
    }
  | { disponivel: false };

function calcularComparaveis(
  linhas: LinhaPntp[],
  territorio: Territorio,
  ibgeAlvo: string,
  indiceAlvo: number,
): ResultadoComparaveis {
  const comparaveis: Comparavel[] = linhas
    .filter(
      (linha) =>
        linha.poder === "Executivo" &&
        linha.esfera === "Municipal" &&
        linha.ibge !== ibgeAlvo &&
        linha.indice_2026 !== null &&
        territorio.municipiosIbge.includes(linha.ibge),
    )
    .map((linha) => ({
      municipio: linha.municipio,
      ibge: linha.ibge,
      indice2026: linha.indice_2026 as number,
      nivel2026: linha.nivel_2026,
      temSelo: linha.nivel_2026 !== null && NOMES_SELO.has(linha.nivel_2026),
    }))
    .sort((a, b) => b.indice2026 - a.indice2026);

  const mediaIndice =
    comparaveis.length === 0
      ? null
      : comparaveis.reduce((soma, c) => soma + c.indice2026, 0) / comparaveis.length;

  return {
    disponivel: true,
    territorio: territorio.nome,
    comparaveis,
    mediaIndice,
    melhoresQueAlvo: comparaveis.filter((c) => c.indice2026 > indiceAlvo),
    seloComIndiceMenor: comparaveis.filter((c) => c.temSelo && c.indice2026 < indiceAlvo),
  };
}

/**
 * Comparaveis do mesmo Territorio de Identidade. Se o municipio nao estiver
 * em nenhum territorio cadastrado em `territorios`, o resultado diz
 * explicitamente que os comparaveis nao estao disponiveis -- nunca aproxima
 * ou inventa um territorio (CLAUDE.md regra 4).
 */
export function obterComparaveis(
  linhas: LinhaPntp[],
  territorios: Territorio[],
  ibgeAlvo: string,
  indiceAlvo: number,
): ResultadoComparaveis {
  const territorio = encontrarTerritorio(territorios, ibgeAlvo);
  if (!territorio) {
    return { disponivel: false };
  }
  return calcularComparaveis(linhas, territorio, ibgeAlvo, indiceAlvo);
}
