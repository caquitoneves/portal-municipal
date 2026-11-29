import type { Coletor, PaginaColetada } from "../rede/coletar.ts";
import type { CandidatoPaginaChave } from "./paginas-chave.ts";
import { pareceErroSuave } from "./exercicio-vigente.ts";

export interface MotivoQuebra {
  quebrado: boolean;
  motivo?: string;
}

/**
 * Um candidato "quebrado" cobre tanto erro de navegacao confirmado (HTTP
 * 4xx/5xx, sem resposta) quanto 404 suave (HTTP 200 que uma SPA renderiza
 * como pagina de erro). Os dois contam como falha de navegacao -- nao como
 * "pagina da categoria confirmada ausente".
 */
export function candidatoEstaQuebrado(pagina: PaginaColetada): MotivoQuebra {
  if (pagina.statusHttp === null) {
    return { quebrado: true, motivo: "a pagina nao respondeu" };
  }
  if (pagina.statusHttp >= 400) {
    return { quebrado: true, motivo: `retornou HTTP ${pagina.statusHttp}` };
  }
  if (pareceErroSuave(pagina.url, pagina.html)) {
    return { quebrado: true, motivo: `leva a um erro 404 (rota ${pagina.url})` };
  }
  return { quebrado: false };
}

export interface CandidatoVisitado {
  candidato: CandidatoPaginaChave;
  pagina: PaginaColetada;
  motivo?: string;
}

function paginaMinimaQuebrada(candidato: CandidatoPaginaChave, coletadoEm: string): PaginaColetada {
  return {
    url: candidato.url,
    urlSolicitada: candidato.url,
    statusHttp: null,
    tempoRespostaMs: 0,
    html: "",
    dominiosRequisicoes: [],
    coletadoEm,
  };
}

/**
 * Fase barata: so o status HTTP (sem abrir menu nem esperar tabela
 * estabilizar) de todos os candidatos, para descartar de cara os
 * obviamente mortos antes de pagar o custo da navegacao completa em cada
 * um. Achado real: Jitauna tem um link de fornecedor externo que demora
 * ou nao responde, repetido como candidato em mais de uma categoria --
 * sem esse filtro, cada categoria pagaria o timeout cheio da navegacao
 * completa nesse mesmo link quebrado.
 */
export async function filtrarCandidatosViaveis(
  coletor: Coletor,
  candidatos: CandidatoPaginaChave[],
  opcoes: { semCache: boolean },
): Promise<{ viaveis: CandidatoPaginaChave[]; quebrados: CandidatoVisitado[] }> {
  if (candidatos.length === 0) {
    return { viaveis: [], quebrados: [] };
  }

  const statusPorUrl = new Map(
    (
      await coletor.verificarStatusLinks(
        candidatos.map((c) => c.url),
        opcoes,
      )
    ).map((s) => [s.url, s] as const),
  );

  const viaveis: CandidatoPaginaChave[] = [];
  const quebrados: CandidatoVisitado[] = [];

  for (const candidato of candidatos) {
    const status = statusPorUrl.get(candidato.url);

    if (status?.tipo === "falha_coleta") {
      quebrados.push({
        candidato,
        pagina: paginaMinimaQuebrada(candidato, status.coletadoEm),
        motivo: "a pagina nao respondeu",
      });
      continue;
    }

    if (status?.tipo === "respondeu" && status.statusHttp >= 400) {
      quebrados.push({
        candidato,
        pagina: {
          ...paginaMinimaQuebrada(candidato, status.coletadoEm),
          statusHttp: status.statusHttp,
        },
        motivo: `retornou HTTP ${status.statusHttp}`,
      });
      continue;
    }

    viaveis.push(candidato);
  }

  return { viaveis, quebrados };
}

export interface ResultadoVisitaCandidatos {
  valido: CandidatoVisitado | null;
  quebrados: CandidatoVisitado[];
}

/**
 * Visita os candidatos de uma categoria em ordem de prioridade e para no
 * primeiro que responde sem erro (nem 404 suave). Candidatos quebrados
 * antes dele ficam registrados -- um 404 num link continua sendo achado
 * de navegacao mesmo quando outro candidato leva a pagina certa. Reaproveita
 * o cache por URL do coletor (mesma URL visitada em mais de uma categoria
 * na mesma execucao nao gera uma segunda requisicao de rede).
 */
export async function visitarCandidatos(
  coletor: Coletor,
  candidatos: CandidatoPaginaChave[],
  opcoes: { semCache: boolean },
): Promise<ResultadoVisitaCandidatos> {
  const { viaveis, quebrados } = await filtrarCandidatosViaveis(coletor, candidatos, opcoes);

  for (const candidato of viaveis) {
    const pagina = await coletor.visitarPagina(candidato.url, opcoes);
    const { quebrado, motivo } = candidatoEstaQuebrado(pagina);

    if (quebrado) {
      quebrados.push({ candidato, pagina, motivo });
      continue;
    }

    return { valido: { candidato, pagina }, quebrados };
  }

  return { valido: null, quebrados };
}
