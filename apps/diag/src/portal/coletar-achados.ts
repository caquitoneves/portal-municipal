import { readFileSync } from "node:fs";
import { join } from "node:path";
import { criarColetor, type Coletor, type PaginaColetada } from "../rede/coletar.ts";
import { REPO_ROOT } from "../util/repo-root.ts";
import type { Evidencia } from "./evidencia.ts";
import {
  anoVigente,
  anosNasLinhasDoInstrumento,
  contarTrechosDoInstrumento,
  contemExercicioVigente,
  paginaConfirmaCategoria,
  pareceErroSuave,
  temLinhaDoInstrumento,
  temListagemPertinente,
  type InstrumentoComExercicio,
} from "./exercicio-vigente.ts";
import { extrairLinks } from "./html.ts";
import { encontrarLinksAuxiliares, encontrarLinksTransparencia } from "./menu-transparencia.ts";
import {
  CATEGORIAS_PAGINA_CHAVE,
  classificarPaginasChave,
  padroesDaCategoria,
  resolverPaginasChave,
  type CandidatoPaginaChave,
  type ChavePaginaChave,
  type PaginaChaveEncontrada,
} from "./paginas-chave.ts";
import { carregarRegrasAnexosRreo } from "./anexos-rreo.ts";
import { criarLeitorOcr, type LeitorOcr } from "./ocr-pdf.ts";
import {
  carregarPlataformas,
  dominiosFornecedores,
  identificarSinaisPlataforma,
} from "./plataformas.ts";
import {
  escolherPeriodosParaAnexos,
  extrairDocumentosPorPeriodo,
  verificarAnexosDoPeriodo,
} from "./rreo-pdf.ts";
import { candidatosEntradaPortal } from "./portal-entrada.ts";
import {
  extrairPeriodos,
  tipoDoRgf,
  verificarAtualidade,
  verificarSerieHistorica,
  type PeriodoRelatorio,
  type TipoPeriodo,
} from "./rreo-rgf.ts";
import { tabelasIncompletas } from "./contagem-tabelas.ts";
import { linksDePaginacao } from "./paginacao.ts";
import { procurarEmOutraSecao, type ListagemColetada } from "./secao-errada.ts";
import {
  fonteAceita,
  motivoSemResposta,
  verificarLinksMenu,
  verificarPaginasChave,
  verificarPlataforma,
  verificarSite,
} from "./verificacoes.ts";
import {
  candidatoEstaQuebrado,
  filtrarCandidatosViaveis,
  visitarCandidatos,
  type CandidatoVisitado,
  type ResultadoVisitaCandidatos,
} from "./visitar-candidatos.ts";
import { juntarAoMenu, linkQuebradoNoMenu, separarQuebrados } from "./atalho-do-criterio.ts";

export interface ResultadoColeta {
  pagina: PaginaColetada;
  evidencias: Evidencia[];
  /**
   * A página inicial não carregou (sem resposta, carregamento incompleto ou
   * destino fora das fontes aceitas): a cidade sai como "coleta não
   * concluída", não como diagnóstico pronto (erro real: Guajeru, 30/11/2026).
   */
  motivoColetaIncompleta?: string;
}

export type FabricaColetor = (diretorioCache: string) => Promise<Coletor>;
export type FabricaLeitorOcr = (diretorioCache: string) => LeitorOcr;

const INSTRUMENTOS_COM_EXERCICIO: InstrumentoComExercicio[] = ["ldo", "loa", "ppa"];
const MAX_TENTATIVAS_PORTAL = 3;
const MAX_PAGINAS_AUXILIARES = 2;
const CATEGORIAS_RREO_RGF: Array<{ chave: "rreo" | "rgf"; tipo: TipoPeriodo }> = [
  { chave: "rreo", tipo: "bimestre" },
  { chave: "rgf", tipo: "quadrimestre" },
];

/**
 * Para LDO/LOA/PPA, caminha pelos candidatos em ordem de prioridade (texto
 * explicito do link primeiro) ate achar uma listagem PERTINENTE (que de
 * fato fala desse instrumento) e TERMINOU DE CARREGAR, e confirmar se o
 * exercicio vigente aparece nela. Um link com erro confirmado (404) numa
 * prioridade mais alta nao reprova a categoria se um candidato seguinte
 * tiver o documento; um erro incerto (403, 500, 502, sem resposta) fica
 * "nao verificado", com o codigo observado. Uma pagina generica, ou cujo
 * conteudo nao foi confirmado estavel (tempo esgotado), nunca conta como
 * "exercicio ausente" -- so "nao verificado".
 *
 * A conclusao e sempre restrita a esta listagem: nao sabemos (e nao
 * verificamos) se o instrumento foi publicado por outro canal, como uma
 * edicao do Diario Oficial (achado real: a LDO 2026 de Souto Soares esta
 * no Diario, fora da listagem especifica consultada).
 */
