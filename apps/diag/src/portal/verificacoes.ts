import type { Evidencia } from "./evidencia.ts";
import type { LinkTransparencia } from "./menu-transparencia.ts";
import { CATEGORIAS_PAGINA_CHAVE, type ChavePaginaChave } from "./paginas-chave.ts";
import type { SinalPlataforma } from "./plataformas.ts";
import { classificarStatusHttp } from "./visitar-candidatos.ts";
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
      resultado: "nao_verificado",
      url: dados.url,
      coletadoEm: dados.coletadoEm,
      trecho: "o portal não respondeu; disponibilidade não confirmada",
    };
  }

  if (dados.statusHttp === 404) {
    return {
      item: "site",
      resultado: "parcial",
      url: dados.url,
      coletadoEm: dados.coletadoEm,
      trecho: `o endereço principal retornou HTTP 404 em ${dados.tempoRespostaMs}ms`,
    };
  }

  if (dados.statusHttp >= 400) {
    return {
      item: "site",
      resultado: "nao_verificado",
      url: dados.url,
      coletadoEm: dados.coletadoEm,
      trecho: `HTTP ${dados.statusHttp}; disponibilidade não confirmada`,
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
    trecho: `HTTPS, HTTP ${dados.statusHttp} em ${dados.tempoRespostaMs}ms`,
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
      trecho: "Nenhum sinal conhecido foi encontrado em rules/plataformas.yaml.",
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
    trecho: nomesUnicos.length > 1 ? `Mais de um fornecedor observado: ${detalhe}` : detalhe,
  };
}

/**
 * Resultado de checar uma URL: ou ela respondeu (com o status HTTP real e a
 * URL final, depois de redirecionamentos, quando observada), ou a coleta
 * falhou (timeout, DNS, conexao recusada...). As duas coisas sao mantidas
 * separadas porque uma falha de coleta pode ser nossa (rede, timeout
 * curto), nao necessariamente um problema do portal.
 */
export type StatusLink =
  | { url: string; tipo: "respondeu"; statusHttp: number; urlFinal: string; coletadoEm: string }
  | { url: string; tipo: "falha_coleta"; coletadoEm: string };

interface LinkComStatus {
  link: LinkTransparencia;
  status: StatusLink;
}

/**
 * Para o relatorio: a chave de deduplicacao e a URL final observada quando
 * ela veio de uma resposta real (redirecionamento visto por nos mesmos);
 * sem isso, usa a URL solicitada. Nunca funde duas URLs so por suposicao --
 * so quando o redirecionamento foi de fato observado (achado real: o Radar
 * da Atricon redireciona para a mesma pagina numa conferencia externa, mas
 * na nossa coleta so vimos 403 em cada uma, sem redirecionamento -- por
 * isso ficam separadas aqui).
 */
function chaveDedup(status: StatusLink): string {
  return status.tipo === "respondeu" &&
    typeof status.urlFinal === "string" &&
    status.urlFinal.trim() !== ""
    ? status.urlFinal
    : status.url;
}

