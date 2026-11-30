import type { Evidencia } from "./evidencia.ts";
import { contemExercicioVigente } from "./exercicio-vigente.ts";
import { padroesDaCategoria } from "./paginas-chave.ts";
import { extrairPeriodos } from "./rreo-rgf.ts";

export interface ListagemColetada {
  categoria: "ldo" | "loa" | "ppa" | "rreo" | "rgf";
  url: string;
  html: string;
}

const REGEX_LINHA = /<tr[^>]*>[\s\S]*?<\/tr>/gi;
const REGEX_DATA = /(\d{1,2})\/(\d{1,2})\/(20\d{2})/;

function textoDaLinha(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function dataBr(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

/** Linha que é o item procurado: o mesmo período e ano, e o nome do relatório (RREO/RGF). */
function acharPeriodo(
  ausente: NonNullable<Evidencia["ausente"]>,
  html: string,
): { rotulo: string; publicadoEm: string | null } | null {
  const padroes = padroesDaCategoria(ausente.categoria);
  const achado = extrairPeriodos(html).find(
    (p) =>
      p.tipo === ausente.tipo &&
      p.periodo === ausente.periodo &&
      p.ano === ausente.ano &&
      padroes.some((padrao) => padrao.test(p.trecho)),
  );
  return achado ? { rotulo: achado.trecho, publicadoEm: achado.publicadoEm } : null;
}

/** Linha de LDO/LOA/PPA do exercício procurado, com a primeira data da linha. */
function acharExercicio(
  ausente: NonNullable<Evidencia["ausente"]>,
  html: string,
): { rotulo: string; publicadoEm: string | null } | null {
  if (ausente.categoria === "rreo" || ausente.categoria === "rgf") return null;
  const padroes = padroesDaCategoria(ausente.categoria);
  for (const linha of html.match(REGEX_LINHA) ?? []) {
    if (!contemExercicioVigente(ausente.categoria, linha, padroes, ausente.ano)) continue;
    const celulas = [...linha.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
      textoDaLinha(m[1]!),
    );
    const rotulo = celulas.find((c) => padroes.some((p) => p.test(c))) ?? textoDaLinha(linha);
    const data = REGEX_DATA.exec(celulas.filter((c) => c !== rotulo).join(" "));
    return {
      rotulo,
      publicadoEm: data
        ? `${data[3]}-${data[2]!.padStart(2, "0")}-${data[1]!.padStart(2, "0")}`
        : null,
    };
  }
  return null;
}

/**
 * Regra aprovada pelo fundador (29/11/2026): antes de um "não atende" por
 * período ou exercício ausente, procura o item nas OUTRAS listagens já
 * coletadas da mesma prefeitura (LDO, LOA, PPA, RREO, RGF). Achou: "parcial",
 * apontando a listagem onde está. A Cartilha pede a seção própria (Cartilha
 * PNTP 2026, p. 44). Achado real: o "RGF - 2º QUADRIMESTRE - 2026" de Souto
 * Soares está na seção de LDO.
 */
export function procurarEmOutraSecao(
  evidencias: Evidencia[],
  listagens: ListagemColetada[],
): Evidencia[] {
  return evidencias.map((evidencia) => {
    const ausente = evidencia.ausente;
    if (evidencia.resultado !== "nao_atende" || !ausente) return evidencia;

    for (const listagem of listagens) {
      if (listagem.categoria === ausente.categoria) continue;
      const achado =
        ausente.periodo !== undefined
          ? acharPeriodo(ausente, listagem.html)
          : acharExercicio(ausente, listagem.html);
      if (!achado) continue;

      const quando = achado.publicadoEm
        ? `foi publicado em ${dataBr(achado.publicadoEm)}`
        : "foi publicado (data não lida)";
      return {
        ...evidencia,
        resultado: "parcial",
        url: listagem.url,
        trecho: `"${achado.rotulo}" ${quando}, mas cadastrado na seção de ${listagem.categoria.toUpperCase()}; a Cartilha pede a seção própria (p. 44).`,
      };
    }
    return evidencia;
  });
}