/** Endereço que indica a seção do instrumento. */
const URL_DA_SECAO: Record<InstrumentoComExercicio, RegExp> = {
  ldo: /\bldo\b|diretrizes/i,
  loa: /\bloa\b|or[cç]amentaria-anual|lei-orcamentaria/i,
  ppa: /\bppa\b|plurianual/i,
};

/**
 * Evidências dos links quebrados de um instrumento:
 *
 * - erro confirmado só conta com destino no domínio do município ou de
 *   fornecedor reconhecido (erro real do lote de 30/11/2026: link para site
 *   externo virou achado em Macajuba);
 * - só o atalho do instrumento, sem outro caminho na mesma página (que
 *   funcione ou que não deu para conferir), acusa o instrumento ("parcial"); o resto vira "link quebrado no
 *   menu" (`separarQuebrados`);
 * - erro incerto (403, 500, sem resposta) fica "não verificado".
 */
function evidenciasDosLinksQuebrados(
  instrumento: InstrumentoComExercicio,
  quebrados: CandidatoVisitado[],
  padroes: readonly RegExp[],
  origensQueFuncionam: ReadonlySet<string>,
  dominiosDosFornecedores: readonly string[],
): Evidencia[] {
  const confirmadosAceitos = quebrados.filter(
    (q) =>
      q.confirmado &&
      fonteAceita(q.candidato.url, q.candidato.paginaOrigem, dominiosDosFornecedores),
  );
  const { doCriterio, doMenu } = separarQuebrados(
    confirmadosAceitos,
    padroes,
    new Set([
      ...origensQueFuncionam,
      ...quebrados.filter((q) => !q.confirmado).map((q) => q.candidato.paginaOrigem),
    ]),
  );
  const doInstrumento = (q: CandidatoVisitado): Evidencia => ({
    item: `pagina:${instrumento}`,
    resultado: q.confirmado ? "parcial" : "nao_verificado",
    url: q.candidato.url,
    coletadoEm: q.pagina.coletadoEm,
    trecho: `link quebrado em ${q.candidato.paginaOrigem} ("${q.candidato.texto}", destino ${q.candidato.url}: ${q.motivo})`,
    atalhos: [
      {
        categoria: instrumento,
        rotulo: q.candidato.texto || instrumento.toUpperCase(),
        origem: q.candidato.paginaOrigem,
        destino: q.candidato.url,
        destinoFinal: q.pagina.url !== q.candidato.url ? q.pagina.url : undefined,
      },
    ],
  });
  return [
    ...doCriterio.map(doInstrumento),
    ...quebrados.filter((q) => !q.confirmado).map(doInstrumento),
    ...doMenu.map(linkQuebradoNoMenu),
  ];
}

