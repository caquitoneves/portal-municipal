import { describe, expect, it } from "vitest";
import {
  aparenciaPadrao,
  appearanceSchema,
  camposIdentidade,
  DESTAQUE_PADRAO,
} from "./appearance.ts";
import { BRANCO, contraste, derivarDestaque, derivarTons, luminancia, TINTA } from "./tons.ts";

describe("derivarTons: contraste AA em qualquer cor (WCAG 2.2, 1.4.3)", () => {
  // 360 matizes × 4 luminosidades × 3 saturações, em HSL.
  const cores: string[] = [];
  const hsl = (h: number, s: number, l: number) => {
    const k = (n: number) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return (
      "#" +
      [f(0), f(8), f(4)]
        .map((v) =>
          Math.round(v * 255)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  };
  for (let h = 0; h < 360; h += 1)
    for (const l of [0.2, 0.45, 0.6, 0.85]) for (const s of [0.3, 0.7, 1]) cores.push(hsl(h, s, l));

  it.each([
    [
      "branco sobre tom1 ≥ 12",
      (t: ReturnType<typeof derivarTons>) => contraste(BRANCO, t.tom1) >= 12,
    ],
    [
      "branco sobre tom2 ≥ 7",
      (t: ReturnType<typeof derivarTons>) => contraste(BRANCO, t.tom2) >= 7,
    ],
    [
      "branco sobre tom3 ≥ 4,5",
      (t: ReturnType<typeof derivarTons>) => contraste(BRANCO, t.tom3) >= 4.5,
    ],
    [
      "link tom3 sobre tom5 ≥ 4,5",
      (t: ReturnType<typeof derivarTons>) => contraste(t.tom3, t.tom5) >= 4.5,
    ],
    [
      "texto escuro sobre tom4 ≥ 9",
      (t: ReturnType<typeof derivarTons>) => contraste(TINTA, t.tom4) >= 9,
    ],
  ])(
    "%s, nas %#ª regra, para as 4.320 cores",
    (_, regra) => {
      const falhas = cores.filter((cor) => !regra(derivarTons(cor)));
      expect(falhas).toEqual([]);
    },
    60_000,
  );

  it("cor que já passa não é alterada; cor clara demais é escurecida no mesmo tom", () => {
    expect(derivarTons("#2a6fb0")).toMatchObject({ tom3: "#2a6fb0", ajustada: false });
    const vivo = derivarTons("#e03a3e");
    expect(vivo.ajustada).toBe(true);
    expect(luminancia(vivo.tom3)).toBeLessThan(luminancia("#e03a3e"));
  });

  it("os tons vão do mais escuro ao mais claro", () => {
    const t = derivarTons("#0d8a6a");
    const ordem = [t.tom1, t.tom2, t.tom3, t.medioClaro, t.tom4, t.tom5].map(luminancia);
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
  });
});

describe("appearanceSchema", () => {
  it("a aparência padrão é válida e não inventa dado do órgão", () => {
    const padrao = aparenciaPadrao();
    expect(appearanceSchema.parse(padrao)).toEqual(padrao);
    expect(padrao.perfil).toEqual({});
    expect(padrao.atalhos.every((a) => a.href.startsWith("/busca?q="))).toBe(true);
  });

  it("exige de 3 a 6 atalhos, de 6 a 9 temas e de 4 a 6 palavras por tema", () => {
    const base = aparenciaPadrao();
    expect(appearanceSchema.safeParse({ ...base, atalhos: base.atalhos.slice(0, 2) }).success).toBe(
      false,
    );
    expect(appearanceSchema.safeParse({ ...base, temas: base.temas.slice(0, 5) }).success).toBe(
      false,
    );
    const tema = { ...base.temas[0]!, palavras: ["um", "dois", "três"] };
    expect(
      appearanceSchema.safeParse({ ...base, temas: [tema, ...base.temas.slice(1)] }).success,
    ).toBe(false);
  });

  it("recusa link com javascript: e cor fora do formato", () => {
    const base = aparenciaPadrao();
    const atalho = { ...base.atalhos[0]!, href: "javascript:alert(1)" };
    expect(
      appearanceSchema.safeParse({ ...base, atalhos: [atalho, ...base.atalhos.slice(1)] }).success,
    ).toBe(false);
    expect(appearanceSchema.safeParse({ ...base, corPrincipal: "red" }).success).toBe(false);
  });

  it("link interno começa com /, externo só com https (http e // são recusados)", () => {
    const base = aparenciaPadrao();
    const com = (href: string) =>
      appearanceSchema.safeParse({
        ...base,
        atalhos: [{ ...base.atalhos[0]!, href }, ...base.atalhos.slice(1)],
      }).success;
    expect(com("/servicos/iptu")).toBe(true);
    expect(com("https://nfse.exemplo.gov.br/")).toBe(true);
    expect(com("http://nfse.exemplo.gov.br/")).toBe(false);
    expect(com("//outro.site/")).toBe(false);
    expect(com("servicos/iptu")).toBe(false);
  });

  it("um só desenho: sem tema, cantos nem textura; cidadão de 6 a 9 temas, empresa até 6", () => {
    const base = aparenciaPadrao();
    expect(appearanceSchema.safeParse({ ...base, tema: "vivo" }).success).toBe(false);
    const empresa = base.temas.slice(0, 6).map((t) => ({ ...t, publico: "empresa" as const }));
    expect(
      appearanceSchema.safeParse({ ...base, temas: [...base.temas, ...empresa] }).success,
    ).toBe(true);
    expect(
      appearanceSchema.safeParse({ ...base, temas: [...base.temas, ...empresa, empresa[0]!] })
        .success,
    ).toBe(false);
  });

  it("cor de destaque passa no AA com texto escuro ou branco", () => {
    for (const cor of [DESTAQUE_PADRAO, "#f2b632", "#2a6fb0", "#ffd400", "#7a00ff", "#00ffcc"]) {
      const { fundo, texto } = derivarDestaque(cor);
      expect(contraste(fundo, texto)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("a identidade (cores, marca, brasão e links) é a lista de campos travados para a prefeitura", () => {
    expect([...camposIdentidade]).toEqual([
      "corPrincipal",
      "corDestaque",
      "marca",
      "marcaEscura",
      "brasao",
      "links",
    ]);
  });
});
