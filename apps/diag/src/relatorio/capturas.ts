import type { Evidencia } from "../portal/evidencia.ts";
import { nomeDoItem } from "./rotulos.ts";

/** Grava a captura de tela da página `url` em `destino` (caminho absoluto do PNG). */
export type Capturar = (url: string, destino: string) => Promise<{ ok: boolean; motivo?: string }>;

/** PDFs (inclusive os da SAI, servidos por Handler.ashx) não renderizam no Chromium headless. */
function ehPdf(url: string): boolean {
  return /\.pdf(?:$|[?#&])|handler\.ashx/i.test(url);
}

/**
 * A página que prova o achado. Atalho quebrado: o destino (a página de erro),
 * não a página de origem, onde o link pode nem aparecer na tela (achado real:
 * "Patrimônio Municipal" em Souto Soares). Entre os atalhos, o primeiro com
 * erro confirmado: o destino sem resposta não prova nada (erro real: Pintadas,
 * 30/11/2026, a captura do menu tentou o link sem resposta e ficou vazia).
 */
function alvoDaCaptura(evidencia: Evidencia): string {
  const atalhos = evidencia.atalhos ?? [];
  return (atalhos.find((a) => !a.incerto) ?? atalhos[0])?.destino ?? evidencia.url;
}

function slug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^[\d.]+\s*—\s*/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Captura de tela de cada achado "não atende" e "parcial" (passo 6.4), para o
 * controlador ver a prova sem abrir o portal. Uma captura por página: dois
 * achados na mesma URL citam o mesmo arquivo. Os PNG ficam em
 * `<outDir>/capturas/NN-<item>.png`; a evidência ganha `captura` (caminho
 * relativo, citado no relatório) ou `semCaptura` (o motivo). Só apresentação:
 * o resultado da evidência não muda.
 */
export async function capturarAchados(
  evidencias: Evidencia[],
  outDir: string,
  capturar: Capturar,
): Promise<Evidencia[]> {
  const porUrl = new Map<string, { captura?: string; semCaptura?: string }>();
  let numero = 0;

  for (const evidencia of evidencias) {
    if (evidencia.resultado !== "nao_atende" && evidencia.resultado !== "parcial") continue;
    if (porUrl.has(alvoDaCaptura(evidencia))) continue;

    if (ehPdf(alvoDaCaptura(evidencia))) {
      porUrl.set(alvoDaCaptura(evidencia), {
        semCaptura: "arquivo PDF: o documento está no link da evidência",
      });
      continue;
    }

    numero++;
    const arquivo = `capturas/${String(numero).padStart(2, "0")}-${slug(nomeDoItem(evidencia.item))}.png`;
    const resultado = await capturar(alvoDaCaptura(evidencia), `${outDir}/${arquivo}`);
    porUrl.set(
      alvoDaCaptura(evidencia),
      resultado.ok ? { captura: arquivo } : { semCaptura: resultado.motivo ?? "falha na captura" },
    );
  }

  return evidencias.map((evidencia) => {
    if (evidencia.resultado !== "nao_atende" && evidencia.resultado !== "parcial") {
      return evidencia;
    }
    return { ...evidencia, ...porUrl.get(alvoDaCaptura(evidencia)) };
  });
}
