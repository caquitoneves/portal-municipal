import type { Evidencia } from "./evidencia.ts";
import type { LinkTransparencia } from "./menu-transparencia.ts";
import { linkQuebradoNoMenu, separarQuebrados } from "./atalho-do-criterio.ts";
import {
  CATEGORIAS_PAGINA_CHAVE,
  padroesDaCategoria,
  type ChavePaginaChave,
} from "./paginas-chave.ts";
import type { SinalPlataforma } from "./plataformas.ts";
import { classificarStatusHttp } from "./visitar-candidatos.ts";
import type { ResultadoVisitaCandidatos } from "./visitar-candidatos.ts";

export interface DadosColetaSite {
  url: string;
  statusHttp: number | null;
  tempoRespostaMs: number;
  coletadoEm: string;
  /** Conteúdo recebido, para distinguir "não respondeu" de "não terminou de carregar". */
  html?: string;
}

/**
 * Por que a página inicial ficou sem código HTTP. Erro real do segundo lote
 * (Guajeru, 30/11/2026): a navegação estourou os 30 s com 504 KB já recebidos,
 * e o relatório disse que o portal não respondeu.
 */
export function motivoSemResposta(dados: DadosColetaSite): string {
  return dados.html
    ? `a página inicial não terminou de carregar em ${Math.round(dados.tempoRespostaMs / 1000)} s (o conteúdo começou a chegar, mas a navegação não terminou)`
    : "o portal não respondeu";
}