export async function verificarInstrumentoVigente(
  coletor: Coletor,
  instrumento: InstrumentoComExercicio,
  candidatos: CandidatoPaginaChave[],
  opcoes: { semCache: boolean },
  dominiosDosFornecedores: readonly string[] = [],
): Promise<Evidencia[]> {
  if (candidatos.length === 0) {
    return [];
  }

  const padroes = padroesDaCategoria(instrumento);
  const { viaveis, quebrados: quebradosNaFaseBarata } = await filtrarCandidatosViaveis(
    coletor,
    candidatos,
    opcoes,
  );

  const quebradosVistos: CandidatoVisitado[] = [...quebradosNaFaseBarata];
  // Páginas de onde partiu um link deste instrumento que abriu uma listagem dele.
  const origensQueFuncionam = new Set<string>();
  const comLinksQuebrados = (principal: Evidencia[]): Evidencia[] => [
    ...principal,
    ...evidenciasDosLinksQuebrados(
      instrumento,
      quebradosVistos,
      padroes,
      origensQueFuncionam,
      dominiosDosFornecedores,
    ),
  ];
  const anosPorCandidatoPertinente: string[] = [];
  // Listagens examinadas e quantos trechos falam do instrumento: a evidência
  // aponta a que mais fala dele (a seção do instrumento).
  const examinadas: Array<{ url: string; trechos: number; completa: boolean }> = [];
  let listagemInstavel: string | null = null;
  let motivoListagem = "não terminou de carregar";
  // A própria seção do instrumento não carregou ou está incompleta: bloqueia sempre.
  let secaoSemLeituraCompleta = false;
  let encontrouListagemPertinente = false;
  let candidatoInstavel = false;
  let coletadoEmMaisRecente = "";

  for (const candidato of viaveis) {
    const pagina = await coletor.visitarPagina(candidato.url, opcoes);
    coletadoEmMaisRecente = pagina.coletadoEm;

    const { quebrado, confirmado, motivo } = candidatoEstaQuebrado(pagina);
    if (quebrado) {
      quebradosVistos.push({ candidato, pagina, confirmado, motivo });
      continue;
    }
    if (temLinhaDoInstrumento(pagina.html, padroes)) {
      origensQueFuncionam.add(candidato.paginaOrigem);
    }

    // Só vale como listagem do instrumento uma página no domínio do município
    // ou de fornecedor reconhecido, com uma linha de tabela que cite o
    // instrumento. Notícia, tag ou formulário externo não é a listagem (erro
    // real do segundo lote, 30/11/2026: Aramari, Brejões, Nordestina e
    // Almadina com "atende" falso; Cartilha p. 149-150).
    if (
      !fonteAceita(pagina.url, candidato.paginaOrigem, dominiosDosFornecedores) ||
      !temLinhaDoInstrumento(pagina.html, padroes)
    ) {
      continue;
    }

    if (!temListagemPertinente(pagina.html, padroes)) {
      // Pagina generica: respondeu bem, mas nenhuma linha fala desse
      // instrumento. Tenta o proximo candidato, sem contar esta como
      // uma inspecao de conteudo valida.
      continue;
    }

    if (!pagina.conteudoEstavel) {
      // O conteudo nao foi confirmado estavel (tempo esgotado esperando a
      // tabela carregar) -- pode ser um estado vazio transitorio. Nao usa
      // esta leitura para concluir nada, so para o proximo candidato.
      candidatoInstavel = true;
      listagemInstavel ??= pagina.url;
      secaoSemLeituraCompleta ||= URL_DA_SECAO[instrumento].test(pagina.url);
      continue;
    }

    encontrouListagemPertinente = true;

    if (contemExercicioVigente(instrumento, pagina.html, padroes)) {
      return comLinksQuebrados([
        {
          item: `${instrumento}:exercicio_vigente`,
          resultado: "atende",
          url: pagina.url,
          coletadoEm: pagina.coletadoEm,
          trecho: `exercício ${anoVigente()} encontrado na listagem`,
        },
      ]);
    }

    // Tabela paginada por botão que não mostrou todos os registros: o
    // exercício pode estar nos que faltam (erro real: Macajuba, 15 de 106).
    const incompleta = tabelasIncompletas(pagina.html)[0];
    if (incompleta) {
      secaoSemLeituraCompleta ||= URL_DA_SECAO[instrumento].test(pagina.url);
    }
    if (incompleta && !listagemInstavel) {
      listagemInstavel = pagina.url;
      motivoListagem = `mostra ${incompleta}; os demais não foram lidos`;
    }
    examinadas.push({
      url: pagina.url,
      trechos: contarTrechosDoInstrumento(pagina.html, padroes),
      completa: !incompleta,
    });
    const anos = anosNasLinhasDoInstrumento(pagina.html, padroes);
    anosPorCandidatoPertinente.push(
      `${pagina.url} (${anos.length > 0 ? anos.join(", ") : "nenhum ano"})`,
    );
  }

  if (!encontrouListagemPertinente) {
    return comLinksQuebrados([
      {
        item: `${instrumento}:exercicio_vigente`,
        resultado: "nao_verificado",
        url: candidatos[0]!.url,
        coletadoEm: coletadoEmMaisRecente || new Date().toISOString(),
        trecho: candidatoInstavel
          ? `A listagem de ${instrumento.toUpperCase()} não terminou de carregar a tempo. Tente novamente.`
          : `Nenhuma listagem de ${instrumento.toUpperCase()} pertinente foi confirmada (página genérica, link quebrado ou falha na coleta).`,
      },
    ]);
  }

  // Uma listagem pertinente que não terminou de carregar pode ser justamente a
  // que tem o exercício: a ausência não está provada (erro real do lote de
  // 30/11/2026, Macajuba: a conclusão saiu de outra página).
  // Uma listagem que não carregou ou está incompleta só deixa a ausência sem
  // prova quando não há uma listagem completa da própria seção do instrumento
  // (caso real: Macajuba, a seção de PPA tem 2 de 2 registros e não tem 2026;
  // a página de relatórios fiscais, com 15 de 106, é outra listagem).
  const secaoCompleta = examinadas.some((e) => e.completa && URL_DA_SECAO[instrumento].test(e.url));
  if (listagemInstavel && (secaoSemLeituraCompleta || !secaoCompleta)) {
    return comLinksQuebrados([
      {
        item: `${instrumento}:exercicio_vigente`,
        resultado: "nao_verificado",
        url: listagemInstavel,
        coletadoEm: coletadoEmMaisRecente,
        trecho: `a listagem ${listagemInstavel} ${motivoListagem}; o exercício ${anoVigente()} não foi localizado nas outras listagens consultadas (${anosPorCandidatoPertinente.join("; ")}), mas a ausência não foi confirmada.`,
      },
    ]);
  }

  // A prova é a seção do instrumento: primeiro as listagens com o instrumento
  // no endereço (ex.: ".../documentos?tipo=plano-plurianual"); entre elas, a
  // que mais fala dele. Caso real (Macajuba): a página de relatórios fiscais
  // também lista o PPA, com tantas linhas quanto a seção de PPA.
  const naUrl = (url: string) => URL_DA_SECAO[instrumento].test(url);
  const listagemPrincipal = examinadas.reduce((a, b) => {
    if (naUrl(a.url) !== naUrl(b.url)) return naUrl(b.url) ? b : a;
    return b.trechos > a.trechos ? b : a;
  });

  return comLinksQuebrados([
    {
      item: `${instrumento}:exercicio_vigente`,
      resultado: "nao_atende",
      url: listagemPrincipal.url,
      coletadoEm: coletadoEmMaisRecente,
      trecho:
        `exercício ${anoVigente()} não localizado na listagem consultada; exercícios encontrados: ` +
        anosPorCandidatoPertinente.join("; ") +
        ". Outros canais, como edições do Diário Oficial, não foram verificados.",
      ausente: { categoria: instrumento, ano: anoVigente() },
    },
  ]);
}