export function verificarLinksMenu(
  linksComStatus: LinkComStatus[],
  urlPagina: string,
  coletadoEmPadrao: string,
): Evidencia {
  if (linksComStatus.length === 0) {
    return {
      item: "menu_transparencia",
      resultado: "nao_verificado",
      url: urlPagina,
      coletadoEm: coletadoEmPadrao,
      trecho: "Nenhum link de transparência foi encontrado no menu.",
    };
  }

  const maisRecente = linksComStatus.reduce(
    (max, l) => (l.status.coletadoEm > max ? l.status.coletadoEm : max),
    linksComStatus[0]!.status.coletadoEm,
  );

  const porDestino = new Map<string, LinkComStatus[]>();
  for (const item of linksComStatus) {
    const chave = chaveDedup(item.status);
    const grupo = porDestino.get(chave) ?? [];
    grupo.push(item);
    porDestino.set(chave, grupo);
  }
  const grupos = [...porDestino.values()];
  const quebrados: LinkComStatus[][] = [];
  const naoConfirmados: LinkComStatus[][] = [];

  for (const grupo of grupos) {
    const item = grupo[0]!;
    const statusHttp = item.status.tipo === "respondeu" ? item.status.statusHttp : null;
    const classificacao = classificarStatusHttp(statusHttp);
    if (classificacao.confirmado) {
      quebrados.push(grupo);
    } else if (classificacao.quebrado) {
      naoConfirmados.push(grupo);
    }
  }

  if (quebrados.length === 0 && naoConfirmados.length === 0) {
    return {
      item: "menu_transparencia",
      resultado: "atende",
      url: urlPagina,
      coletadoEm: maisRecente,
      trecho: `${linksComStatus.length} link(s) verificado(s), nenhum com erro.`,
    };
  }

  const partes: string[] = [];
  if (quebrados.length > 0) {
    partes.push(
      `${quebrados.length} destino(s) com atalho(s) quebrado(s) (HTTP 404): ` +
        quebrados
          .map((grupo) =>
            grupo
              .map((l) => `"${l.link.texto}" (origem ${urlPagina}, destino ${l.link.url})`)
              .join(" e "),
          )
          .join(", "),
    );
  }
  if (naoConfirmados.length > 0) {
    partes.push(
      `${naoConfirmados.length} destino(s) não confirmado(s) (código observado, disponibilidade em aberto): ` +
        naoConfirmados
          .map((grupo) => {
            const l = grupo[0]!;
            const codigo =
              l.status.tipo === "respondeu" ? `HTTP ${l.status.statusHttp}` : "sem resposta";
            return `${grupo.map((item) => `"${item.link.texto}"`).join(" e ")} (${codigo === "sem resposta" ? "sem resposta na coleta" : codigo})`;
          })
          .join(", "),
    );
  }

  const resultado = quebrados.length === 0 ? "nao_verificado" : "parcial";

  return {
    item: "menu_transparencia",
    resultado,
    url: urlPagina,
    coletadoEm: maisRecente,
    trecho: partes.join("; "),
    atalhos: [...quebrados, ...naoConfirmados].flatMap((grupo) =>
      grupo.map((l) => ({
        categoria: "menu_transparencia",
        rotulo: l.link.texto,
        origem: urlPagina,
        destino: l.link.url,
        destinoFinal:
          l.status.tipo === "respondeu" &&
          typeof l.status.urlFinal === "string" &&
          l.status.urlFinal.trim() !== "" &&
          l.status.urlFinal !== l.link.url
            ? l.status.urlFinal
            : undefined,
      })),
    ),
  };
}

/**
 * Para cada categoria de pagina-chave, usa o resultado de visitar TODOS os
 * candidatos plausiveis (`visitarCandidatos`), nao so o primeiro achado no
 * HTML. "Atende" exige uma pagina de fato confirmada (sem erro nem 404
 * suave), nao so a existencia de um link no menu (CLAUDE.md regra 4). Um
 * candidato com erro CONFIRMADO (404 real ou suave) gera um achado de
 * navegacao separado; um candidato com resultado incerto (timeout, 403,
 * 500, 502...) fica "nao verificado", com o codigo observado, sem contar
 * como atalho quebrado confirmado.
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
        trecho: "Nenhum link foi encontrado para esta categoria na página inicial.",
      });
      continue;
    }

    const quebradosConfirmados = resultado.quebrados.filter((q) => q.confirmado);
    if (quebradosConfirmados.length > 0) {
      evidencias.push({
        item: `pagina:${chave}`,
        resultado: "parcial",
        url: quebradosConfirmados[0]!.candidato.url,
        coletadoEm: quebradosConfirmados[0]!.pagina.coletadoEm,
        trecho: quebradosConfirmados
          .map(
            (q) =>
              `link quebrado em ${q.candidato.paginaOrigem} ("${q.candidato.texto}", destino ${q.candidato.url}: ${q.motivo ?? "erro 404"})`,
          )
          .join("; "),
        atalhos: quebradosConfirmados.map((q) => ({
          categoria: chave,
          rotulo: q.candidato.texto,
          origem: q.candidato.paginaOrigem,
          destino: q.candidato.url,
          destinoFinal: q.pagina.url !== q.candidato.url ? q.pagina.url : undefined,
        })),
      });
    }

    for (const incerto of resultado.quebrados.filter((q) => !q.confirmado)) {
      evidencias.push({
        item: `pagina:${chave}`,
        resultado: "nao_verificado",
        url: incerto.candidato.url,
        coletadoEm: incerto.pagina.coletadoEm,
        trecho: `falha de coleta em ${incerto.candidato.paginaOrigem}: ${incerto.motivo ?? "sem resposta"}`,
        atalhos: [
          {
            categoria: chave,
            rotulo: incerto.candidato.texto || chave.toUpperCase(),
            origem: incerto.candidato.paginaOrigem,
            destino: incerto.candidato.url,
            destinoFinal:
              incerto.pagina.url !== incerto.candidato.url ? incerto.pagina.url : undefined,
          },
        ],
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
    } else if (resultado.quebrados.every((q) => !q.confirmado)) {
      evidencias.push({
        item: `pagina:${chave}`,
        resultado: "nao_verificado",
        url: urlPagina,
        coletadoEm: coletadoEmPadrao,
        trecho: `Nenhum dos ${resultado.quebrados.length} candidato(s) pôde ser confirmado.`,
      });
    }
  }

  return evidencias;
}