export function verificarSite(dados: DadosColetaSite, destinoAceito = true): Evidencia {
  const https = dados.url.startsWith("https://");

  // Página que terminou fora de um endereço http(s) (about:blank,
  // chrome-error://) não carregou: nada sobre ela pode ser concluído. Erro real
  // do lote de 30/11/2026: Lagoa Real saiu "sem HTTPS" com evidência about:blank.
  if (!/^https?:\/\//i.test(dados.url)) {
    return {
      item: "site",
      resultado: "nao_verificado",
      url: dados.url,
      coletadoEm: dados.coletadoEm,
      trecho: `a página não carregou (endereço final: ${dados.url}); disponibilidade e HTTPS não confirmados`,
    };
  }

  if (!destinoAceito) {
    return {
      item: "site",
      resultado: "nao_verificado",
      url: dados.url,
      coletadoEm: dados.coletadoEm,
      trecho: `o endereço final está fora do domínio do município e dos fornecedores reconhecidos (${dados.url}); disponibilidade e HTTPS não confirmados`,
    };
  }

  if (dados.statusHttp === null) {
    return {
      item: "site",
      resultado: "nao_verificado",
      url: dados.url,
      coletadoEm: dados.coletadoEm,
      trecho: `${motivoSemResposta(dados)}; disponibilidade não confirmada`,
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

  const fornecedores = nomesUnicos.map((nome) => {
    const papel = sinais.find((s) => s.nome === nome)?.papel;
    return papel ? { nome, papel } : { nome };
  });

  return {
    item: "plataforma",
    resultado: "atende",
    url,
    coletadoEm,
    trecho: nomesUnicos.length > 1 ? `Mais de um fornecedor observado: ${detalhe}` : detalhe,
    fornecedores,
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
  dominiosFornecedores: readonly string[] = [],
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
  let externosIgnorados = 0;

  for (const grupo of grupos) {
    const item = grupo[0]!;
    const statusHttp = item.status.tipo === "respondeu" ? item.status.statusHttp : null;
    const classificacao = classificarStatusHttp(statusHttp);
    if (classificacao.confirmado) {
      // Externo (fora do município e dos fornecedores reconhecidos): não é achado.
      if (fonteAceita(item.link.url, urlPagina, dominiosFornecedores)) {
        quebrados.push(grupo);
      } else {
        externosIgnorados++;
      }
    } else if (classificacao.quebrado) {
      naoConfirmados.push(grupo);
    }
  }

  if (quebrados.length === 0 && naoConfirmados.length === 0) {
    const externos =
      externosIgnorados > 0
        ? ` (${externosIgnorados} link(s) para sites externos com erro não contam)`
        : "";
    return {
      item: "menu_transparencia",
      resultado: "atende",
      url: urlPagina,
      coletadoEm: maisRecente,
      trecho: `${linksComStatus.length} link(s) verificado(s), nenhum com erro no domínio do município ou de fornecedor reconhecido${externos}.`,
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
    atalhos: [
      ...quebrados.map((grupo) => ({ grupo, incerto: false })),
      ...naoConfirmados.map((grupo) => ({ grupo, incerto: true })),
    ].flatMap(({ grupo, incerto }) =>
      grupo.map((l) => ({
        ...(incerto ? { incerto: true } : {}),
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

/** Domínio-base do portal: "https://www.soutosoares.ba.gov.br/" → "soutosoares.ba.gov.br". */
function dominioBase(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function hostDentroDe(host: string, dominio: string): boolean {
  return host === dominio || host.endsWith(`.${dominio}`);
}

/**
 * Uma página só serve de prova se estiver no domínio do município (ou num
 * subdomínio dele) ou no de um fornecedor reconhecido. Achado real: o link
 * "Acesso à Informação" de Souto Soares leva à página genérica do governo
 * federal, que não tem as informações do órgão (Cartilha PNTP 2026, p. 50,
 * item g).
 */
export function fonteAceita(
  urlFinal: string,
  urlPortal: string,
  dominiosFornecedores: readonly string[],
): boolean {
  const host = dominioBase(urlFinal);
  const base = dominioBase(urlPortal);
  if (!host || !base) return false;
  // "{municipio}": nome do domínio .gov.br do portal ("pintadas.ba.gov.br" → "pintadas").
  const municipio = /^([a-z0-9-]+)\.[a-z]{2}\.gov\.br$/.exec(base)?.[1];
  return (
    hostDentroDe(host, base) ||
    dominiosFornecedores.some((dominio) =>
      dominio.includes("{municipio}")
        ? municipio !== undefined && hostDentroDe(host, dominio.replace("{municipio}", municipio))
        : hostDentroDe(host, dominio),
    )
  );
}

/**
 * Para cada categoria de página-chave, usa o resultado de visitar TODOS os
 * candidatos plausíveis (`visitarCandidatos`), não só o primeiro achado no
 * HTML. Gera **uma única** evidência `pagina:<categoria>` (cada item fica em
 * uma só seção do relatório):
 *
 * - "atende": página confirmada (sem erro nem 404 suave) no domínio do
 *   município ou de fornecedor reconhecido (CLAUDE.md regra 4);
 * - "parcial": nenhuma página aceita e ao menos um link com erro CONFIRMADO;
 * - "nao_verificado": o resto (sem link, falha de coleta incerta como
 *   timeout/403/500, ou página fora das fontes aceitas), com todos os
 *   motivos num só trecho.
 *
 * Um link com erro confirmado quando a categoria tem página aceita vira o
 * item separado `atalho:<categoria>` ("parcial"): continua sendo achado de
 * navegação, sem contradizer o "atende" da página.
 */
export function verificarPaginasChave(
  resultadosPorCategoria: Map<ChavePaginaChave, ResultadoVisitaCandidatos>,
  urlPagina: string,
  coletadoEmPadrao: string,
  dominiosFornecedores: readonly string[] = [],
): Evidencia[] {
  const evidencias: Evidencia[] = [];

  for (const { chave } of CATEGORIAS_PAGINA_CHAVE) {
    const item = `pagina:${chave}`;
    const resultado = resultadosPorCategoria.get(chave);

    if (!resultado || (resultado.valido === null && resultado.quebrados.length === 0)) {
      evidencias.push({
        item,
        resultado: "nao_verificado",
        url: urlPagina,
        coletadoEm: coletadoEmPadrao,
        trecho: "Nenhum link foi encontrado para esta categoria na página inicial.",
      });
      continue;
    }

    // Link quebrado só é achado com destino no domínio do município ou de um
    // fornecedor reconhecido (erro real do lote de 30/11/2026: o manual de um
    // site externo, em Macajuba, virou achado do e-SIC). Externo: ignorado.
    const confirmadosAceitos = resultado.quebrados.filter(
      (q) => q.confirmado && fonteAceita(q.candidato.url, urlPagina, dominiosFornecedores),
    );
    const incertos = resultado.quebrados.filter((q) => !q.confirmado);
    const valido = resultado.valido;
    const validoAceito =
      valido !== null && fonteAceita(valido.pagina.url, urlPagina, dominiosFornecedores);

    // Só o atalho do critério, sem outro caminho na mesma página (que
    // funcione ou que não deu para conferir), acusa o critério; o resto vira
    // "link quebrado no menu".
    const { doCriterio: quebradosConfirmados, doMenu } = separarQuebrados(
      confirmadosAceitos,
      padroesDaCategoria(chave),
      new Set([
        ...(valido ? [valido.candidato.paginaOrigem] : []),
        ...incertos.map((q) => q.candidato.paginaOrigem),
      ]),
    );
    evidencias.push(...doMenu.map(linkQuebradoNoMenu));

    if (!valido && quebradosConfirmados.length === 0 && incertos.length === 0) {
      evidencias.push({
        item,
        resultado: "nao_verificado",
        url: urlPagina,
        coletadoEm: coletadoEmPadrao,
        trecho:
          "Nenhum atalho desta categoria foi encontrado; o link quebrado que só cita o assunto conta nos links do menu.",
      });
      continue;
    }

    const atalhos = quebradosConfirmados.map((q) => ({
      categoria: chave,
      rotulo: q.candidato.texto,
      origem: q.candidato.paginaOrigem,
      destino: q.candidato.url,
      destinoFinal: q.pagina.url !== q.candidato.url ? q.pagina.url : undefined,
    }));
    const trechoQuebrados = quebradosConfirmados
      .map(
        (q) =>
          `link quebrado em ${q.candidato.paginaOrigem} ("${q.candidato.texto}", destino ${q.candidato.url}: ${q.motivo ?? "erro 404"})`,
      )
      .join("; ");

    if (validoAceito) {
      evidencias.push({
        item,
        resultado: "atende",
        url: valido.pagina.url,
        coletadoEm: valido.pagina.coletadoEm,
        trecho: `link encontrado e confirmado (HTTP ${valido.pagina.statusHttp})`,
      });
      if (quebradosConfirmados.length > 0) {
        evidencias.push({
          item: `atalho:${chave}`,
          resultado: "parcial",
          url: quebradosConfirmados[0]!.candidato.url,
          coletadoEm: quebradosConfirmados[0]!.pagina.coletadoEm,
          trecho: `a página existe (${valido.pagina.url}), mas há ${trechoQuebrados}`,
          atalhos,
        });
      }
      continue;
    }

    if (quebradosConfirmados.length > 0) {
      evidencias.push({
        item,
        resultado: "parcial",
        url: quebradosConfirmados[0]!.candidato.url,
        coletadoEm: quebradosConfirmados[0]!.pagina.coletadoEm,
        trecho: trechoQuebrados,
        atalhos,
      });
      continue;
    }

    const motivos: string[] = [];
    if (valido) {
      const host = dominioBase(valido.pagina.url) ?? valido.pagina.url;
      motivos.push(
        `a página encontrada (${valido.pagina.url}) fica em ${host}, fora do domínio do município e dos fornecedores reconhecidos; não serve de prova`,
      );
    }
    for (const incerto of incertos) {
      motivos.push(
        `falha de coleta em ${incerto.candidato.url} (link em ${incerto.candidato.paginaOrigem}): ${incerto.motivo ?? "sem resposta"}`,
      );
    }
    const primeiro = valido ?? incertos[0]!;
    evidencias.push({
      item,
      resultado: "nao_verificado",
      url: primeiro.pagina.url || primeiro.candidato.url,
      coletadoEm: primeiro.pagina.coletadoEm || coletadoEmPadrao,
      trecho: `${motivos.join("; ")}.`,
      atalhos: [...(valido ? [valido] : []), ...incertos].map((c) => ({
        categoria: chave,
        rotulo: c.candidato.texto || chave.toUpperCase(),
        origem: c.candidato.paginaOrigem,
        destino: c.candidato.url,
        destinoFinal: c.pagina.url !== c.candidato.url ? c.pagina.url : undefined,
      })),
    });
  }

  return evidencias;
}
