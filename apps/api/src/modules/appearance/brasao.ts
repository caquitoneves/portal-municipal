import { inflateSync } from "node:zlib";

/**
 * Validação do brasão (decisão do fundador, 30/11/2026): SVG preferido; PNG
 * com fundo transparente e no mínimo 512 px. Sem biblioteca nova: o PNG é
 * lido com o zlib do Node.
 */
export type ResultadoBrasao = { ok: true } | { ok: false; motivo: string };

const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const LADO_MINIMO = 512;

/**
 * SVG só com desenho: nada que execute código ou busque recurso externo. O
 * arquivo também é servido com CSP `sandbox` e só aparece em `<img>`.
 */
const PROIBIDO_NO_SVG: Array<[RegExp, string]> = [
  [/<script\b/i, "script"],
  [/<foreignObject\b/i, "foreignObject"],
  [/<(?:iframe|embed|object|audio|video|animate\w*|set)\b/i, "elemento ativo"],
  [/\son[a-z]+\s*=/i, "atributo de evento (on…)"],
  [/javascript:|data:text\/html/i, "endereço executável"],
  [/<!ENTITY|<!DOCTYPE/i, "DOCTYPE ou entidade"],
  [/(?:xlink:)?href\s*=\s*["'](?!#)/i, "link externo"],
  [/url\(\s*["']?(?!#)/i, "recurso externo em url()"],
  [/@import/i, "@import"],
];

export function validarSvg(bytes: Buffer): ResultadoBrasao {
  const texto = bytes.toString("utf8");
  if (!/^\s*(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(texto))
    return { ok: false, motivo: "O arquivo não é um SVG." };
  for (const [padrao, nome] of PROIBIDO_NO_SVG)
    if (padrao.test(texto))
      return { ok: false, motivo: `O SVG tem ${nome}; envie um SVG só com o desenho do brasão.` };
  const desenho = texto.replace(/^\s*<\?xml[^>]*\?>\s*/, "").replace(/<!--[\s\S]*?-->/g, "");
  const tags = new Set(
    "svg g path rect circle ellipse line polyline polygon title desc defs clipPath linearGradient radialGradient stop".split(
      " ",
    ),
  );
  const attrs = new Set(
    "xmlns id version width height viewBox preserveAspectRatio d x y x1 x2 y1 y2 cx cy r rx ry fx fy gradientTransform gradientUnits spreadMethod points transform fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-opacity opacity clip-path clip-rule stop-color stop-opacity offset".split(
      " ",
    ),
  );
  const stack: string[] = [];
  let pos = 0;
  let roots = 0;
  const invalid = {
    ok: false,
    motivo: "Envie um SVG válido feito apenas de formas e caminhos.",
  } as const;
  for (const token of desenho.matchAll(/<\/?[A-Za-z][^<>]*>/g)) {
    const start = token.index ?? pos;
    const textBetween = desenho.slice(pos, start);
    if (
      /[<>&]/.test(textBetween) ||
      (textBetween.trim() && !["title", "desc"].includes(stack.at(-1) ?? ""))
    )
      return invalid;
    pos = start + token[0].length;
    const parts = /^<(\/?)([A-Za-z][A-Za-z0-9]*)\s*([\s\S]*?)\s*(\/?)>$/.exec(token[0]);
    if (!parts) return invalid;
    const [, closing, tag, attributes, selfClosed] = parts;
    if (!tag || !tags.has(tag)) return invalid;
    if (closing) {
      if (attributes || selfClosed || stack.pop() !== tag) return invalid;
      continue;
    }
    if (!stack.length && (++roots !== 1 || tag !== "svg")) return invalid;
    let tail = attributes ?? "";
    const seenAttrs = new Set<string>();
    while (tail.trim()) {
      const attribute = /^\s*([A-Za-z][\w-]*)\s*=\s*(["'])(.*?)\2(?=\s|$)/.exec(tail);
      if (!attribute) return invalid;
      const [, name, , value] = attribute;
      if (!name || !attrs.has(name) || seenAttrs.has(name) || !value || /[&<>{};\\]/.test(value))
        return invalid;
      if (name === "xmlns" && value !== "http://www.w3.org/2000/svg") return invalid;
      if (/url\s*\(/i.test(value) && !/^url\(#[a-z0-9_.:-]+\)$/i.test(value)) return invalid;
      seenAttrs.add(name);
      tail = tail.slice(attribute[0].length);
    }
    if (!selfClosed) stack.push(tag);
  }
  if (roots !== 1 || stack.length || desenho.slice(pos).trim()) return invalid;
  return { ok: true };
}

interface Png {
  largura: number;
  altura: number;
  tipoCor: number;
  profundidade: number;
  temTrns: boolean;
  dados: Buffer[];
}

function lerPng(bytes: Buffer): Png | null {
  if (!bytes.subarray(0, 8).equals(PNG)) return null;
  const png: Png = {
    largura: 0,
    altura: 0,
    tipoCor: 0,
    profundidade: 0,
    temTrns: false,
    dados: [],
  };
  let pos = 8;
  while (pos + 8 <= bytes.length) {
    const tamanho = bytes.readUInt32BE(pos);
    const tipo = bytes.toString("ascii", pos + 4, pos + 8);
    if (tamanho > bytes.length - pos - 12) return null;
    const corpo = bytes.subarray(pos + 8, pos + 8 + tamanho);
    if (tipo === "IHDR") {
      if (corpo.length !== 13) return null;
      png.largura = corpo.readUInt32BE(0);
      png.altura = corpo.readUInt32BE(4);
      png.profundidade = corpo[8]!;
      png.tipoCor = corpo[9]!;
      if (corpo[12] !== 0) return null; // entrelaçado: fora do escopo
    } else if (tipo === "tRNS") png.temTrns = true;
    else if (tipo === "IDAT") png.dados.push(corpo);
    else if (tipo === "IEND") break;
    pos += 12 + tamanho;
  }
  return png.largura ? png : null;
}

/** Alfa dos 4 cantos (PNG RGBA ou cinza+alfa de 8 bits), desfazendo os filtros de linha. */
function alfaDosCantos(png: Png): number[] | null {
  const canais = png.tipoCor === 6 ? 4 : png.tipoCor === 4 ? 2 : 0;
  if (!canais || png.profundidade !== 8) return null;
  const bpp = canais;
  const linha = png.largura * bpp;
  const length = (linha + 1) * png.altura;
  const bruto = inflateSync(Buffer.concat(png.dados), { maxOutputLength: length });
  if (bruto.length !== length) return null;
  const atual = Buffer.alloc(linha);
  let anterior = Buffer.alloc(linha);
  const cantos: number[] = [];
  for (let y = 0; y < png.altura; y++) {
    const inicio = y * (linha + 1);
    const filtro = bruto[inicio]!;
    for (let x = 0; x < linha; x++) {
      const raw = bruto[inicio + 1 + x]!;
      const a = x >= bpp ? atual[x - bpp]! : 0;
      const b = anterior[x]!;
      const c = x >= bpp ? anterior[x - bpp]! : 0;
      let valor = raw;
      if (filtro === 1) valor = raw + a;
      else if (filtro === 2) valor = raw + b;
      else if (filtro === 3) valor = raw + ((a + b) >> 1);
      else if (filtro === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        valor = raw + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      atual[x] = valor & 255;
    }
    if (y === 0 || y === png.altura - 1) cantos.push(atual[bpp - 1]!, atual[linha - 1]!);
    anterior = Buffer.from(atual);
  }
  return cantos;
}

/**
 * Brasão: no mínimo 512 px no menor lado. Marca (brasão e nome num só arquivo,
 * horizontal): no mínimo 512 px de largura e 96 px de altura.
 */
export function validarPng(bytes: Buffer, uso: "brasao" | "marca" = "brasao"): ResultadoBrasao {
  const png = lerPng(bytes);
  if (!png) return { ok: false, motivo: "O arquivo não é um PNG válido." };
  if (uso === "brasao" && Math.min(png.largura, png.altura) < LADO_MINIMO)
    return {
      ok: false,
      motivo: `O PNG tem ${png.largura}×${png.altura} px; envie com no mínimo ${LADO_MINIMO} px no menor lado.`,
    };
  if (uso === "marca" && (png.largura < LADO_MINIMO || png.altura < 96))
    return {
      ok: false,
      motivo: `O PNG tem ${png.largura}×${png.altura} px; envie a marca com no mínimo ${LADO_MINIMO} px de largura e 96 px de altura.`,
    };
  const semAlfa = png.tipoCor !== 6 && png.tipoCor !== 4 && !png.temTrns;
  if (semAlfa) return { ok: false, motivo: "O PNG tem fundo opaco; envie com fundo transparente." };
  if (Math.max(png.largura, png.altura) > 2048)
    return { ok: false, motivo: "Use um PNG com até 2048 px por lado." };
  let cantos: number[] | null;
  try {
    cantos = alfaDosCantos(png);
  } catch {
    return { ok: false, motivo: "O arquivo não é um PNG válido." };
  }
  if (!cantos)
    return { ok: false, motivo: "Use um PNG RGBA de 8 bits com transparência nos cantos." };
  if (cantos && cantos.every((alfa) => alfa === 255))
    return { ok: false, motivo: "O PNG tem fundo opaco; envie com fundo transparente." };
  return { ok: true };
}

export function validarBrasao(
  bytes: Buffer,
  tipo: "image/svg+xml" | "image/png",
  campo: "brasao" | "marca" | "marcaEscura" = "brasao",
): ResultadoBrasao {
  if (tipo === "image/svg+xml") return validarSvg(bytes);
  return validarPng(bytes, campo === "brasao" ? "brasao" : "marca");
}
