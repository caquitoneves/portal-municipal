import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { createWorker, OEM, type Worker } from "tesseract.js";
import { z } from "zod";
import { CacheEmDisco } from "../rede/cache.ts";
import { paginasIlegiveis, type TextoPdf } from "./pdf-texto.ts";

/**
 * Escala de renderização (1 = 72 dpi). Medido no RREO de Piatã (6º bim.
 * 2025): com 2, a confiança ficou em 38–49 e o cabeçalho do Anexo 1 saiu
 * "RREO - Anes 1Q.6F."; com 3,5, ficou em 69–91 e os cabeçalhos saíram
 * certos, a cerca de 3,5 s por página.
 */
export const ESCALA_OCR = 3.5;
/** Entra na chave do cache: mudar escala ou modelo invalida o texto guardado. */
const VERSAO_OCR = `tesseract-por-lstm-escala-${ESCALA_OCR}`;
const IDIOMA_OCR = "por";
/** Origem fictícia: a página de renderização não fala com nenhum servidor real. */
const ORIGEM_LOCAL = "http://diag-ocr.local";

export interface PaginaOcr {
  /** 1-indexada. */
  pagina: number;
  texto: string;
  /** 0–100, como o tesseract informa. */
  confianca: number;
}

const paginaOcrSchema = z.object({
  pagina: z.number().int().min(1),
  texto: z.string(),
  confianca: z.number().min(0).max(100),
});

export interface LeitorOcr {
  /** OCR das páginas pedidas (1-indexadas), na ordem pedida. */
  lerPaginas(bytesPdf: Uint8Array, paginas: number[]): Promise<PaginaOcr[]>;
  encerrar(): Promise<void>;
}

/**
 * Troca o texto das páginas ilegíveis pelo texto do OCR e marca quais
 * vieram do OCR. Página que continua ilegível depois do OCR fica com o
 * texto do OCR mesmo assim -- `paginasIlegiveis` continua apontando-a.
 */
export function aplicarOcr(texto: TextoPdf, ocr: PaginaOcr[]): TextoPdf {
  const paginas = [...texto.paginas];
  const paginasOcr = new Set(texto.paginasOcr ?? []);
  for (const { pagina, texto: lido } of ocr) {
    if (pagina < 1 || pagina > paginas.length) continue;
    paginas[pagina - 1] = lido.replace(/\s+/g, " ").trim();
    paginasOcr.add(pagina);
  }
  return { paginas, paginasOcr: [...paginasOcr].sort((a, b) => a - b) };
}

/** Passa pelo OCR só as páginas sem texto legível. Sem página ilegível, nada muda. */
export async function completarComOcr(
  texto: TextoPdf,
  bytesPdf: Uint8Array,
  leitor: LeitorOcr,
): Promise<TextoPdf> {
  const ilegiveis = paginasIlegiveis(texto);
  if (ilegiveis.length === 0) return texto;
  return aplicarOcr(texto, await leitor.lerPaginas(bytesPdf, ilegiveis));
}

function diretorioPdfjs(): string {
  return dirname(fileURLToPath(import.meta.resolve("pdfjs-dist/legacy/build/pdf.min.mjs")));
}

/**
 * Abre uma página do Chromium que só enxerga a origem local: serve o pdf.js
 * e o PDF, e aborta qualquer outra requisição (o PDF não chama a rede).
 */
async function abrirPaginaRenderizacao(navegador: Browser, bytesPdf: Uint8Array): Promise<Page> {
  const pasta = diretorioPdfjs();
  const pagina = await navegador.newPage();
  await pagina.route("**/*", async (rota) => {
    const url = new URL(rota.request().url());
    if (url.origin !== ORIGEM_LOCAL) return rota.abort();
    if (url.pathname === "/") {
      return rota.fulfill({
        body: "<!doctype html><html><body></body></html>",
        contentType: "text/html",
      });
    }
    if (url.pathname === "/documento.pdf") {
      return rota.fulfill({ body: Buffer.from(bytesPdf), contentType: "application/pdf" });
    }
    if (url.pathname === "/pdf.min.mjs" || url.pathname === "/pdf.worker.min.mjs") {
      return rota.fulfill({
        body: readFileSync(join(pasta, url.pathname.slice(1))),
        contentType: "text/javascript",
      });
    }
    return rota.abort();
  });
  await pagina.goto(`${ORIGEM_LOCAL}/`);
  // Vai como texto, não como função: o import() dinâmico precisa chegar
  // intacto ao Chromium (transformadores como o do Vitest o reescrevem).
  await pagina.evaluate(`(async () => {
    const pdfjs = await import("${ORIGEM_LOCAL}/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = "${ORIGEM_LOCAL}/pdf.worker.min.mjs";
    globalThis.documentoPdf = await pdfjs.getDocument({ url: "${ORIGEM_LOCAL}/documento.pdf" }).promise;
  })()`);
  return pagina;
}

