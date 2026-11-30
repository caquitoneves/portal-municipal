import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { REPO_ROOT } from "../util/repo-root.ts";
import {
  CRITERIOS_ESSENCIAIS_EXECUTIVO_2026,
  ESSENCIAIS_TOTAL_2026,
  calcularEssenciaisPendentes,
  calcularTendencia,
  classificarFaixaIndice,
  construirResultadoOficial,
  encontrarPrefeitura,
  type LinhaPntp,
  montarHistorico,
  parseResultadosPntp,
} from "./resultado-oficial.ts";

/** As 5 prefeituras do piloto, conforme docs/research/achados-piloto.md. */
const PILOTO = {
  piata: "2924306",
  jitauna: "2918308",
  ibitiara: "2913002",
  soutoSoares: "2930808",
  aiquara: "2900603",
};

describe("parseResultadosPntp + encontrarPrefeitura (CSV real)", () => {
  let linhas: LinhaPntp[];

  beforeAll(() => {
    const caminhoCsv = join(REPO_ROOT, "rules/pntp/resultados/2026.csv");
    linhas = parseResultadosPntp(readFileSync(caminhoCsv, "utf8"));
  });

  it("le mais de 10 mil linhas sem lancar erro de parsing", () => {
    expect(linhas.length).toBeGreaterThan(10000);
  });

  it("reproduz o indice 2026 e os essenciais pendentes das 5 prefeituras do piloto", () => {
    const casos = [
      { ibge: PILOTO.piata, indice2026: 90.59, essenciaisPendentes: 1, nivel2026: "Elevado" },
      { ibge: PILOTO.jitauna, indice2026: 88.53, essenciaisPendentes: 1, nivel2026: "Elevado" },
      { ibge: PILOTO.ibitiara, indice2026: 83.16, essenciaisPendentes: 4, nivel2026: "Elevado" },
      {
        ibge: PILOTO.soutoSoares,
        indice2026: 75.58,
        essenciaisPendentes: 2,
        nivel2026: "Elevado",
      },
      { ibge: PILOTO.aiquara, indice2026: 75.95, essenciaisPendentes: 1, nivel2026: "Elevado" },
    ];

    for (const caso of casos) {
      const linha = encontrarPrefeitura(linhas, caso.ibge);
      const resultado = construirResultadoOficial(linha);

      expect(resultado.indice2026).toBeCloseTo(caso.indice2026, 2);
      expect(resultado.essenciaisPendentes).toBe(caso.essenciaisPendentes);
      expect(resultado.nivel2026).toBe(caso.nivel2026);
    }
  });

  it("resolve a URL oficial normalizada a partir da coluna site", () => {
    const linha = encontrarPrefeitura(linhas, PILOTO.piata);
    const resultado = construirResultadoOficial(linha);

    // na planilha oficial o site de Piata esta em maiusculas: WWW.PIATA.BA.GOV.BR
    expect(resultado.siteOficial).toBe("https://www.piata.ba.gov.br");
  });

  it("falha ao buscar um codigo IBGE que nao existe no CSV", () => {
    expect(() => encontrarPrefeitura(linhas, "9999999")).toThrow();
  });

  it(
    "teste dedicado: o percentual de essenciais de toda prefeitura do CSV " +
      `corresponde a um numero inteiro de essenciais sobre o total de ${ESSENCIAIS_TOTAL_2026}`,
    () => {
      const prefeituras = linhas.filter(
        (linha) => linha.poder === "Executivo" && linha.esfera === "Municipal",
      );
      expect(prefeituras.length).toBeGreaterThan(5000);

      const comPercentual = prefeituras.filter((linha) => linha.essenciais_2026 !== null);
      expect(comPercentual.length).toBeGreaterThan(0);

      for (const linha of comPercentual) {
        const essenciaisAtendidos = (linha.essenciais_2026! / 100) * ESSENCIAIS_TOTAL_2026;
        const maisProximo = Math.round(essenciaisAtendidos);

        expect(
          Math.abs(essenciaisAtendidos - maisProximo),
          `${linha.municipio}/${linha.uf} (IBGE ${linha.ibge}): ${linha.essenciais_2026}% de ${ESSENCIAIS_TOTAL_2026} essenciais nao da um numero inteiro`,
        ).toBeLessThan(0.02);
      }
    },
  );
});

describe("ESSENCIAIS_TOTAL_2026: itens de verificação, não critérios", () => {
  it("é a soma dos itens dos 12 critérios essenciais do Executivo (Cartilha p. 39)", () => {
    expect(CRITERIOS_ESSENCIAIS_EXECUTIVO_2026).toHaveLength(12);
    const soma = CRITERIOS_ESSENCIAIS_EXECUTIVO_2026.reduce(
      (total, c) => total + c.itens.length,
      0,
    );
    expect(soma).toBe(38);
    expect(ESSENCIAIS_TOTAL_2026).toBe(soma);
  });

  it("o CSV real tem prefeituras com mais de 12 pendentes: o total não pode ser de critérios", () => {
    const linhas = parseResultadosPntp(
      readFileSync(join(REPO_ROOT, "rules/pntp/resultados/2026.csv"), "utf8"),
    );
    const maiorPendencia = Math.max(
      ...linhas
        .filter((l) => l.poder === "Executivo" && l.entidade.startsWith("Prefeitura"))
        .filter((l) => l.essenciais_2026 !== null)
        .map((l) => calcularEssenciaisPendentes(l.essenciais_2026!)),
    );
    expect(maiorPendencia).toBeGreaterThan(12);
  });
});

describe("calcularEssenciaisPendentes", () => {
  it("calcula quantos essenciais faltam a partir do percentual", () => {
    expect(calcularEssenciaisPendentes(100)).toBe(0);
    expect(calcularEssenciaisPendentes(97.37)).toBe(1);
    expect(calcularEssenciaisPendentes(89.47)).toBe(4);
  });
});

describe("classificarFaixaIndice", () => {
  it("classifica o indice na faixa de selo correspondente", () => {
    expect(classificarFaixaIndice(96)?.nome).toBe("Diamante");
    expect(classificarFaixaIndice(90.59)?.nome).toBe("Ouro");
    expect(classificarFaixaIndice(75)?.nome).toBe("Prata");
    expect(classificarFaixaIndice(74.9)).toBeNull();
  });
});

describe("calcularTendencia", () => {
  it("reconhece tendencia de alta, de queda, estavel e falta de historico", () => {
    const base = (indices: Array<number | null>) =>
      montarHistorico({
        indice_2022: indices[0] ?? null,
        indice_2023: indices[1] ?? null,
        indice_2024: indices[2] ?? null,
        indice_2025: indices[3] ?? null,
        indice_2026: indices[4] ?? null,
      });

    expect(calcularTendencia(base([null, null, null, 80, 90]))).toBe("subindo");
    expect(calcularTendencia(base([null, null, null, 90, 80]))).toBe("caindo");
    expect(calcularTendencia(base([null, null, null, 80, 80.2]))).toBe("estavel");
    expect(calcularTendencia(base([null, null, null, null, 80]))).toBe("sem_historico");
  });
});
