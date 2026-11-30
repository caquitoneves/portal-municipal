import type { Evidencia } from "./evidencia.ts";
import type { CandidatoPaginaChave } from "./paginas-chave.ts";
import type { CandidatoVisitado } from "./visitar-candidatos.ts";

/**
 * Item provisório de um link quebrado que não é o atalho de nenhum critério.
 * `juntarAoMenu` leva esses links para a evidência `menu_transparencia`
 * ("link quebrado no menu") e remove o item.
 */
export const ITEM_LINK_QUEBRADO_MENU = "link_quebrado_menu";

const ANO = /\b(19|20)\d{2}\b/;
/** Página temática que cita o assunto, não a seção: escuta, audiência, consulta, notícia. */
const TEMATICA = /escuta|audiencia|consulta\s+publica|noticia/i;

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Caminho e consulta do destino, legíveis: "/wp/lei-de-acesso-a-informacao/" → "wp lei de acesso a informacao". */
function destinoLegivel(url: string): string {
  let caminho: string;
  try {
    const u = new URL(url);
    caminho = decodeURIComponent(u.pathname + u.search);
  } catch {
    caminho = url;
  }
  return semAcento(caminho)
    .replace(/[-_/.?=&+]+/g, " ")
    .trim();
}

function bate(padroes: readonly RegExp[], texto: string): boolean {
  return padroes.some((padrao) => padrao.test(texto) || padrao.test(semAcento(texto)));
}

/**
 * Um link só é o atalho de um critério quando o rótulo e o destino
 * correspondem à seção: o rótulo nomeia o critério (como "LDO" ou "Lei de
 * Acesso à Informação") e o endereço também. Página antiga (com ano) ou
 * temática (escuta, audiência, consulta pública, notícia) que só cita o
 * assunto não é o atalho. Erro real do segundo
 * lote (30/11/2026): em Baianópolis, o link "Escuta Pública" para
 * /escuta-publica-on-line-ldo-2023-loa-2023 acusou a LDO e a LOA.
 */
export function ehAtalhoDoCriterio(
  candidato: Pick<CandidatoPaginaChave, "texto" | "url">,
  padroes: readonly RegExp[],
): boolean {
  const rotulo = candidato.texto.replace(/\s+/g, " ").trim();
  const destino = destinoLegivel(candidato.url);
  const antigaOuTematica = (texto: string) => ANO.test(texto) || TEMATICA.test(semAcento(texto));
  if (!rotulo || antigaOuTematica(rotulo) || antigaOuTematica(destino)) return false;
  return bate(padroes, rotulo) && bate(padroes, destino);
}

/**
 * Separa os links quebrados confirmados em dois grupos:
 *
 * - `doCriterio`: o atalho do critério (rótulo e destino da seção) quando a
 *   mesma página não tem outro caminho para ele que funcione ou que não deu
 *   para conferir;
 * - `doMenu`: o resto, que vira "link quebrado no menu" sem acusar o critério.
 *
 * `origensComOutroCaminho` são as páginas de onde partiu outro link do mesmo
 * critério que abriu ou que ficou sem resposta (sem prova de que também está
 * quebrado). Erro real do segundo lote (30/11/2026): em Pintadas, "Lei de
 * Acesso à Informação" dá 404, mas o link "E-sic" da mesma home abre o
 * e-SIC; o relatório acusou "e-SIC: parcial". Na rodada seguinte, o portal
 * do e-SIC não respondeu à checagem, e a acusação voltou.
 */
export function separarQuebrados(
  quebrados: CandidatoVisitado[],
  padroes: readonly RegExp[],
  origensComOutroCaminho: ReadonlySet<string>,
): { doCriterio: CandidatoVisitado[]; doMenu: CandidatoVisitado[] } {
  const doCriterio: CandidatoVisitado[] = [];
  const doMenu: CandidatoVisitado[] = [];
  for (const quebrado of quebrados) {
    const atalho = ehAtalhoDoCriterio(quebrado.candidato, padroes);
    const temOutroCaminho = origensComOutroCaminho.has(quebrado.candidato.paginaOrigem);
    (atalho && !temOutroCaminho ? doCriterio : doMenu).push(quebrado);
  }
  return { doCriterio, doMenu };
}

/** Evidência provisória de um link quebrado que vai para o menu. */
export function linkQuebradoNoMenu(quebrado: CandidatoVisitado): Evidencia {
  const { candidato, pagina } = quebrado;
  return {
    item: ITEM_LINK_QUEBRADO_MENU,
    resultado: "parcial",
    url: candidato.url,
    coletadoEm: pagina.coletadoEm,
    trecho: `"${candidato.texto}" (origem ${candidato.paginaOrigem}, destino ${candidato.url}: ${quebrado.motivo ?? "retornou HTTP 404"})`,
    atalhos: [
      {
        categoria: "menu_transparencia",
        rotulo: candidato.texto,
        origem: candidato.paginaOrigem,
        destino: candidato.url,
        destinoFinal: pagina.url !== candidato.url ? pagina.url : undefined,
      },
    ],
  };
}

/**
 * Junta os links quebrados que não são atalho de critério à evidência do
 * menu (cada destino uma vez) e tira os itens provisórios da lista.
 */
export function juntarAoMenu(evidencias: Evidencia[]): Evidencia[] {
  const extras = evidencias.filter((e) => e.item === ITEM_LINK_QUEBRADO_MENU);
  const demais = evidencias.filter((e) => e.item !== ITEM_LINK_QUEBRADO_MENU);
  if (extras.length === 0) return demais;

  const indiceMenu = demais.findIndex((e) => e.item === "menu_transparencia");
  const menu = demais[indiceMenu];
  const destinosVistos = new Set((menu?.atalhos ?? []).map((a) => a.destino));
  const novos = extras.filter((e) => {
    const destino = e.atalhos![0]!.destino;
    if (destinosVistos.has(destino)) return false;
    destinosVistos.add(destino);
    return true;
  });
  if (novos.length === 0) return demais;

  const trechoNovos =
    `${novos.length} link(s) quebrado(s) (HTTP 404) que não são o atalho de um critério: ` +
    novos.map((e) => e.trecho).join(", ");
  const juntado: Evidencia = menu
    ? {
        ...menu,
        resultado: "parcial",
        trecho: `${menu.trecho.replace(/\.$/, "")}; ${trechoNovos}`,
        atalhos: [...(menu.atalhos ?? []), ...novos.flatMap((e) => e.atalhos ?? [])],
      }
    : {
        item: "menu_transparencia",
        resultado: "parcial",
        url: novos[0]!.atalhos![0]!.origem,
        coletadoEm: novos[0]!.coletadoEm,
        trecho: trechoNovos,
        atalhos: novos.flatMap((e) => e.atalhos ?? []),
      };

  return indiceMenu >= 0
    ? demais.map((e, i) => (i === indiceMenu ? juntado : e))
    : [juntado, ...demais];
}
