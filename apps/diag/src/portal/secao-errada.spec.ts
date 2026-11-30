import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Evidencia } from "./evidencia.ts";
import { extrairPeriodos, verificarAtualidade } from "./rreo-rgf.ts";
import { procurarEmOutraSecao, type ListagemColetada } from "./secao-errada.ts";

const SOUTO = join(import.meta.dirname, "../../test/fixtures/pilotos/souto-soares");
const BASE = "https://www.soutosoares.ba.gov.br/transparencia/gestaofiscal.php?id=";

function listagem(categoria: ListagemColetada["categoria"], arquivo: string): ListagemColetada {
  return {
    categoria,
    url: `${BASE}${categoria}`,
    html: readFileSync(join(SOUTO, arquivo), "utf8"),
  };
}

const LISTAGENS: ListagemColetada[] = [
  listagem("ldo", "gestaofiscal-ldo.html"),
  listagem("ppa", "gestaofiscal-ppa.html"),
  listagem("rreo", "gestaofiscal-rreo.html"),
  listagem("rgf", "gestaofiscal-rgf.html"),
];

// Regra aprovada pelo fundador (29/11/2026): antes de um "não atende" por
// período ou exercício ausente, procurar o item nas outras listagens da mesma
// prefeitura. Achado real: o "RGF - 2º QUADRIMESTRE - 2026" de Souto Soares
// está na seção de LDO. Seção própria: Cartilha PNTP 2026, p. 44.
describe("item publicado na seção errada (fixtures reais de Souto Soares)", () => {
  const rgf = verificarAtualidade(
    extrairPeriodos(LISTAGENS[3]!.html),
    "quadrimestre",
    "rgf",
    { url: `${BASE}rgf`, coletadoEm: "2026-11-30T01:04:00.744Z", conteudoEstavel: true },
    new Date(2026, 10, 29),
  );

  it("a atualidade do RGF marca o que está ausente", () => {
    expect(rgf.resultado).toBe("nao_atende");
    expect(rgf.ausente).toEqual({ categoria: "rgf", tipo: "quadrimestre", periodo: 2, ano: 2026 });
  });

  it("achado na seção de LDO: parcial, com a data e a seção onde está", () => {
    const [resultado] = procurarEmOutraSecao([rgf], LISTAGENS);

    expect(resultado).toMatchObject({
      item: "rgf:atualidade",
      resultado: "parcial",
      url: `${BASE}ldo`,
    });
    expect(resultado!.trecho).toBe(
      '"RGF - 2º QUADRIMESTRE - 2026" foi publicado em 22/09/2026, mas cadastrado na seção de LDO; ' +
        "a Cartilha pede a seção própria (p. 44).",
    );
  });

  it("a LDO 2026, ausente da seção de LDO, não está em outra seção: continua não atende", () => {
    const ldo: Evidencia = {
      item: "ldo:exercicio_vigente",
      resultado: "nao_atende",
      url: `${BASE}ldo`,
      coletadoEm: "2026-11-30T01:03:51.357Z",
      trecho: "exercício 2026 não localizado na listagem consultada",
      ausente: { categoria: "ldo", ano: 2026 },
    };

    expect(procurarEmOutraSecao([ldo], LISTAGENS)).toEqual([ldo]);
  });

  it("a própria seção não conta como outra seção", () => {
    const soRgf = procurarEmOutraSecao([rgf], [LISTAGENS[3]!]);
    expect(soRgf[0]!.resultado).toBe("nao_atende");
  });
});
