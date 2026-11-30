import { describe, expect, it } from "vitest";
import { aparenciaPadrao, appearanceSchema, temasProntos } from "./appearance.ts";
import { BRANCO, contraste, derivarTons, luminancia, TINTA } from "./tons.ts";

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
  ])("%s, nas %#ª regra, para as 4.320 cores", (_, regra) => {
    const falhas = cores.filter((cor) => !regra(derivarTons(cor)));
    expect(falhas).toEqual([]);
  });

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

  it("os 3 temas prontos mudam só cor, capa e cantos", () => {
    expect(Object.keys(temasProntos)).toEqual(["sereno", "vivo", "cidade"]);
    expect(temasProntos.cidade.capa).toBe("ilustracao");
    expect(temasProntos.sereno.capa).toBe("tons");
    expect(temasProntos.vivo.capa).toBe("tons");
  });
});
