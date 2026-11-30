import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { extrairTextoPdf } from "../portal/pdf-texto.ts";
import { gerarPdfRelatorio, markdownParaHtml, montarHtmlRelatorio } from "./pdf.ts";

const FIXTURES = join(import.meta.dirname, "../../test/fixtures/pilotos/relatorios");

describe("markdownParaHtml", () => {
  it("converte títulos, parágrafos, listas, negrito e separador", () => {
    const html = markdownParaHtml(
      [
        "# Título",
        "",
        "## Seção",
        "",
        "Texto **forte**.",
        "",
        "- item 1",
        "- item 2",
        "",
        "---",
        "",
        "Rodapé",
      ].join("\n"),
    );

    expect(html).toBe(
      [
        "<h1>Título</h1>",
        "<h2>Seção</h2>",
        "<p>Texto <strong>forte</strong>.</p>",
        "<ul>\n<li>item 1</li>\n<li>item 2</li>\n</ul>",
        "<hr>",
        "<p>Rodapé</p>",
      ].join("\n"),
    );
  });

  it("preserva as quebras de linha de um bloco (comparação com o território)", () => {
    expect(markdownParaHtml("Território: X.\nMédia: 58,39%.")).toBe(
      "<p>Território: X.<br>\nMédia: 58,39%.</p>",
    );
  });

  it("transforma URLs em links sem engolir a pontuação seguinte", () => {
    const html = markdownParaHtml(
      "- evidência: https://www.piata.ba.gov.br/rreo?a=1&b=2, coletado em 2026.",
    );

    expect(html).toContain(
      '<a href="https://www.piata.ba.gov.br/rreo?a=1&amp;b=2">https://www.piata.ba.gov.br/rreo?a=1&amp;b=2</a>, coletado',
    );
  });

  it("transforma o caminho da captura em link relativo (relatorio.html, passo 6.5)", () => {
    const html = markdownParaHtml(
      "- achado — coletado em 29/11/2026, 22:03; captura: capturas/02-ldo-do-exercicio-vigente.png.",
    );

    expect(html).toContain(
      '<a href="capturas/02-ldo-do-exercicio-vigente.png">capturas/02-ldo-do-exercicio-vigente.png</a>.',
    );
  });

  it("escapa HTML vindo do portal (trecho de prova), nunca o interpreta", () => {
    const html = markdownParaHtml('Trecho: <script>alert("x")</script>');

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("montarHtmlRelatorio", () => {
  it("monta um documento pt-BR em UTF-8 com o título do relatório", () => {
    const html = montarHtmlRelatorio("# Diagnóstico — Piatã/BA\n\nTexto");

    expect(html).toContain('<html lang="pt-BR">');
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain("<title>Diagnóstico — Piatã/BA</title>");
  });
});

describe("gerarPdfRelatorio (Chromium local, sem rede)", () => {
  it("imprime o relatório de Piatã com acentos, vírgula decimal e rodapé", async () => {
    const markdown = readFileSync(join(FIXTURES, "piata", "relatorio.md"), "utf8");

    const pdf = await gerarPdfRelatorio(markdown);

    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    const texto = (await extrairTextoPdf(new Uint8Array(pdf))).paginas
      .join(" ")
      .replace(/\s+/g, " ");
    expect(texto).toContain("Diagnóstico — Piatã/BA");
    expect(texto).toContain("90,59%");
    expect(texto).toContain("Nota estimada, sem promessa de nota ou selo.");
    expect(texto).toMatch(/Página 1 de \d+/);
  }, 60_000);
});
