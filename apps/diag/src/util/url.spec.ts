import { describe, expect, it } from "vitest";
import { normalizarUrlPortal } from "./url.ts";

describe("normalizarUrlPortal", () => {
  it("adiciona https e passa para minusculas um host sem esquema", () => {
    expect(normalizarUrlPortal("WWW.PIATA.BA.GOV.BR")).toBe("https://www.piata.ba.gov.br");
  });

  it("mantem o esquema explicito, so normalizando a caixa", () => {
    expect(normalizarUrlPortal("HTTPS://WWW.JITAUNA.BA.GOV.BR/")).toBe(
      "https://www.jitauna.ba.gov.br/",
    );
  });

  it("mantem o caminho quando ja existir", () => {
    expect(normalizarUrlPortal("www.ibitiara.ba.gov.br/transparencia")).toBe(
      "https://www.ibitiara.ba.gov.br/transparencia",
    );
  });

  it("remove espacos nas pontas", () => {
    expect(normalizarUrlPortal("  www.aiquara.ba.gov.br  ")).toBe("https://www.aiquara.ba.gov.br");
  });

  it("rejeita URL vazia", () => {
    expect(() => normalizarUrlPortal("")).toThrow();
  });
});
