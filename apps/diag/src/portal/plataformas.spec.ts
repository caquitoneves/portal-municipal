import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPO_ROOT } from "../util/repo-root.ts";
import { carregarPlataformas, identificarPlataforma } from "./plataformas.ts";

describe("carregarPlataformas + identificarPlataforma (rules/plataformas.yaml real)", () => {
  const regras = carregarPlataformas(
    readFileSync(join(REPO_ROOT, "rules/plataformas.yaml"), "utf8"),
  );

  it("carrega as 4 plataformas conhecidas", () => {
    expect(regras.map((r) => r.chave).sort()).toEqual(
      ["fator_sistemas", "ipm", "sai", "sgouve"].sort(),
    );
  });

  it("identifica o SAI pelo dominio do handler de PDF (achado real: Piatã, Jitaúna)", () => {
    const resultado = identificarPlataforma(
      ["www.piata.ba.gov.br", "sai2.io.org.br"],
      "<html></html>",
      regras,
    );

    expect(resultado?.nome).toBe("SAI");
  });

  it("identifica a Fator Sistemas pelo dominio (achado real: Ibitiara, Aiquara)", () => {
    const resultado = identificarPlataforma(
      ["transparencia.fatorsistemas.com.br"],
      "<html></html>",
      regras,
    );

    expect(resultado?.nome).toBe("Fator Sistemas");
  });

  it("identifica pelo trecho de HTML quando o sinal nao e um dominio", () => {
    const resultado = identificarPlataforma([], "<title>SAI - Transparência</title>", regras);

    expect(resultado?.nome).toBe("SAI");
  });

  it("retorna null quando nenhum sinal bate, em vez de chutar uma plataforma", () => {
    const resultado = identificarPlataforma(["cdn.exemplo.com"], "<html></html>", regras);

    expect(resultado).toBeNull();
  });
});