/**
 * Anexos do RREO (passo 5.3): na listagem de RREO ja confirmada, pega o
 * PDF do bimestre mais recente e o do 6o bimestre mais recente, baixa
 * (mesmo limitador e cache da coleta) e confere os cabecalhos "RREO -
 * Anexo N". Listagem sem nenhum bimestre reconhecido nao gera evidencia de
 * anexos -- a de atualidade ja fica "nao verificado" nesse caso.
 */
export async function verificarAnexosRreoDaListagem(
  coletor: Coletor,
  listagem: PaginaColetada,
  opcoes: { semCache: boolean },
  ocr?: LeitorOcr,
): Promise<Evidencia[]> {
  const documentos = extrairDocumentosPorPeriodo(listagem.html, listagem.url);
  const alvos = escolherPeriodosParaAnexos(documentos);
  if (alvos.length === 0) return [];

  const regras = carregarRegrasAnexosRreo(
    readFileSync(join(REPO_ROOT, "rules/lrf/rreo-anexos.yaml"), "utf8"),
  );
  const evidencias: Evidencia[] = [];
  for (const alvo of alvos) {
    evidencias.push(
      await verificarAnexosDoPeriodo(coletor, alvo, listagem.url, regras, opcoes, ocr),
    );
  }
  return evidencias;
}

/**
 * Visita, em ordem, um numero limitado de candidatos a pagina principal do
 * Portal da Transparencia (mesma zona .gov.br da pagina atual), parando no
 * primeiro que responder sem erro. Achado real: em Aiquara, o primeiro
 * link generico de "transparencia" encontrado no HTML era uma consulta de
 * receitas num fornecedor externo -- nao a pagina do portal do municipio.
 */
async function visitarPortalTransparencia(
  coletor: Coletor,
  candidatos: string[],
  opcoes: { semCache: boolean },
): Promise<PaginaColetada | null> {
  for (const url of candidatos.slice(0, MAX_TENTATIVAS_PORTAL)) {
    const tentativa = await coletor.visitarPagina(url, opcoes);
    if (!candidatoEstaQuebrado(tentativa).quebrado) {
      return tentativa;
    }
  }
  return null;
}

