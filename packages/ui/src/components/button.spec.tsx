import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, cn } from "../index.ts";

describe("Button", () => {
  it("renderiza um <button> com o estilo padrão e foco visível", () => {
    const html = renderToStaticMarkup(<Button>Publicar</Button>);

    expect(html).toMatch(/^<button /);
    expect(html).toContain("bg-primary");
    expect(html).toContain("focus-visible:outline-ring");
    expect(html).toContain(">Publicar</button>");
  });

  it("com asChild, aplica o estilo ao link filho", () => {
    const html = renderToStaticMarkup(
      <Button asChild variant="outline">
        <a href="/noticias">Notícias</a>
      </Button>,
    );

    expect(html).toMatch(/^<a /);
    expect(html).toContain('href="/noticias"');
    expect(html).toContain("border-border");
  });
});

describe("cn", () => {
  it("resolve conflitos de classes do Tailwind", () => {
    expect(cn("px-4", "px-2")).toBe("px-2");
  });
});
