import type { Evidencia, ResultadoVerificacao } from "./evidencia.ts";
import { CATEGORIAS_PAGINA_CHAVE, type ChavePaginaChave } from "./paginas-chave.ts";
import type { SinalPlataforma } from "./plataformas.ts";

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
 * Para cada categoria de pagina-chave, usa o status (ja verificado, nao so
 * "achou um link") da URL representante da categoria. "Atende" exige uma
 * resposta HTTP confirmada, nao so a existencia do link no menu (CLAUDE.md
 * regra 4). Categoria sem link no menu, ou cuja verificacao falhou do nosso
 * lado, vira "nao_verificado" -- nunca "nao_atende" so por falta de prova.
 */
export function verificarPaginasChave(
  statusPorCategoria: Map<ChavePaginaChave, StatusLink>,
  urlPagina: string,
  coletadoEmPadrao: string,
): Evidencia[] {
  return CATEGORIAS_PAGINA_CHAVE.map(({ chave }) => {
    const status = statusPorCategoria.get(chave);

    if (!status) {
      return {
        item: `pagina:${chave}`,
        resultado: "nao_verificado",
        url: urlPagina,
        coletadoEm: coletadoEmPadrao,
        trecho: "nenhum link encontrado para esta categoria na pagina inicial",
      };
    }

    if (status.tipo === "falha_coleta") {
      return {
        item: `pagina:${chave}`,
        resultado: "nao_verificado",
        url: status.url,
        coletadoEm: status.coletadoEm,
        trecho: "link encontrado, mas a verificacao do destino falhou na coleta",
      };
    }

    if (status.statusHttp >= 400) {
      return {
        item: `pagina:${chave}`,
        resultado: "nao_atende",
        url: status.url,
        coletadoEm: status.coletadoEm,
        trecho: `link encontrado, mas a URL retornou HTTP ${status.statusHttp}`,
      };
    }

    return {
      item: `pagina:${chave}`,
      resultado: "atende",
      url: status.url,
      coletadoEm: status.coletadoEm,
      trecho: `link encontrado e confirmado (HTTP ${status.statusHttp})`,
    };
  });
}