/**
 * Lê os períodos de todas as páginas de uma listagem de RREO/RGF paginada
 * por link comum (achado real: a série de 2023 de Souto Soares estava na
 * página 2). Se uma página extra não abrir, devolve o motivo: a ausência de
 * um período nessa listagem deixa de estar provada.
 */
export async function lerListagemPaginada(
  coletor: Coletor,
  paginaListagem: PaginaColetada,
  opcoes: { semCache: boolean },
): Promise<{ periodos: PeriodoRelatorio[]; motivoIncompleta: string | null }> {
  const periodos = extrairPeriodos(paginaListagem.html);
  // Tabela paginada por botão (DataTables) que não mostrou todos os registros.
  const incompleta = tabelasIncompletas(paginaListagem.html)[0];
  if (incompleta) {
    return {
      periodos,
      motivoIncompleta: `a tabela da listagem mostra ${incompleta}; os demais não foram lidos`,
    };
  }
  for (const url of linksDePaginacao(paginaListagem.html, paginaListagem.url)) {
    const extra = await coletor.visitarPagina(url, opcoes);
    if (extra.statusHttp === null || extra.statusHttp >= 400 || !extra.conteudoEstavel) {
      const situacao = extra.statusHttp === null ? "sem resposta" : `HTTP ${extra.statusHttp}`;
      return {
        periodos,
        motivoIncompleta: `a página ${url} da listagem não pôde ser lida (${situacao})`,
      };
    }
    // Achado real (Ibitiara): o link "2" leva a /erro/404 com HTTP 200.
    if (pareceErroSuave(extra.url, extra.html)) {
      return {
        periodos,
        motivoIncompleta: `o link para a página ${url} da listagem leva a uma página de erro (${extra.url})`,
      };
    }
    periodos.push(...extrairPeriodos(extra.html));
  }
  return { periodos, motivoIncompleta: null };
}

const REGEX_ITEM_DE_LISTAGEM =
  /^(ldo|loa|ppa):exercicio_vigente$|^(rreo|rgf):(atualidade|serie_historica)$/;

/**
 * As listagens de LDO/LOA/PPA/RREO/RGF consultadas nesta coleta, relidas do
 * cache do coletor (foram gravadas agora mesmo; nenhuma requisição nova).
 */
async function listagensConsultadas(
  coletor: Coletor,
  evidencias: Evidencia[],
): Promise<ListagemColetada[]> {
  const listagens: ListagemColetada[] = [];
  const vistas = new Set<string>();
  for (const evidencia of evidencias) {
    const m = REGEX_ITEM_DE_LISTAGEM.exec(evidencia.item);
    if (!m) continue;
    const categoria = (m[1] ?? m[2]) as ListagemColetada["categoria"];
    const chave = `${categoria} ${evidencia.url}`;
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    const pagina = await coletor.visitarPagina(evidencia.url, { semCache: false });
    if (pagina.statusHttp !== null && pagina.statusHttp < 400) {
      listagens.push({ categoria, url: evidencia.url, html: pagina.html });
    }
  }
  return listagens;
}

/**
 * Proteção final (correção de 30/11/2026, pedida pelo fundador): endereço fora
 * de http(s) (about:blank, chrome-error://) nunca vale como evidência, em
 * nenhuma verificação. A evidência fica "não verificado", com o motivo.
 */
export function semEvidenciaForaDeHttp(evidencias: Evidencia[]): Evidencia[] {
  return evidencias.map((evidencia) => {
    if (/^https?:\/\//i.test(evidencia.url) || evidencia.resultado === "nao_verificado") {
      return evidencia;
    }
    return {
      ...evidencia,
      resultado: "nao_verificado",
      trecho: `${evidencia.trecho} Conclusão não confirmada: a página da evidência não carregou (endereço final: ${evidencia.url}).`,
    };
  });
}

/** Com a listagem incompleta, "não atende" e "parcial" viram "não verificado". */
export function semConclusaoNegativaSeIncompleta(
  evidencia: Evidencia,
  motivoIncompleta: string | null,
): Evidencia {
  if (!motivoIncompleta) return evidencia;
  if (evidencia.resultado !== "nao_atende" && evidencia.resultado !== "parcial") return evidencia;
  return {
    ...evidencia,
    resultado: "nao_verificado",
    trecho: `${evidencia.trecho} Conclusão não confirmada: ${motivoIncompleta}.`,
  };
}

