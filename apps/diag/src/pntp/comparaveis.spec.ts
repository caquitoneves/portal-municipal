import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { REPO_ROOT } from "../util/repo-root.ts";
import { carregarTerritorios, encontrarTerritorio, obterComparaveis } from "./comparaveis.ts";
import { type LinhaPntp, parseResultadosPntp } from "./resultado-oficial.ts";

describe("carregarTerritorios + obterComparaveis (dados reais da BA)", () => {
  let linhas: LinhaPntp[];
  let territorios: ReturnType<typeof carregarTerritorios>;

  beforeAll(() => {
    linhas = parseResultadosPntp(
      readFileSync(join(REPO_ROOT, "rules/pntp/resultados/2026.csv"), "utf8"),
    );
    territorios = carregarTerritorios(
      readFileSync(join(REPO_ROOT, "rules/territorios/ba.json"), "utf8"),
    );
  });

  it("ignora a chave de metadado _fonte ao carregar os territorios", () => {
    const nomes = territorios.map((t) => t.nome);
    expect(nomes).toEqual(["Chapada Diamantina", "Médio Rio de Contas"]);
  });

  it("identifica o territorio de Piata pelo codigo IBGE", () => {
    const territorio = encontrarTerritorio(territorios, "2924306");
    expect(territorio?.nome).toBe("Chapada Diamantina");
  });

  it("acha Iramaia (selo Prata, indice menor) como comparavel de Piata", () => {
    const resultado = obterComparaveis(linhas, territorios, "2924306", 90.59);
    if (!resultado.disponivel) throw new Error("esperava comparaveis disponiveis para Piata");

    const iramaia = resultado.seloComIndiceMenor.find((c) => c.municipio === "Iramaia");
    expect(iramaia).toBeDefined();
    expect(iramaia?.nivel2026).toBe("Prata");
    expect(iramaia?.indice2026).toBeCloseTo(82.63, 2);
  });

  it("acha Ipiau e Itagiba (indice maior, selo Ouro) como comparaveis de Aiquara", () => {
    const resultado = obterComparaveis(linhas, territorios, "2900603", 75.95);
    if (!resultado.disponivel) throw new Error("esperava comparaveis disponiveis para Aiquara");

    const nomesMelhores = resultado.melhoresQueAlvo.map((c) => c.municipio);
    expect(nomesMelhores).toContain("Ipiaú");
    expect(nomesMelhores).toContain("Itagibá");
  });

  it("diz que os comparaveis nao estao disponiveis fora dos territorios cadastrados", () => {
    // Salvador (2927408) nao esta em nenhum dos 2 territorios cadastrados em ba.json
    const resultado = obterComparaveis(linhas, territorios, "2927408", 50);
    expect(resultado.disponivel).toBe(false);
  });
});