/** Renderiza uma página (1-indexada) em PNG, na escala do OCR. */
async function renderizarPagina(pagina: Page, numero: number): Promise<Buffer> {
  const dataUrl = await pagina.evaluate(
    async ({ numero, escala }) => {
      // Roda no Chromium; o projeto não carrega os tipos do DOM, então tipa só o que usa.
      interface Canvas {
        width: number;
        height: number;
        toDataURL(tipo: string): string;
      }
      interface PaginaPdfjs {
        getViewport(p: { scale: number }): { width: number; height: number };
        render(p: { canvas: Canvas; viewport: unknown }): { promise: Promise<void> };
        cleanup(): void;
      }
      const dom = (globalThis as unknown as { document: { createElement(t: "canvas"): Canvas } })
        .document;
      const documento = (globalThis as Record<string, unknown>).documentoPdf as {
        getPage(n: number): Promise<PaginaPdfjs>;
      };
      const p = await documento.getPage(numero);
      const viewport = p.getViewport({ scale: escala });
      const canvas = dom.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await p.render({ canvas, viewport }).promise;
      p.cleanup();
      return canvas.toDataURL("image/png");
    },
    { numero, escala: ESCALA_OCR },
  );
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
}

/**
 * Leitor de OCR com Chromium e worker do tesseract abertos só no primeiro
 * uso (a maioria dos PDFs tem texto e nunca chega aqui). O resultado de
 * cada página fica em `<cache>/ocr`, chaveado pelo hash do PDF.
 */
export function criarLeitorOcr(diretorioCache: string): LeitorOcr {
  const cache = new CacheEmDisco(join(diretorioCache, "ocr"));
  let navegador: Browser | null = null;
  let worker: Worker | null = null;

  async function abrir(): Promise<{ navegador: Browser; worker: Worker }> {
    navegador ??= await chromium.launch({ headless: true });
    if (!worker) {
      // O tesseract grava o modelo com fs.writeFile e ignora o erro se a
      // pasta não existir -- sem isto, baixaria o modelo a cada execução.
      const pastaModelo = join(diretorioCache, "tesseract");
      mkdirSync(pastaModelo, { recursive: true });
      worker = await createWorker(IDIOMA_OCR, OEM.LSTM_ONLY, { cachePath: pastaModelo });
    }
    return { navegador, worker };
  }

  async function lerPaginas(bytesPdf: Uint8Array, paginas: number[]): Promise<PaginaOcr[]> {
    const hash = createHash("sha256").update(bytesPdf).digest("hex");
    const chave = (n: number) => `ocr:${VERSAO_OCR}:${hash}:p${n}`;
    const resultado = new Map<number, PaginaOcr>();

    for (const n of paginas) {
      const emCache = cache.ler<unknown>(chave(n));
      const valido = emCache ? paginaOcrSchema.safeParse(emCache.dados) : null;
      if (valido?.success) resultado.set(n, valido.data);
    }

    const faltam = paginas.filter((n) => !resultado.has(n));
    if (faltam.length > 0) {
      const abertos = await abrir();
      const pagina = await abrirPaginaRenderizacao(abertos.navegador, bytesPdf);
      try {
        for (const n of faltam) {
          const imagem = await renderizarPagina(pagina, n);
          const { data } = await abertos.worker.recognize(imagem);
          const lida = paginaOcrSchema.parse({
            pagina: n,
            texto: data.text,
            confianca: data.confidence,
          });
          cache.gravar(chave(n), lida, new Date().toISOString());
          resultado.set(n, lida);
        }
      } finally {
        await pagina.close();
      }
    }

    return paginas.map((n) => resultado.get(n)!);
  }

  async function encerrar(): Promise<void> {
    await worker?.terminate();
    await navegador?.close();
    worker = null;
    navegador = null;
  }

  return { lerPaginas, encerrar };
}
