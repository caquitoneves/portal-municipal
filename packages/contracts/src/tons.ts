/**
 * Tons do órgão a partir de uma cor (OKLCH, mesmo matiz), com contraste AA
 * garantido (WCAG 2.2, 1.4.3): texto branco sobre tom1, tom2 e tom3; texto
 * escuro sobre tom4 e tom5; links (tom3) sobre branco e sobre tom5. Cor que
 * não passa é escurecida no mesmo tom, nunca trocada (decisão do fundador,
 * 30/11/2026); o painel avisa "Ajustamos sua cor para garantir a leitura".
 */
export interface Tons {
  tom1: string;
  tom2: string;
  tom3: string;
  tom4: string;
  tom5: string;
  /** Tom médio-claro: luzes do duotone das fotos de notícia. */
  medioClaro: string;
  /** A cor principal foi escurecida para passar no contraste. */
  ajustada: boolean;
}

export const BRANCO = "#ffffff";
export const TINTA = "#1b1f1d";

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const hexParaRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const rgbParaHex = (rgb: number[]) =>
  "#" +
  rgb
    .map((c) =>
      Math.round(Math.min(1, Math.max(0, c)) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

function paraOklch(h: string): [number, number, number] {
  const [r, g, b] = hexParaRgb(h).map(lin) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}

/** OKLCH para hex; reduz o croma até caber no sRGB, mantendo o matiz. */
function deOklch([L, C, H]: [number, number, number]): string {
  for (let c = C; c >= 0; c -= 0.002) {
    const A = c * Math.cos(H);
    const B = c * Math.sin(H);
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (rgb.every((v) => v >= -0.0005 && v <= 1.0005)) return rgbParaHex(rgb.map(gam));
  }
  return rgbParaHex([L, L, L].map(gam));
}

export function luminancia(h: string): number {
  const [r, g, b] = hexParaRgb(h).map(lin) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Escurece (passo < 0) ou clareia (passo > 0) em L, no mesmo matiz, até `ok`. */
function ajustar(hex: string, passo: number, ok: (cor: string) => boolean): string {
  const [L0, C, H] = paraOklch(hex);
  let L = L0;
  let cor = hex.toLowerCase();
  while (!ok(cor) && L > 0.02 && L < 0.99) {
    L += passo;
    cor = deOklch([L, C, H]);
  }
  return cor;
}

export function derivarTons(corPrincipal: string): Tons {
  const primaria = /^#[0-9a-f]{6}$/i.test(corPrincipal) ? corPrincipal.toLowerCase() : "#2a6fb0";
  const [, C, H] = paraOklch(primaria);
  const tom5 = deOklch([0.965, Math.min(C, 0.03), H]);
  const tom3 = ajustar(
    primaria,
    -0.005,
    (c) => contraste(c, BRANCO) >= 4.5 && contraste(c, tom5) >= 4.5,
  );
  const [L3] = paraOklch(tom3);
  const tom2 = ajustar(deOklch([L3 - 0.09, C, H]), -0.005, (c) => contraste(c, BRANCO) >= 7);
  const tom1 = ajustar(
    deOklch([L3 - 0.2, Math.min(C, 0.12), H]),
    -0.005,
    (c) => contraste(c, BRANCO) >= 12,
  );
  const tom4 = ajustar(
    deOklch([0.84, Math.min(C, 0.09), H]),
    0.005,
    (c) => contraste(c, TINTA) >= 9,
  );
  const [L4] = paraOklch(tom4);
  const medioClaro = deOklch([(L3 + L4) / 2, C, H]);
  return { tom1, tom2, tom3, tom4, tom5, medioClaro, ajustada: tom3 !== primaria };
}

/**
 * Valores da tabela do filtro SVG de duotone (feComponentTransfer, em sRGB):
 * sombras em `escuro`, luzes em `claro`. Aplicado por CSS, sem JS no cliente.
 * Na capa, as luzes param no tom3, o mais claro que ainda dá 4,5:1 com branco:
 * o texto branco passa em qualquer ponto da foto.
 */
export function tabelaDuotone(escuro: string, claro: string): [string, string, string] {
  const a = hexParaRgb(escuro);
  const b = hexParaRgb(claro);
  return [0, 1, 2].map((i) => `${a[i]!.toFixed(4)} ${b[i]!.toFixed(4)}`) as [
    string,
    string,
    string,
  ];
}

/**
 * Cor de destaque (botão Buscar e faixas de ação): o texto é escuro ou branco,
 * o que passar de 4,5:1; se nenhum passar, a cor escurece no mesmo tom até o
 * branco passar (mesma regra da cor principal, com aviso no painel).
 */
export function derivarDestaque(cor: string): { fundo: string; texto: string; ajustada: boolean } {
  const base = /^#[0-9a-f]{6}$/i.test(cor) ? cor.toLowerCase() : "#e4603f";
  if (contraste(base, TINTA) >= 4.5) return { fundo: base, texto: TINTA, ajustada: false };
  if (contraste(base, BRANCO) >= 4.5) return { fundo: base, texto: BRANCO, ajustada: false };
  const fundo = ajustar(base, -0.005, (c) => contraste(c, BRANCO) >= 4.5);
  return { fundo, texto: BRANCO, ajustada: fundo !== base };
}