/**
 * Roda as verificacoes do passo 3/4 (site, plataforma, links do menu de
 * transparencia, paginas-chave, exercicio vigente de LDO/LOA/PPA) contra o
 * portal real, via Playwright. Sem teste automatizado (ver `rede/coletar.ts`)
 * -- verificado manualmente contra as prefeituras do piloto.
 */
export async function coletarAchados(
  urlPortal: string,
  opcoes: { semCache: boolean; sinal?: AbortSignal; limiteDescricao?: string },
  abrirColetor: FabricaColetor = criarColetor,
  abrirLeitorOcr: FabricaLeitorOcr = criarLeitorOcr,
): Promise<ResultadoColeta> {
  const coletor = await abrirColetor(join(REPO_ROOT, ".cache"));
  // Só abre Chromium e tesseract se algum PDF tiver página ilegível.
  const ocr = abrirLeitorOcr(join(REPO_ROOT, ".cache"));

  // Tempo máximo por cidade: ao estourar, fecha o navegador e o OCR para que
  // as operações pendentes falhem logo, e a cidade fica "não verificada"
  // (coleta não concluída) em vez de travar o lote.
  const { sinal } = opcoes;
  const erroDeTempo = () =>
    new Error(`tempo máximo de ${opcoes.limiteDescricao ?? "coleta"} por cidade esgotado`);
  const aoEstourar = () => {
    coletor.encerrar().catch(() => {});
    ocr.encerrar().catch(() => {});
  };
  sinal?.addEventListener("abort", aoEstourar, { once: true });

  try {
    const resultado = await coletarComColetor();
    if (sinal?.aborted) throw erroDeTempo();
    return { ...resultado, evidencias: semEvidenciaForaDeHttp(resultado.evidencias) };
  } catch (erro) {
    if (sinal?.aborted) throw erroDeTempo();
    throw erro;
  } finally {
    sinal?.removeEventListener("abort", aoEstourar);
    try {
      await coletor.encerrar().catch(() => {});
    } finally {
      await ocr.encerrar().catch(() => {});
    }
  }

  async function coletarComColetor(): Promise<ResultadoColeta> {
    const pagina = await coletor.visitarPagina(urlPortal, opcoes);
    const regrasPlataforma = carregarPlataformas(
      readFileSync(join(REPO_ROOT, "rules/plataformas.yaml"), "utf8"),
    );
    const dominios = dominiosFornecedores(regrasPlataforma);
    // Lagoa Real pode terminar em about:blank ou numa página HTTPS externa.
    const host = new URL(urlPortal).hostname;
    const dominioMunicipal = /(?:^|\.)([^.]+\.[a-z]{2}\.gov\.br)$/i.exec(host)?.[1];
    const origem = dominioMunicipal ? `https://${dominioMunicipal}` : urlPortal;
    const destinoAceito =
      /^https?:\/\//i.test(pagina.url) && fonteAceita(pagina.url, origem, dominios);
    const evidenciaSite = verificarSite(pagina, destinoAceito);

    if (pagina.statusHttp === null || pagina.statusHttp >= 400 || !destinoAceito) {
      const motivoHomepage = !destinoAceito
        ? `A página inicial do portal não pôde ser confirmada no endereço final (${pagina.url}); as categorias não foram verificadas.`
        : pagina.statusHttp === null
          ? `${motivoSemResposta(pagina).replace(/^./, (l) => l.toUpperCase())}; as categorias não foram verificadas.`
          : `A homepage retornou HTTP ${pagina.statusHttp}; as categorias não foram verificadas.`;
      return {
        pagina,
        motivoColetaIncompleta:
          pagina.statusHttp === null || !destinoAceito
            ? motivoHomepage.replace(/; as categorias não foram verificadas.$/, "")
            : undefined,
        evidencias: [
          evidenciaSite,
          {
            item: "plataforma",
            resultado: "nao_verificado",
            url: pagina.url,
            coletadoEm: pagina.coletadoEm,
            trecho: `A plataforma não pôde ser identificada. ${motivoHomepage}`,
          },
          {
            item: "menu_transparencia",
            resultado: "nao_verificado",
            url: pagina.url,
            coletadoEm: pagina.coletadoEm,
            trecho: `O menu não pôde ser examinado. ${motivoHomepage}`,
          },
          ...CATEGORIAS_PAGINA_CHAVE.map(({ chave }) => ({
            item: `pagina:${chave}`,
            resultado: "nao_verificado" as const,
            url: pagina.url,
            coletadoEm: pagina.coletadoEm,
            trecho: motivoHomepage,
          })),
          ...INSTRUMENTOS_COM_EXERCICIO.map((instrumento) => ({
            item: `${instrumento}:exercicio_vigente`,
            resultado: "nao_verificado" as const,
            url: pagina.url,
            coletadoEm: pagina.coletadoEm,
            trecho: motivoHomepage,
          })),
          ...CATEGORIAS_RREO_RGF.flatMap(({ chave }) =>
            [`${chave}:atualidade`, `${chave}:serie_historica`].map((item) => ({
              item,
              resultado: "nao_verificado" as const,
              url: pagina.url,
              coletadoEm: pagina.coletadoEm,
              trecho: motivoHomepage,
            })),
          ),
        ],
      };
    }

    const sinaisPlataforma = identificarSinaisPlataforma(
      pagina.dominiosRequisicoes,
      pagina.html,
      regrasPlataforma,
      pagina.url,
    );

    const links = extrairLinks(pagina.html);
    const linksTransparencia = encontrarLinksTransparencia(links, pagina.url);

    // Alem da homepage (cujo menu ja e expandido dentro de `visitarPagina`),
    // visita a pagina principal do Portal da Transparencia quando ela for
    // do mesmo orgao -- muitos municipios so tem o link de LDO/LOA/PPA
    // dentro dela, nao na homepage.
    const paginaTransparencia = await visitarPortalTransparencia(
      coletor,
      candidatosEntradaPortal(
        linksTransparencia.map((l) => l.url),
        pagina.url,
      ),
      opcoes,
    );
    if (paginaTransparencia) {
      sinaisPlataforma.push(
        ...identificarSinaisPlataforma(
          paginaTransparencia.dominiosRequisicoes,
          paginaTransparencia.html,
          regrasPlataforma,
          paginaTransparencia.url,
        ),
      );
    }

    const evidenciaPlataforma = verificarPlataforma(
      sinaisPlataforma,
      pagina.url,
      pagina.coletadoEm,
    );

    let todasEncontradas: PaginaChaveEncontrada[] = [
      ...classificarPaginasChave(links, pagina.url),
      ...(paginaTransparencia
        ? classificarPaginasChave(extrairLinks(paginaTransparencia.html), paginaTransparencia.url)
        : []),
    ];
    let candidatosPorCategoria = resolverPaginasChave(todasEncontradas);

    // Fallback limitado: se nenhum candidato direto de LDO/LOA/PPA passar
    // nem no filtro barato, tenta achar Mapa do Site / Leis Municipais (em
    // ate 2 paginas) e colhe os links de la tambem. Achado real: em
    // Ibitiara, os atalhos diretos de LDO/LOA levam a erro 404, mas a
    // pagina de Leis Municipais lista os 3 instrumentos.
    const candidatosInstrumentos = INSTRUMENTOS_COM_EXERCICIO.flatMap(
      (i) => candidatosPorCategoria.get(i) ?? [],
    );
    const { viaveis: instrumentosViaveis } = await filtrarCandidatosViaveis(
      coletor,
      candidatosInstrumentos,
      opcoes,
    );

    if (instrumentosViaveis.length === 0) {
      const linksAuxiliares = [
        ...encontrarLinksAuxiliares(links, pagina.url),
        ...(paginaTransparencia
          ? encontrarLinksAuxiliares(
              extrairLinks(paginaTransparencia.html),
              paginaTransparencia.url,
            )
          : []),
      ];

      for (const auxiliar of linksAuxiliares.slice(0, MAX_PAGINAS_AUXILIARES)) {
        const paginaAuxiliar = await coletor.visitarPagina(auxiliar.url, opcoes);
        if (candidatoEstaQuebrado(paginaAuxiliar).quebrado) continue;

        todasEncontradas = [
          ...todasEncontradas,
          ...classificarPaginasChave(extrairLinks(paginaAuxiliar.html), paginaAuxiliar.url),
        ];
      }

      candidatosPorCategoria = resolverPaginasChave(todasEncontradas);
    }

    // Links do menu de transparencia: checagem leve (so status), separada
    // dos candidatos a pagina-chave (que levam navegacao completa, para
    // poder detectar 404 suave e conteudo). Preserva o rotulo do link
    // (ex.: "Patrimônio Municipal") para identificar o atalho no relatorio.
    const statusLinksTransparencia = await coletor.verificarStatusLinks(
      linksTransparencia.map((l) => l.url),
      opcoes,
    );
    const statusPorUrlMenu = new Map(statusLinksTransparencia.map((s) => [s.url, s] as const));
    const linksComStatus = linksTransparencia
      .map((link) => {
        const status = statusPorUrlMenu.get(link.url);
        return status ? { link, status } : null;
      })
      .filter(
        (
          item,
        ): item is {
          link: (typeof linksTransparencia)[number];
          status: (typeof statusLinksTransparencia)[number];
        } => item !== null,
      );
    const evidenciaMenu = verificarLinksMenu(
      linksComStatus,
      pagina.url,
      pagina.coletadoEm,
      dominios,
    );

    // Para TODAS as categorias (nao so LDO/LOA/PPA), caminha pelos
    // candidatos em ordem de prioridade em vez de travar no primeiro
    // achado no HTML, e confirma pelo conteudo exibido -- um candidato
    // generico (que abriu bem, mas nao fala da categoria) nao basta.
    const resultadosPorCategoria = new Map<ChavePaginaChave, ResultadoVisitaCandidatos>();
    for (const [chave, candidatosCategoria] of candidatosPorCategoria) {
      const padroesCategoria = padroesDaCategoria(chave);
      resultadosPorCategoria.set(
        chave,
        await visitarCandidatos(coletor, candidatosCategoria, opcoes, (p) =>
          paginaConfirmaCategoria(p.html, padroesCategoria),
        ),
      );
    }

    const evidenciasPaginasChave = verificarPaginasChave(
      resultadosPorCategoria,
      pagina.url,
      pagina.coletadoEm,
      dominios,
    ).filter(
      (evidencia) =>
        !INSTRUMENTOS_COM_EXERCICIO.some(
          (instrumento) => evidencia.item === `pagina:${instrumento}`,
        ),
    );

    const evidenciasExercicioVigente: Evidencia[] = [];
    for (const instrumento of INSTRUMENTOS_COM_EXERCICIO) {
      evidenciasExercicioVigente.push(
        ...(await verificarInstrumentoVigente(
          coletor,
          instrumento,
          candidatosPorCategoria.get(instrumento) ?? [],
          opcoes,
          dominios,
        )),
      );
    }

    const evidenciasRreoRgf: Evidencia[] = [];
    for (const { chave, tipo } of CATEGORIAS_RREO_RGF) {
      const resultado = resultadosPorCategoria.get(chave);
      if (!resultado?.valido) continue;
      const paginaValida = resultado.valido.pagina;
      const { periodos, motivoIncompleta } = await lerListagemPaginada(
        coletor,
        paginaValida,
        opcoes,
      );
      // RGF pode ser semestral em municípios até 50 mil habitantes (Cartilha p. 147).
      const tipoDaListagem = chave === "rgf" ? tipoDoRgf(periodos) : tipo;
      evidenciasRreoRgf.push(
        ...[
          verificarAtualidade(periodos, tipoDaListagem, chave, paginaValida),
          verificarSerieHistorica(periodos, tipoDaListagem, chave, paginaValida),
        ].map((evidencia) => semConclusaoNegativaSeIncompleta(evidencia, motivoIncompleta)),
      );
      if (chave === "rreo" && paginaValida.conteudoEstavel) {
        evidenciasRreoRgf.push(
          ...(await verificarAnexosRreoDaListagem(coletor, paginaValida, opcoes, ocr)),
        );
      }
    }

    // Item ausente da própria seção pode estar em outra (regra de 29/11/2026).
    const comSecaoErrada = procurarEmOutraSecao(
      [...evidenciasExercicioVigente, ...evidenciasRreoRgf],
      await listagensConsultadas(coletor, [...evidenciasExercicioVigente, ...evidenciasRreoRgf]),
    );

    return {
      pagina,
      // Link quebrado que não é atalho de critério vai para os links do menu.
      evidencias: juntarAoMenu([
        evidenciaSite,
        evidenciaPlataforma,
        evidenciaMenu,
        ...evidenciasPaginasChave,
        ...comSecaoErrada,
      ]),
    };
  }
}
