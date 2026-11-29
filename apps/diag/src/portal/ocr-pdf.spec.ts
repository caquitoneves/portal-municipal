import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPO_ROOT } from "../util/repo-root.ts";
import {
  aplicarOcr,
  completarComOcr,
  criarLeitorOcr,
  type LeitorOcr,
  type PaginaOcr,
} from "./ocr-pdf.ts";
import { paginasIlegiveis } from "./pdf-texto.ts";

const PIATA = join(REPO_ROOT, "apps/diag/test/fixtures/pilotos/piata");
const MODELO = join(REPO_ROOT, ".cache/tesseract/por.traineddata");

const legivel = (rotulo: string) =>
  `${rotulo} Demonstrativo da receita corrente líquida `.repeat(10);

function leitorFalso(respostas: Record<number, string>): LeitorOcr & { pedidas: number[][] } {
  const pedidas: number[][] = [];
  return {
    pedidas,
    async lerPaginas(_bytes, paginas) {
      pedidas.push(paginas);
      return paginas.map((pagina) => ({ pagina, texto: respostas[pagina] ?? "", confianca: 80 }));
    },
    async encerrar() {},
  };
}

describe("aplicarOcr e completarComOcr", () => {
  it("só pede OCR das páginas ilegíveis e marca quais vieram dele", async () => {
    const texto = { paginas: [legivel("p1"), "", "carimbo curto", legivel("p4")] };
    const leitor = leitorFalso({ 2: legivel("ocr2"), 3: legivel("ocr3") });
    const completo = await completarComOcr(texto, new Uint8Array(), leitor);
    expect(leitor.pedidas).toEqual([[2, 3]]);
    expect(completo.paginasOcr).toEqual([2, 3]);
    expect(completo.paginas[0]).toBe(texto.paginas[0]);
    expect(completo.paginas[1]).toContain("ocr2");
    expect(paginasIlegiveis(completo)).toEqual([]);
  });

  it("PDF todo legível não chama o OCR", async () => {
    const leitor = leitorFalso({});
    const texto = { paginas: [legivel("p1")] };
    expect(await completarComOcr(texto, new Uint8Array(), leitor)).toBe(texto);
    expect(leitor.pedidas).toEqual([]);
  });

  it("página que o OCR também não lê continua ilegível; página fora do PDF é ignorada", () => {
    const resultado = aplicarOcr({ paginas: ["", ""] }, [
      { pagina: 1, texto: "~~ ;; ..", confianca: 12 },
      { pagina: 9, texto: legivel("x"), confianca: 90 },
    ]);
    expect(resultado.paginasOcr).toEqual([1]);
    expect(paginasIlegiveis(resultado)).toEqual([1, 2]);
  });
});

describe("fixture de OCR de Piatã (6º bim. 2025)", () => {
  const fixture = JSON.parse(readFileSync(join(PIATA, "rreo-6bim-2025.ocr.json"), "utf8")) as {
    escala: number;
    paginas: PaginaOcr[];
  };

  it("cobre as 34 páginas ilegíveis do PDF (todas menos a 5)", () => {
    expect(fixture.paginas.map((p) => p.pagina)).toEqual(
      Array.from({ length: 35 }, (_, i) => i + 1).filter((p) => p !== 5),
    );
  });
});

describe.skipIf(!existsSync(MODELO))(
  "OCR real, sem rede (precisa do modelo em .cache/tesseract)",
  () => {
    it("renderiza a p. 15 no Chromium e lê o cabeçalho do Anexo 7 (Restos a Pagar)", async () => {
      // Cache temporário: força renderização e OCR de verdade, sem reaproveitar texto guardado.
      const dir = mkdtempSync(join(tmpdir(), "diag-ocr-"));
      mkdirSync(join(dir, "tesseract"));
      copyFileSync(MODELO, join(dir, "tesseract/por.traineddata"));
      const leitor = criarLeitorOcr(dir);
      try {
        const bytes = new Uint8Array(readFileSync(join(PIATA, "rreo-6bim-2025.pdf")));
        const [pagina] = await leitor.lerPaginas(bytes, [15]);
        expect(pagina!.pagina).toBe(15);
        expect(pagina!.texto).toMatch(/RESTOS A PAGAR/);
        expect(pagina!.texto).toMatch(/RREO\s*[-–—]\s*An\p{L}{1,4}\s*7\b/u);

        // Segunda leitura vem do cache em disco.
        const inicio = Date.now();
        await leitor.lerPaginas(bytes, [15]);
        expect(Date.now() - inicio).toBeLessThan(1_000);
      } finally {
        await leitor.encerrar();
        rmSync(dir, { recursive: true, force: true });
      }
    }, 120_000);
  },
);
