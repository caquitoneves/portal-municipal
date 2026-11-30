import { describe, expect, it } from "vitest";
import type { Evidencia } from "../portal/evidencia.ts";
import { capturarAchados, type Capturar } from "./capturas.ts";

function evidencia(sobrescrever: Partial<Evidencia>): Evidencia {
  return {
    item: "site",
    resultado: "atende",
    url: "https://www.soutosoares.ba.gov.br/",
    coletadoEm: "2026-11-30T01:03:18.818Z",
    trecho: "",
    ...sobrescrever,
  };
}

const LDO = "https://www.soutosoares.ba.gov.br/transparencia/gestaofiscal.php?id=ldo";
const RGF = "https://www.soutosoares.ba.gov.br/transparencia/gestaofiscal.php?id=rgf";

describe("capturarAchados", () => {
  it("captura só os achados não atende e parcial, uma vez por página, numerados", async () => {
    const pedidas: Array<[string, string]> = [];
    const capturar: Capturar = async (url, destino) => {
      pedidas.push([url, destino]);
      return { ok: true };
    };

    const resultado = await capturarAchados(
      [
        evidencia({ item: "site", resultado: "atende" }),
        evidencia({ item: "ldo:exercicio_vigente", resultado: "nao_atende", url: LDO }),
        evidencia({ item: "rgf:atualidade", resultado: "nao_atende", url: RGF }),
        evidencia({ item: "rgf:serie_historica", resultado: "parcial", url: RGF }),
        evidencia({ item: "pagina:lgpd", resultado: "nao_verificado" }),
      ],
      "C:/saida",
      capturar,
    );

    expect(pedidas).toEqual([
      [LDO, "C:/saida/capturas/01-ldo-do-exercicio-vigente.png"],
      [RGF, "C:/saida/capturas/02-rgf-atualidade.png"],
    ]);
    expect(resultado.find((e) => e.item === "ldo:exercicio_vigente")?.captura).toBe(
      "capturas/01-ldo-do-exercicio-vigente.png",
    );
    // A mesma página serve de prova para os dois achados do RGF.
    expect(resultado.find((e) => e.item === "rgf:serie_historica")?.captura).toBe(
      "capturas/02-rgf-atualidade.png",
    );
    expect(resultado.find((e) => e.item === "site")?.captura).toBeUndefined();
    expect(resultado.find((e) => e.item === "pagina:lgpd")?.captura).toBeUndefined();
  });

  // Pedido do fundador (29/11/2026): em Souto Soares a captura do atalho
  // quebrado mostrava a página inicial, onde o link "Patrimônio Municipal"
  // nem aparece. A prova é a página de destino (o 404).
  it("atalho quebrado: captura a página de destino, não a de origem", async () => {
    const pedidas: string[] = [];
    const destino = "http://transparencia.sudoesteinformatica.com.br/portalPmSoutoSoares/";

    await capturarAchados(
      [
        evidencia({
          item: "menu_transparencia",
          resultado: "parcial",
          url: "https://www.soutosoares.ba.gov.br/",
          atalhos: [
            {
              categoria: "menu",
              rotulo: "Patrimônio Municipal",
              origem: "https://www.soutosoares.ba.gov.br/",
              destino,
            },
          ],
        }),
      ],
      "C:/saida",
      async (url) => {
        pedidas.push(url);
        return { ok: true };
      },
    );

    expect(pedidas).toEqual([destino]);
  });

  it("não tenta capturar PDF e diz por quê", async () => {
    let chamadas = 0;
    const resultado = await capturarAchados(
      [
        evidencia({
          item: "rreo:anexos",
          resultado: "parcial",
          url: "https://sai2.io.org.br/Handler.ashx?f=f&query=866503b7-7fde-4570-88f5-74a12ac607b4.pdf",
        }),
      ],
      "C:/saida",
      async () => {
        chamadas++;
        return { ok: true };
      },
    );

    expect(chamadas).toBe(0);
    expect(resultado[0]?.captura).toBeUndefined();
    expect(resultado[0]?.semCaptura).toBe("arquivo PDF: o documento está no link da evidência");
  });

  it("falha na captura não derruba o relatório: registra o motivo", async () => {
    const resultado = await capturarAchados(
      [evidencia({ item: "ldo:exercicio_vigente", resultado: "nao_atende", url: LDO })],
      "C:/saida",
      async () => ({ ok: false, motivo: "a página não respondeu" }),
    );

    expect(resultado[0]?.captura).toBeUndefined();
    expect(resultado[0]?.semCaptura).toBe("a página não respondeu");
  });
});
