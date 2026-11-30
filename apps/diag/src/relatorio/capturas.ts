import type { Evidencia } from "../portal/evidencia.ts";
import { nomeDoItem } from "./rotulos.ts";

/** Grava a captura de tela da página `url` em `destino` (caminho absoluto do PNG). */
export type Capturar = (url: string, destino: string) => Promise<{ ok: boolean; motivo?: string }>;

/** PDFs (inclusive os da SAI, servidos por Handler.ashx) não renderizam no Chromium headless. */
function ehPdf(url: string): boolean {
  return /\.pdf(?:$|[?#&])|handler\.ashx/i.test(url);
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
    if (porUrl.has(evidencia.url)) continue;

    if (ehPdf(evidencia.url)) {
      porUrl.set(evidencia.url, {
        semCaptura: "arquivo PDF: o documento está no link da evidência",
      });
      continue;
    }

    numero++;
    const arquivo = `capturas/${String(numero).padStart(2, "0")}-${slug(nomeDoItem(evidencia.item))}.png`;
    const resultado = await capturar(evidencia.url, `${outDir}/${arquivo}`);
    porUrl.set(
      evidencia.url,
      resultado.ok ? { captura: arquivo } : { semCaptura: resultado.motivo ?? "falha na captura" },
    );
  }

  return evidencias.map((evidencia) => {
    if (evidencia.resultado !== "nao_atende" && evidencia.resultado !== "parcial") {
      return evidencia;
    }
    return { ...evidencia, ...porUrl.get(evidencia.url) };
  });
}
