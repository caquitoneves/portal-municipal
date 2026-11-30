import type { Coletor, PaginaColetada } from "../rede/coletar.ts";
import type { CandidatoPaginaChave } from "./paginas-chave.ts";
import { pareceErroSuave } from "./exercicio-vigente.ts";

export interface MotivoQuebra {
  quebrado: boolean;
  /**
   * So true para um erro de navegacao CONFIRMADO (HTTP 404, real ou suave).
   * Timeout, sem resposta, 403, 500, 502 etc. ficam com `confirmado: false`
   * -- sao incertos, nao uma prova de que o atalho esta quebrado (achado
   * real: o Radar da Atricon devolveu 403 na nossa coleta, mas uma
   * conferencia externa mostrou que o link redireciona normalmente; um 502
   * pode ser uma instabilidade passageira do servidor, nao do atalho).
   */
  confirmado: boolean;
  motivo?: string;
}

/**
 * Classifica um status HTTP (sem olhar o HTML -- usado tambem pela checagem
 * leve de `verificarStatusLinks`, que nao tem o conteudo da pagina). So
 * HTTP 404 e um erro de navegacao confirmado; qualquer outro codigo de erro
 * ou a falta de resposta e registrado com o codigo observado, mas fica
 * "nao confirmado" -- a disponibilidade da categoria continua em aberto.
 */
export function classificarStatusHttp(statusHttp: number | null): MotivoQuebra {
  if (statusHttp === null) {
    return { quebrado: true, confirmado: false, motivo: "sem resposta na coleta" };
  }
  if (statusHttp === 404) {
    return { quebrado: true, confirmado: true, motivo: "retornou HTTP 404" };
  }
  if (statusHttp >= 400) {
    return { quebrado: true, confirmado: false, motivo: `retornou HTTP ${statusHttp}` };
  }
  return { quebrado: false, confirmado: false };
}

/**
 * Um candidato "quebrado" cobre erro de navegacao confirmado (HTTP 404,
 * real ou suave) e tambem resultados incertos (timeout, 403, 500, 502...),
 * mas so o primeiro conta como prova de atalho quebrado -- ver
 * `classificarStatusHttp`.
 */
export function candidatoEstaQuebrado(pagina: PaginaColetada): MotivoQuebra {
  // Página que terminou fora de http(s) (about:blank, chrome-error://) não
  // carregou: nunca vale como listagem (erro real: LOA de Lagoa Real, 30/11/2026).
  if (!/^https?:\/\//i.test(pagina.url)) {
    return {
      quebrado: true,
      confirmado: false,
      motivo: `a página não carregou (endereço final: ${pagina.url})`,
    };
  }
  const classificacao = classificarStatusHttp(pagina.statusHttp);
  if (classificacao.quebrado) {
    return classificacao;
  }
  if (pareceErroSuave(pagina.url, pagina.html)) {
    return {
      quebrado: true,
      confirmado: true,
      motivo: `leva a uma página de erro 404 (rota ${pagina.url})`,
    };
  }
  return { quebrado: false, confirmado: false };
}

export interface CandidatoVisitado {
  candidato: CandidatoPaginaChave;
  pagina: PaginaColetada;
  confirmado: boolean;
  motivo?: string;
}

function paginaMinimaQuebrada(candidato: CandidatoPaginaChave, coletadoEm: string): PaginaColetada {
  return {
    url: candidato.url,
    urlSolicitada: candidato.url,
    statusHttp: null,
    tempoRespostaMs: 0,
    html: "",
    conteudoEstavel: true,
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
    const statusHttp = status?.tipo === "respondeu" ? status.statusHttp : null;
    const classificacao = classificarStatusHttp(statusHttp);

    if (classificacao.quebrado) {
      quebrados.push({
        candidato,
        pagina: {
          ...paginaMinimaQuebrada(candidato, status?.coletadoEm ?? new Date().toISOString()),
          statusHttp,
        },
        confirmado: classificacao.confirmado,
        motivo: classificacao.motivo,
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
 * primeiro que responde sem erro confirmado nem 404 suave E (quando
 * `confirmaConteudo` e passado) cujo conteudo de fato confirma a categoria
 * -- uma pagina generica (que abriu bem, mas nao fala da categoria) nao
 * conta como valida, e o proximo candidato e tentado. Candidatos quebrados
 * antes dele ficam registrados -- um erro num link continua sendo achado
 * de navegacao mesmo quando outro candidato leva a pagina certa.
 */
export async function visitarCandidatos(
  coletor: Coletor,
  candidatos: CandidatoPaginaChave[],
  opcoes: { semCache: boolean },
  confirmaConteudo?: (pagina: PaginaColetada) => boolean,
): Promise<ResultadoVisitaCandidatos> {
  const { viaveis, quebrados } = await filtrarCandidatosViaveis(coletor, candidatos, opcoes);

  for (const candidato of viaveis) {
    const pagina = await coletor.visitarPagina(candidato.url, opcoes);
    const { quebrado, confirmado, motivo } = candidatoEstaQuebrado(pagina);

    if (quebrado) {
      quebrados.push({ candidato, pagina, confirmado, motivo });
      continue;
    }

    if (confirmaConteudo && !confirmaConteudo(pagina)) {
      continue;
    }

    return { valido: { candidato, pagina, confirmado: true }, quebrados };
  }

  return { valido: null, quebrados };
}
