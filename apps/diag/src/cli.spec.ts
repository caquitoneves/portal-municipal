import { describe, expect, it } from "vitest";
import { gerarDiagnostico, parseCliArgs } from "./cli.ts";

describe("parseCliArgs", () => {
  it("aceita uma URL posicional com --ibge", () => {
    const args = parseCliArgs(["https://www.piata.ba.gov.br", "--ibge", "2924306"]);

    expect(args.url).toBe("https://www.piata.ba.gov.br");
    expect(args.ibge).toBe("2924306");
    expect(args.semCache).toBe(false);
  });

  it("aceita --ibge sozinho, sem URL", () => {
    const args = parseCliArgs(["--ibge", "2924306"]);

    expect(args.url).toBeUndefined();
    expect(args.ibge).toBe("2924306");
  });

  it("ignora o `--` que o pnpm repassa ao script", () => {
    const args = parseCliArgs(["--", "--ibge", "2924306", "--sem-cache"]);

    expect(args.url).toBeUndefined();
    expect(args.ibge).toBe("2924306");
    expect(args.semCache).toBe(true);
  });

  it("aceita --lote para modo em lote", () => {
    const args = parseCliArgs(["--lote", "alvos.csv"]);

    expect(args.lote).toBe("alvos.csv");
  });

  it("aceita --sem-cache", () => {
    const args = parseCliArgs(["--ibge", "2924306", "--sem-cache"]);

    expect(args.semCache).toBe(true);
  });

  it("rejeita codigo IBGE com formato invalido", () => {
    expect(() => parseCliArgs(["--ibge", "abc"])).toThrow();
  });

  it("exige --ibge ou --lote", () => {
    expect(() => parseCliArgs([])).toThrow();
  });
});

describe("gerarDiagnostico (dados reais)", () => {
  it("monta o diagnostico de Piata a partir do CSV e dos territorios, sem rede", () => {
    const diagnostico = gerarDiagnostico({ ibge: "2924306" });

    expect(diagnostico.resultado.municipio).toBe("Piatã");
    expect(diagnostico.resultado.essenciaisPendentes).toBe(1);
    expect(diagnostico.urlPortal).toBe("https://www.piata.ba.gov.br");
    expect(diagnostico.comparaveis.disponivel).toBe(true);
    expect(diagnostico.relatorioMarkdown).toContain("# Diagnóstico — Piatã/BA");
    expect(diagnostico.outDir.replace(/\\/g, "/")).toMatch(/out\/piata-2924306-\d{4}-\d{2}-\d{2}$/);
  });

  it("usa a URL explicita quando ela e passada, em vez da do CSV", () => {
    const diagnostico = gerarDiagnostico({
      ibge: "2924306",
      url: "https://outra-url.example.com",
    });

    expect(diagnostico.urlPortal).toBe("https://outra-url.example.com");
  });

  it("diz que os comparaveis nao estao disponiveis para uma UF sem territorios cadastrados", () => {
    // Abadia de Goias, GO: nao ha rules/territorios/go.json ainda
    const diagnostico = gerarDiagnostico({ ibge: "5200050" });

    expect(diagnostico.comparaveis.disponivel).toBe(false);
  });
});
