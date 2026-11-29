import type { Evidencia, ResultadoVerificacao } from "./evidencia.ts";
import { CATEGORIAS_PAGINA_CHAVE, type ChavePaginaChave } from "./paginas-chave.ts";
import { identificarPlataforma, type RegraPlataforma } from "./plataformas.ts";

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

export function verificarPlataforma(
  dominiosRequisicoes: string[],
  html: string,
  regras: RegraPlataforma[],
  url: string,
  coletadoEm: string,
): Evidencia {
  const encontrada = identificarPlataforma(dominiosRequisicoes, html, regras);

  if (!encontrada) {
    return {
      item: "plataforma",
      resultado: "nao_verificado",
      url,
      coletadoEm,
      trecho: "nenhum sinal conhecido encontrado em rules/plataformas.yaml",
    };
  }

  return {
    item: "plataforma",
    resultado: "atende",
    url,
    coletadoEm,
    trecho: encontrada.nome,
  };
}

export interface StatusLink {
  url: string;
  statusHttp: number | null;
}

export function verificarLinksMenu(
  statusLinks: StatusLink[],
  urlPagina: string,
  coletadoEm: string,
): Evidencia {
  if (statusLinks.length === 0) {
    return {
      item: "menu_transparencia",
      resultado: "nao_verificado",
      url: urlPagina,
      coletadoEm,
      trecho: "nenhum link de transparencia encontrado no menu",
    };
  }

  const comErro = statusLinks.filter((l) => l.statusHttp === null || l.statusHttp >= 400);

  if (comErro.length === 0) {
    return {
      item: "menu_transparencia",
      resultado: "atende",
      url: urlPagina,
      coletadoEm,
      trecho: `${statusLinks.length} link(s) verificados, nenhum com erro`,
    };
  }

  const resultado: ResultadoVerificacao =
    comErro.length === statusLinks.length ? "nao_atende" : "parcial";

  return {
    item: "menu_transparencia",
    resultado,
    url: urlPagina,
    coletadoEm,
    trecho: `${comErro.length} de ${statusLinks.length} link(s) com erro: ${comErro
      .map((l) => `${l.url} (${l.statusHttp ?? "sem resposta"})`)
      .join(", ")}`,
  };
}

/**
 * Para cada categoria de pagina-chave, diz se achamos um link na pagina
 * inicial. Nao encontrar nao quer dizer que a pagina nao existe (pode estar
 * em outro lugar do site) -- por isso o resultado e "nao_verificado", nunca
 * "nao_atende", quando a categoria nao aparece no menu (CLAUDE.md regra 4).
 */
export function verificarPaginasChave(
  porCategoria: Map<ChavePaginaChave, string[]>,
  urlPagina: string,
  coletadoEm: string,
): Evidencia[] {
  return CATEGORIAS_PAGINA_CHAVE.map(({ chave }) => {
    const urls = porCategoria.get(chave);

    if (!urls || urls.length === 0) {
      return {
        item: `pagina:${chave}`,
        resultado: "nao_verificado",
        url: urlPagina,
        coletadoEm,
        trecho: "nenhum link encontrado para esta categoria na pagina inicial",
      };
    }

    return {
      item: `pagina:${chave}`,
      resultado: "atende",
      url: urls[0]!,
      coletadoEm,
      trecho: `link encontrado: ${urls.join(", ")}`,
    };
  });
}
