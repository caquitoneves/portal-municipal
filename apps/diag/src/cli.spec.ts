import { describe, expect, it } from "vitest";
import { parseCliArgs } from "./cli.js";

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
});
