import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const diretorioFixtures = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../test/fixtures/pilotos",
);

describe("capturas reais dos pilotos", () => {
  const manifest = JSON.parse(readFileSync(join(diretorioFixtures, "manifest.json"), "utf8")) as {
    capturas: Record<string, string[]>;
    lacunas: Record<string, string>;
  };

  for (const [cidade, paginas] of Object.entries(manifest.capturas)) {
    it(`${cidade}: cada página listada veio do cache e tem metadados de origem`, () => {
      const slug = cidade
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replaceAll(" ", "-");
      const diretorioCidade = join(diretorioFixtures, slug);
      if (paginas.length === 0) {
        expect(manifest.lacunas[cidade]).toBeTruthy();
        return;
      }

      const arquivos = new Set(readdirSync(diretorioCidade));
      for (const pagina of paginas) {
        expect(arquivos.has(`${pagina}.html`)).toBe(true);
        const html = readFileSync(join(diretorioCidade, `${pagina}.html`), "utf8");
        const metadata = JSON.parse(
          readFileSync(join(diretorioCidade, `${pagina}.meta.json`), "utf8"),
        ) as {
          url: string;
          origem: string;
        };
        expect(html.length).toBeGreaterThan(100);
        expect(metadata.url).toMatch(/^https:\/\//);
        expect(metadata.origem).toBe(".cache/paginas");
      }
    });
  }
});
