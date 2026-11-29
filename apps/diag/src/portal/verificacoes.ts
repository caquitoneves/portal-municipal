import type { Evidencia, ResultadoVerificacao } from "./evidencia.ts";
import { CATEGORIAS_PAGINA_CHAVE, type ChavePaginaChave } from "./paginas-chave.ts";
import type { SinalPlataforma } from "./plataformas.ts";
import type { ResultadoVisitaCandidatos } from "./visitar-candidatos.ts";

export interface DadosColetaSite {
  url: string;
  statusHttp: number | null;
  tempoRespostaMs: number;
  coletadoEm: string;
}

export function verificarSite(dados: DadosColetaSite): Evidencia {
  const https = dados.url.startsWith("https://");

  if (dados.statusHttp === null) {
    return {
      item: "site",
      resultado: "nao_atende",
      url: dados.url,
      coletadoEm: dados.coletadoEm,
      trecho: "o portal nao respondeu",
    };
  }

  if (dados.statusHttp >= 400) {
    return {
      item: "site",
      resultado: "nao_atende",
      url: dados.url,
      coletadoEm: dados.coletadoEm,
      trecho: `HTTP ${dados.statusHttp}`,
    };
  }

  if (!https) {
    return {
      item: "site",
      resultado: "parcial",
      url: dados.url,
      coletadoEm: dados.coletadoEm,
      trecho: `HTTP ${dados.statusHttp} em ${dados.tempoRespostaMs}ms, sem HTTPS`,
    };
  }

  return {
    item: "site",
    resultado: "atende",
    url: dados.url,
    coletadoEm: dados.coletadoEm,
    trecho: `HTTP ${dados.statusHttp} em ${dados.tempoRespostaMs}ms`,
  };
}

/**
 * Monta a evidencia de plataforma a partir dos sinais ja identificados
 * (`identificarSinaisPlataforma`). Mais de um fornecedor pode aparecer --
 * cada um com o sinal exato e a pagina onde foi visto (achado real:
 * Aiquara tem SAI na homepage e Fator Sistemas na consulta de receitas).
 */
export function verificarPlataforma(
  sinais: SinalPlataforma[],
  url: string,
  coletadoEm: string,
): Evidencia {
  if (sinais.length === 0) {
    return {
      item: "plataforma",
      resultado: "nao_verificado",
      url,
      coletadoEm,
      trecho: "nenhum sinal conhecido encontrado em rules/plataformas.yaml",
    };
  }

  const nomesUnicos = [...new Set(sinais.map((s) => s.nome))];
  const detalhe = sinais
    .map((s) => `${s.nome} (sinal "${s.sinal}" via ${s.origem} em ${s.pagina})`)
    .join("; ");

  return {
    item: "plataforma",
    resultado: "atende",
    url,
    coletadoEm,
    trecho: nomesUnicos.length > 1 ? `mais de um fornecedor observado: ${detalhe}` : detalhe,
  };
}

/**
 * Resultado de checar uma URL: ou ela respondeu (com o status HTTP real),
 * ou a coleta falhou (timeout, DNS, conexao recusada...). As duas coisas
 * sao mantidas separadas porque uma falha de coleta pode ser nossa (rede,
 * timeout curto), nao necessariamente um problema do portal.
 */
export type StatusLink =
  | { url: string; tipo: "respondeu"; statusHttp: number; coletadoEm: string }
  | { url: string; tipo: "falha_coleta"; coletadoEm: string };

