import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { aparenciaPadrao, type Appearance } from "@portal/contracts";
import { Marca } from "./marca.tsx";

const arquivo = (assetId: string) => ({ assetId, type: "image/png" as const });
const com = (patch: Partial<Appearance>) => ({ ...aparenciaPadrao(), ...patch }) as Appearance;
const marca = arquivo("00000000-0000-4000-8000-00000000000a");
const escura = arquivo("00000000-0000-4000-8000-00000000000b");

describe("marca no alto contraste (Cartilha PNTP 2026, critério 13.3, p. 178)", () => {
  it("leva a versão para fundo escuro no cabeçalho, com o mesmo texto alternativo", () => {
    const html = renderToStaticMarkup(
      createElement(Marca, { appearance: com({ marca, marcaEscura: escura }), name: "Prefeitura" }),
    );
    expect(html).toContain(
      'class="marca-imagem marca-contraste" src="/api/media/' + escura.assetId,
    );
    expect(html.match(/alt="Prefeitura, página inicial"/g)).toHaveLength(2);
  });

  it("a marca do cabeçalho baixa com prioridade alta (LCP); a do rodapé espera (lazy)", () => {
    const cabecalho = renderToStaticMarkup(
      createElement(Marca, { appearance: com({ marca }), name: "Prefeitura" }),
    );
    expect(cabecalho).toMatch(
      /<img class="marca-imagem"[^>]*fetchPriority="high"[^>]*loading="eager"/,
    );
    const rodape = renderToStaticMarkup(
      createElement(Marca, { appearance: com({ marca }), name: "Prefeitura", fundoEscuro: true }),
    );
    expect(rodape).not.toContain("fetchPriority");
    expect(rodape).toMatch(/<img class="marca-imagem"[^>]*loading="lazy"/);
  });

  it("sem a versão escura, não repete a imagem", () => {
    const html = renderToStaticMarkup(
      createElement(Marca, { appearance: com({ marca }), name: "Prefeitura" }),
    );
    expect(html).not.toContain("marca-contraste");
  });

  it("o alto contraste troca a imagem e tira o filtro cinza da marca", () => {
    const css = readFileSync(new URL("../app/portal.css", import.meta.url), "utf8");
    expect(css).toMatch(
      /\.marca:has\(\.marca-contraste\) \.marca-imagem:not\(\.marca-contraste\) \{\s*display: none;/,
    );
    expect(css).toMatch(/:root\[data-contraste="alto"\] \.marca \.marca-imagem \{\s*filter: none;/);
  });
});
