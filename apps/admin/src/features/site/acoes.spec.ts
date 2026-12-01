import { describe, expect, it } from "vitest";
import type { AdminSiteEntry } from "@portal/contracts";
import { ordenarPorAtencao, paginar, podePublicar, proximaAcao } from "./acoes.ts";

const ana = "00000000-0000-4000-8000-0000000000a1";
const bruno = "00000000-0000-4000-8000-0000000000b2";
const entrada = (
  state: AdminSiteEntry["state"],
  submittedBy: string | null = null,
): AdminSiteEntry => ({
  id: "00000000-0000-4000-8000-000000000001",
  slug: "aviso",
  parentId: null,
  payload: {
    kind: "page",
    title: "Aviso",
    body: { type: "doc", content: [{ type: "paragraph" }] },
  },
  state,
  revision: 2,
  publishedAt: null,
  submittedBy,
});

describe("papéis no painel (pedido do fundador, 30/11/2026)", () => {
  it("o Editor não vê 'Revisar e publicar': vê 'Aguardando publicador'", () => {
    expect(proximaAcao(entrada("review", ana), "editor", ana).rotulo).toBe("Aguardando publicador");
    expect(proximaAcao(entrada("review", bruno), "editor", ana).rotulo).toBe(
      "Aguardando publicador",
    );
  });

  it("o Publicador revisa e publica o que outra pessoa enviou", () => {
    expect(proximaAcao(entrada("review", ana), "publicador", bruno).rotulo).toBe(
      "Revisar e publicar",
    );
  });

  it("ninguém publica o que ele mesmo enviou, nem o admin", () => {
    expect(podePublicar(entrada("review", ana), "admin", ana)).toBe(false);
    expect(proximaAcao(entrada("review", ana), "admin", ana).rotulo).toBe("Aguardando publicador");
    expect(podePublicar(entrada("review", ana), "admin", bruno)).toBe(true);
  });

  it("rascunho: quem edita continua editando; o Publicador só vê", () => {
    expect(proximaAcao(entrada("draft"), "editor", ana).rotulo).toBe("Continuar editando");
    expect(proximaAcao(entrada("draft"), "publicador", ana).rotulo).toBe("Ver");
  });
});

describe("paginação das listas", () => {
  it("as contagens batem com a lista e passa de página quando há mais de 10", () => {
    const itens = Array.from({ length: 23 }, (_, i) => i);
    expect(paginar(itens, 1)).toMatchObject({ atual: 1, total: 3 });
    expect(paginar(itens, 3).itens).toEqual([20, 21, 22]);
    expect(paginar(itens, 9).atual).toBe(3);
    expect(paginar([], 1)).toMatchObject({ itens: [], atual: 1, total: 1 });
  });
});

describe("ordem da lista", () => {
  it("põe em revisão primeiro, depois rascunhos e o publicado mais recente antes", () => {
    const com = (
      state: AdminSiteEntry["state"],
      title: string,
      publishedAt: string | null = null,
    ) => ({
      ...entrada(state),
      publishedAt,
      payload: { ...entrada(state).payload, title },
    });
    const lista = [
      com("published", "Antiga", "2026-11-01T10:00:00.000Z"),
      com("draft", "Rascunho"),
      com("published", "Recente", "2026-11-30T10:00:00.000Z"),
      com("review", "Revisar"),
    ];
    expect(ordenarPorAtencao(lista).map((e) => e.payload.title)).toEqual([
      "Revisar",
      "Rascunho",
      "Recente",
      "Antiga",
    ]);
  });
});