export function verificarLinksMenu(
  statusLinks: StatusLink[],
  urlPagina: string,
  coletadoEmPadrao: string,
): Evidencia {
  if (statusLinks.length === 0) {
    return {
      item: "menu_transparencia",
      resultado: "nao_verificado",
      url: urlPagina,
      coletadoEm: coletadoEmPadrao,
      trecho: "nenhum link de transparencia encontrado no menu",
    };
  }

  const maisRecente = statusLinks.reduce(
    (max, l) => (l.coletadoEm > max ? l.coletadoEm : max),
    statusLinks[0]!.coletadoEm,
  );

  const confirmadosComErro = statusLinks.filter(
    (l): l is StatusLink & { tipo: "respondeu" } => l.tipo === "respondeu" && l.statusHttp >= 400,
  );
  const falhaColeta = statusLinks.filter((l) => l.tipo === "falha_coleta");

  if (confirmadosComErro.length === 0 && falhaColeta.length === 0) {
    return {
      item: "menu_transparencia",
      resultado: "atende",
      url: urlPagina,
      coletadoEm: maisRecente,
      trecho: `${statusLinks.length} link(s) verificados, nenhum com erro`,
    };
  }

  const partes: string[] = [];
  if (confirmadosComErro.length > 0) {
    partes.push(
      `${confirmadosComErro.length} confirmado(s) com erro HTTP: ` +
        confirmadosComErro.map((l) => `${l.url} (HTTP ${l.statusHttp})`).join(", "),
    );
  }
  if (falhaColeta.length > 0) {
    partes.push(
      `${falhaColeta.length} sem resposta na coleta (pode ser falha nossa, nao do portal): ` +
        falhaColeta.map((l) => l.url).join(", "),
    );
  }

  const resultado: ResultadoVerificacao =
    confirmadosComErro.length === 0
      ? "nao_verificado"
      : confirmadosComErro.length === statusLinks.length
        ? "nao_atende"
        : "parcial";

  return {
    item: "menu_transparencia",
    resultado,
    url: urlPagina,
    coletadoEm: maisRecente,
    trecho: partes.join("; "),
  };
}

/**
 * Para cada categoria de pagina-chave, usa o resultado de visitar TODOS os
 * candidatos plausiveis (`visitarCandidatos`), nao so o primeiro achado no
 * HTML. "Atende" exige uma pagina de fato confirmada (sem erro nem 404
 * suave), nao so a existencia de um link no menu (CLAUDE.md regra 4). Um
 * candidato quebrado gera um achado de navegacao separado, mesmo quando
 * outro candidato da mesma categoria leva a pagina certa -- a ordem dos
 * links no HTML nao decide mais o resultado.
 */
export function verificarPaginasChave(
  resultadosPorCategoria: Map<ChavePaginaChave, ResultadoVisitaCandidatos>,
  urlPagina: string,
  coletadoEmPadrao: string,
): Evidencia[] {
  const evidencias: Evidencia[] = [];

  for (const { chave } of CATEGORIAS_PAGINA_CHAVE) {
    const resultado = resultadosPorCategoria.get(chave);

    if (!resultado || (resultado.valido === null && resultado.quebrados.length === 0)) {
      evidencias.push({
        item: `pagina:${chave}`,
        resultado: "nao_verificado",
        url: urlPagina,
        coletadoEm: coletadoEmPadrao,
        trecho: "nenhum link encontrado para esta categoria na pagina inicial",
      });
      continue;
    }

    for (const quebrado of resultado.quebrados) {
      evidencias.push({
        item: `pagina:${chave}`,
        resultado: "nao_atende",
        url: quebrado.candidato.url,
        coletadoEm: quebrado.pagina.coletadoEm,
        trecho: `link encontrado (via ${quebrado.candidato.paginaOrigem}), mas ${quebrado.motivo ?? "falhou"}`,
      });
    }

    if (resultado.valido) {
      evidencias.push({
        item: `pagina:${chave}`,
        resultado: "atende",
        url: resultado.valido.pagina.url,
        coletadoEm: resultado.valido.pagina.coletadoEm,
        trecho: `link encontrado e confirmado (HTTP ${resultado.valido.pagina.statusHttp})`,
      });
    } else {
      evidencias.push({
        item: `pagina:${chave}`,
        resultado: "nao_verificado",
        url: urlPagina,
        coletadoEm: coletadoEmPadrao,
        trecho: `nenhum dos ${resultado.quebrados.length} candidato(s) pode ser confirmado`,
      });
    }
  }

  return evidencias;
}
