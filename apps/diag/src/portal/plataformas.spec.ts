import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPO_ROOT } from "../util/repo-root.ts";
import { carregarPlataformas, identificarSinaisPlataforma } from "./plataformas.ts";

const PAGINA = "https://www.exemplo.ba.gov.br";

describe("carregarPlataformas + identificarSinaisPlataforma (rules/plataformas.yaml real)", () => {
  const regras = carregarPlataformas(
    readFileSync(join(REPO_ROOT, "rules/plataformas.yaml"), "utf8"),
  );

  it("carrega as 6 plataformas conhecidas", () => {
    expect(regras.map((r) => r.chave).sort()).toEqual(
      ["fator_sistemas", "ipm", "sai", "sgouve", "sudoeste", "transparencia_oficial"].sort(),
    );
  });

  it("identifica o SAI pelo dominio do handler de PDF (achado real: Piatã, Jitaúna)", () => {
    const sinais = identificarSinaisPlataforma(
      ["www.piata.ba.gov.br", "sai2.io.org.br"],
      "<html></html>",
      regras,
      PAGINA,
    );

    expect(sinais).toHaveLength(1);
    expect(sinais[0]).toMatchObject({ nome: "SAI", sinal: "sai2.io.org.br", origem: "dominio" });
  });

  it("identifica a Fator Sistemas pelo dominio (achado real: Ibitiara, Aiquara/receitas)", () => {
    const sinais = identificarSinaisPlataforma(
      ["transparencia.fatorsistemas.com.br"],
      "<html></html>",
      regras,
      PAGINA,
    );

    expect(sinais[0]?.nome).toBe("Fator Sistemas");
  });

  it("identifica pelo trecho de HTML quando o sinal nao e um dominio", () => {
    const sinais = identificarSinaisPlataforma(
      [],
      "<title>SAI - Transparência</title>",
      regras,
      PAGINA,
    );

    expect(sinais[0]).toMatchObject({ nome: "SAI", origem: "html" });
  });

  it("retorna todos os sinais quando mais de um fornecedor aparece na mesma pagina", () => {
    const sinais = identificarSinaisPlataforma(
      ["sai2.io.org.br", "transparencia.fatorsistemas.com.br"],
      "<html></html>",
      regras,
      PAGINA,
    );

    expect(sinais.map((s) => s.nome).sort()).toEqual(["Fator Sistemas", "SAI"]);
  });

  it("retorna lista vazia quando nenhum sinal bate, em vez de chutar uma plataforma", () => {
    const sinais = identificarSinaisPlataforma(
      ["cdn.exemplo.com"],
      "<html></html>",
      regras,
      PAGINA,
    );

    expect(sinais).toEqual([]);
  });
});
