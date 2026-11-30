import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { tabelasIncompletas } from "../portal/contagem-tabelas.ts";
import type { StatusLink } from "../portal/verificacoes.ts";
import { CacheEmDisco } from "./cache.ts";
import { LimitadorPorDominio } from "./limitador.ts";

/**
 * CLAUDE.md regra 8 exige um user-agent identificado, com contato real.
 * Contato provisório (e-mail pessoal do fundador) enquanto o e-mail
 * profissional da Mencer não existe -- troque quando houver um.
 */
export const USER_AGENT = "MencerDiag/0.1 (+mailto:caco_neves@outlook.com)";

const INTERVALO_MINIMO_MS = 1000;
const TIMEOUT_NAVEGACAO_MS = 30_000;
const TIMEOUT_REQUISICAO_MS = 15_000;
const ESTABILIDADE_INTERVALO_MS = 500;
const ESTABILIDADE_TIMEOUT_MS = 10_000;
const ESTABILIDADE_REPETICOES_MINIMAS = 2;
const TIMEOUT_AMPLIACAO_MS = 15_000;

/**
 * Espera o conteudo parar de mudar, em vez de confiar so em "networkidle".
 * Achado real: a tabela de RREO/RGF (e de LDO) de alguns municipios (SAI)
 * mostra "Nenhum dado cadastrado" por uma fracao de segundo ANTES do XHR
 * com os dados de verdade terminar e re-renderizar -- "networkidle" ja
 * tinha disparado nesse instante, porque a propria chamada que busca os
 * dados conta como a rede ociosa logo depois. Sem esperar a estabilizar,
 * um estado vazio transitorio virava conclusao errada.
 *
 * Poll com timeout, nao uma pausa fixa -- mas exige DUAS leituras iguais
 * seguidas, nao uma: um unico par igual pode ser coincidencia (a mudanca
 * podia estar acontecendo bem entre dois polls, como um teste proprio
 * revelou). Duas seguidas reduz bastante essa chance, ao custo de um
 * pouco mais de espera.
 */
export interface ConteudoEstavel {
  html: string;
  /**
   * Falso quando o tempo esgotou sem confirmar estabilidade -- quem usa o
   * HTML nesse caso nao deve concluir "vazio de verdade" a partir dele, so
   * "nao verificado, tempo esgotado esperando a pagina carregar" (nenhuma
   * quantidade finita de leituras prova que nada vai mudar depois; isto so
   * reduz a chance de pegar um estado transitorio, nao elimina).
   */
  estavel: boolean;
}

/**
 * Alguma linha de tabela com dados de verdade (2 ou mais células não vazias)?
 * Achado real (Macajuba, 30/11/2026): a seção de PPA tem a tabela dos planos
 * e, na mesma página, outra tabela vazia com "Nenhum registro encontrado".
 */
function temLinhaDeDados(html: string): boolean {
  for (const linha of html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? []) {
    const celulas = [...linha.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].filter(
      (m) => m[1]!.replace(/<[^>]+>/g, "").trim() !== "",
    );
    if (celulas.length >= 2) return true;
  }
  return false;
}

function estadoPermiteConclusao(html: string): boolean {
  const texto = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  // O texto de estado vazio só segura a conclusão quando não há nenhuma linha
  // de dados: é o "Nenhum dado cadastrado" momentâneo da SAI, antes do XHR.
  const estadoVazio =
    /nenhum\s+(?:dado|registro|documento)s?\s+(?:cadastrado|encontrado|dispon[ií]vel)/i.test(
      texto,
    ) && !temLinhaDeDados(html);
  const carregamentoConcluido =
    /(?:aria-busy\s*=\s*["']false|data-(?:loaded|carregado)\s*=\s*["']true|data-state\s*=\s*["']complete)/i.test(
      html,
    );
  return !estadoVazio || carregamentoConcluido;
}

export async function aguardarHtmlEstavel(
  ler: () => Promise<string>,
  aguardar: (intervaloMs: number) => Promise<void>,
  timeoutMs = ESTABILIDADE_TIMEOUT_MS,
): Promise<ConteudoEstavel> {
  let anterior = await ler().catch(() => "");
  let repeticoes = 0;
  const inicio = Date.now();

  while (Date.now() - inicio < timeoutMs) {
    await aguardar(ESTABILIDADE_INTERVALO_MS);
    const atual = await ler().catch(() => anterior);

    if (atual === anterior && estadoPermiteConclusao(atual)) {
      repeticoes++;
      if (repeticoes >= ESTABILIDADE_REPETICOES_MINIMAS) {
        return { html: atual, estavel: true };
      }
    } else {
      repeticoes = 0;
      anterior = atual;
    }
  }

  return { html: anterior, estavel: false };
}

async function aguardarConteudoEstavel(pagina: Page): Promise<ConteudoEstavel> {
  return aguardarHtmlEstavel(
    () => pagina.content(),
    (intervalo) => pagina.waitForTimeout(intervalo),
  );
}

/**
 * Tabela DataTables paginada por botão ("Mostrando de 1 até 15 de 106
 * registros"): pede todos os registros pela API da própria biblioteca
 * (`page.len(-1).draw()`), que a página já carrega. Erro real da 2ª rodada do
 * lote de 30/11/2026 (Macajuba): só os 15 primeiros registros eram lidos. Quem
 * usa o HTML confere de novo a contagem (`tabelasIncompletas`); se ainda não
 * chegou ao total, a conclusão negativa vira "não verificado".
 */
async function ampliarTabelasPaginadas(pagina: Page): Promise<boolean> {
  return pagina
    .evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const $ = (globalThis as any).jQuery;
      if (!$?.fn?.dataTable) return false;
      let ampliou = false;
      $("table").each((_: number, tabela: unknown) => {
        if (!$.fn.dataTable.isDataTable(tabela)) return;
        const api = $(tabela).DataTable();
        const info = api.page.info();
        if (info.recordsDisplay > info.end - info.start) {
          api.page.len(-1).draw();
          ampliou = true;
        }
      });
      return ampliou;
    })
    .catch(() => false);
}

const SELETOR_CANDIDATOS_MENU = 'button:not([type="submit"]), [role="button"]:not([type="submit"])';
const REGEX_TEXTO_MENU = /^menu$/i;
const REGEX_CLASSE_OU_ARIA_MENU = /menu-toggle|navbar-toggler|hamburger|sidebar-toggle/i;
const MAX_TOGGLES_POR_PAGINA = 2;

/**
 * Procura e clica um numero limitado de botoes que parecem abrir um menu de
 * navegacao (texto exatamente "menu", ou classe/aria-label com um nome
 * conhecido de alternador de menu), fora de qualquer `<form>` -- nunca
 * envia formulario. Achado real: em Aiquara (SAI), SIC, Ouvidoria, RREO,
 * RGF e o encarregado de LGPD so aparecem no HTML depois de clicar no botao
 * "menu" da barra lateral; sem isso, esses links simplesmente nao existem
 * no DOM capturado. Generico (nao depende de nada especifico de Aiquara):
 * se nao achar um botao assim, nao faz nada.
 */
async function tentarExpandirMenu(pagina: Page): Promise<boolean> {
  let cliques = 0;

  try {
    const candidatos = pagina.locator(SELETOR_CANDIDATOS_MENU);
    const total = Math.min(await candidatos.count(), MAX_TOGGLES_POR_PAGINA * 20);

    for (let i = 0; i < total && cliques < MAX_TOGGLES_POR_PAGINA; i++) {
      const elemento = candidatos.nth(i);
      const [texto, classe, ariaLabel, dentroDeForm] = await Promise.all([
        elemento.textContent().catch(() => null),
        elemento.getAttribute("class").catch(() => null),
        elemento.getAttribute("aria-label").catch(() => null),
        elemento.evaluate((el) => el.closest("form") !== null).catch(() => true),
      ]);

      if (dentroDeForm) continue;

      const pareceToggleDeMenu =
        REGEX_TEXTO_MENU.test((texto ?? "").trim()) ||
        REGEX_CLASSE_OU_ARIA_MENU.test(classe ?? "") ||
        REGEX_CLASSE_OU_ARIA_MENU.test(ariaLabel ?? "");

      if (!pareceToggleDeMenu) continue;

      const clicou = await elemento
        .click({ timeout: 2000 })
        .then(() => true)
        .catch(() => false);
      if (clicou) {
        cliques++;
      }
    }
  } catch {
    // Pagina sem esse padrao de menu, ou alguma interacao falhou: segue
    // com o HTML que ja tem, sem quebrar a coleta por isso.
  }

  return cliques > 0;
}

/**
 * Botão "Próximo" de uma listagem paginada no próprio navegador (sem
 * mudar de URL). Achado real: na SAI (Piatã, Aiquara) a listagem de RREO
 * usa ngx-pagination com 10 linhas por página -- só a primeira página vinha
 * no HTML, e a série histórica e o 6º bimestre ficavam de fora.
 */
export const SELETOR_PROXIMA_PAGINA = "ul.ngx-pagination li.pagination-next:not(.disabled) a";
const MAX_PAGINAS_LISTAGEM = 15;

/**
 * Clique pelo próprio elemento, não pelo mouse simulado: achado real -- na
 * SAI, com o menu lateral aberto, o Playwright espera até o timeout o
 * "Próximo" ficar "estável e visível". Só clica em botão ou em link sem
 * href externo (o ngx-pagination e o "Visualizar arquivo" agem por
 * script), para nunca navegar para fora nem enviar formulário.
 */
async function clicarSemNavegar(elemento: Locator): Promise<boolean> {
  return elemento
    .evaluate((el) => {
      if (el.closest("form")) return false;
      const href = el.getAttribute("href");
      if (href && !/^(#|javascript:)/i.test(href)) return false;
      const clicavel = el as unknown as { click?: () => void };
      if (typeof clicavel.click !== "function") return false;
      clicavel.click();
      return true;
    })
    .catch(() => false);
}

/**
 * Percorre as páginas seguintes de uma listagem paginada e devolve o HTML
 * das tabelas de cada uma (não a página inteira, para não repetir menu e
 * rodapé). Espera o intervalo mínimo entre cliques -- cada página dispara
 * uma requisição ao mesmo servidor. Sem paginação reconhecida, não faz nada.
 */
async function coletarPaginasSeguintes(
  pagina: Page,
): Promise<{ tabelas: string[]; estavel: boolean }> {
  const tabelas: string[] = [];
  let estavel = true;

  for (let n = 2; n <= MAX_PAGINAS_LISTAGEM + 1; n++) {
    const proximo = pagina.locator(SELETOR_PROXIMA_PAGINA).first();
    if ((await proximo.count().catch(() => 0)) === 0) break;
    if (n > MAX_PAGINAS_LISTAGEM) {
      // Ainda havia páginas: a listagem lida está incompleta.
      estavel = false;
      break;
    }

    await pagina.waitForTimeout(INTERVALO_MINIMO_MS);
    if (!(await clicarSemNavegar(proximo))) {
      estavel = false;
      break;
    }

    const conteudo = await aguardarConteudoEstavel(pagina);
    estavel &&= conteudo.estavel;
    const htmlTabelas = await pagina
      .locator("table")
      .evaluateAll((els) => els.map((el) => el.outerHTML).join("\n"))
      .catch(() => "");
    if (tabelas.some((t) => t.endsWith(`\n${htmlTabelas}`))) {
      // O clique não trocou o conteúdo: para, sem repetir linhas.
      estavel = false;
      break;
    }
    tabelas.push(`<!-- página ${n} da listagem -->\n${htmlTabelas}`);
  }

  return { tabelas, estavel };
}

export interface PaginaColetada {
  /** URL final, depois de redirecionamentos -- base certa para resolver links relativos. */
  url: string;
  urlSolicitada: string;
  statusHttp: number | null;
  tempoRespostaMs: number;
  html: string;
  /** Falso quando o conteudo nao foi confirmado estavel (tempo esgotado). */
  conteudoEstavel: boolean;
  dominiosRequisicoes: string[];
  coletadoEm: string;
}

export interface ArquivoBaixado {
  url: string;
  urlFinal: string;
  /** null quando não houve resposta (timeout, DNS, conexão recusada). */
  statusHttp: number | null;
  contentType: string | null;
  /** null quando não houve resposta, a resposta foi erro ou passou do tamanho máximo. */
  bytes: Uint8Array | null;
  /** Motivo legível quando `bytes` é null. */
  motivo?: string;
  coletadoEm: string;
}

/**
 * Uma linha de tabela que só revela o link do arquivo ao clicar num botão
 * (achado real: "Visualizar arquivo" da SAI abre um modal com pdf.js, e só
 * então o PDF é requisitado). A linha é achada pelo texto exato de células
 * com `data-title`, nunca pela posição na tabela.
 */
export interface CapturaPorClique {
  /** data-title da célula → texto esperado (sem diferenciar maiúsculas; espaços nas pontas ignorados). */
  celulas: Record<string, string>;
  textoBotao: RegExp;
  /** Requisição que revela o arquivo; é bloqueada (não baixa nada) e só a URL é guardada. */
  requisicao: RegExp;
}

export interface ResultadoCapturaPorClique {
  url: string | null;
  /** Motivo legível quando `url` é null. */
  motivo?: string;
  coletadoEm: string;
}

export interface Coletor {
  visitarPagina(url: string, opcoes: { semCache: boolean }): Promise<PaginaColetada>;
  verificarStatusLinks(urls: string[], opcoes: { semCache: boolean }): Promise<StatusLink[]>;
  /** GET simples (sem renderizar), para PDFs. Mesmo limitador e cache da coleta. */
  baixarArquivo(url: string, opcoes: { semCache: boolean }): Promise<ArquivoBaixado>;
  /** Abre a página, acha a linha (percorrendo a paginação), clica no botão e captura a URL pedida. */
  capturarUrlAoClicar(
    urlPagina: string,
    captura: CapturaPorClique,
    opcoes: { semCache: boolean },
  ): Promise<ResultadoCapturaPorClique>;
  /**
   * Captura de tela da página inteira em PNG (passo 6.4), depois de o
   * conteúdo estabilizar. Mesmo limitador por domínio e user-agent da coleta.
   */
  capturarTela(url: string, destino: string): Promise<{ ok: boolean; motivo?: string }>;
  encerrar(): Promise<void>;
}

const TIMEOUT_CAPTURA_MS = 10_000;

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Linhas da página atual com todas as células pedidas, com o texto exato. */
function localizarLinha(pagina: Page, celulas: Record<string, string>): Locator {
  let linhas = pagina.locator("tr");
  for (const [titulo, texto] of Object.entries(celulas)) {
    linhas = linhas.filter({
      has: pagina.locator(`td[data-title="${titulo.replace(/"/g, '\\"')}"]`, {
        hasText: new RegExp(`^\\s*${escaparRegex(texto.trim()).replace(/\s+/g, "\\s+")}\\s*$`, "i"),
      }),
    });
  }
  return linhas;
}

const TIMEOUT_DOWNLOAD_MS = 60_000;
/** Teto por arquivo: um RREO real tem de 1 a 10 MB; acima disso, não baixa. */
const TAMANHO_MAXIMO_ARQUIVO_BYTES = 40 * 1024 * 1024;

function dataAtualIso(): string {
  return new Date().toISOString();
}

/**
 * Cria um coletor com um unico browser/contexto Playwright, cache em disco
 * e limite de 1 requisicao por vez por dominio (CLAUDE.md regra 8). As
 * sub-requisicoes que o Chromium dispara sozinho ao renderizar a pagina
 * (CSS, fontes, scripts de terceiros) nao passam pelo limitador -- so a
 * navegacao em si e os GETs explicitos de `verificarStatusLinks`. Para uma
 * prefeitura por vez isso nao e problema; antes do modo `--lote` (passo 6),
 * que crawleia muitas prefeituras, essas sub-requisicoes tambem devem
 * respeitar o limite por dominio.
 *
 * Nao tem teste automatizado: depende de rede e de um browser real, o que
 * violaria "testes passam sem rede" (spec M1 secao 5) -- e verificado
 * manualmente, rodando `pnpm dev` contra as prefeituras do piloto.
 */
export async function criarColetor(diretorioCache: string): Promise<Coletor> {
  const browser: Browser = await chromium.launch({ headless: true });
  const contexto: BrowserContext = await browser.newContext({ userAgent: USER_AGENT });
  const limitador = new LimitadorPorDominio(INTERVALO_MINIMO_MS);
  const cachePaginas = new CacheEmDisco(`${diretorioCache}/paginas`);
  const cacheLinks = new CacheEmDisco(`${diretorioCache}/links`);

  async function visitarPagina(
    url: string,
    opcoes: { semCache: boolean },
  ): Promise<PaginaColetada> {
    if (!opcoes.semCache) {
      const emCache = cachePaginas.ler<PaginaColetada>(url);
      if (emCache) {
        return emCache.dados;
      }
    }

    return limitador.executar(url, async () => {
      const pagina = await contexto.newPage();
      const dominios = new Set<string>();
      pagina.on("request", (requisicao) => {
        try {
          dominios.add(new URL(requisicao.url()).hostname);
        } catch {
          // URL de requisicao invalida (ex.: data:): ignorar.
        }
      });

      const inicio = Date.now();
      const statusHttp = await pagina
        .goto(url, { waitUntil: "networkidle", timeout: TIMEOUT_NAVEGACAO_MS })
        .then((resposta) => resposta?.status() ?? null)
        .catch(() => null);
      const tempoRespostaMs = Date.now() - inicio;

      let conteudo = await aguardarConteudoEstavel(pagina);
      const expandiu = await tentarExpandirMenu(pagina);
      if (expandiu) {
        conteudo = await aguardarConteudoEstavel(pagina);
      }
      if (tabelasIncompletas(conteudo.html).length > 0 && (await ampliarTabelasPaginadas(pagina))) {
        // A tabela server-side (Macajuba) leva ~1,5 s para trazer os registros:
        // espera a contagem chegar ao total antes de reler.
        const inicioAmpliacao = Date.now();
        while (Date.now() - inicioAmpliacao < TIMEOUT_AMPLIACAO_MS) {
          await pagina.waitForTimeout(ESTABILIDADE_INTERVALO_MS);
          const html = await pagina.content().catch(() => "");
          if (tabelasIncompletas(html).length === 0) break;
        }
        conteudo = await aguardarConteudoEstavel(pagina);
      }
      const seguintes = await coletarPaginasSeguintes(pagina);
      if (seguintes.tabelas.length > 0) {
        conteudo = {
          html: `${conteudo.html}\n${seguintes.tabelas.join("\n")}`,
          estavel: conteudo.estavel && seguintes.estavel,
        };
      }

      const urlFinal = pagina.url();
      await pagina.close();

      const coletadoEm = dataAtualIso();
      const resultado: PaginaColetada = {
        url: urlFinal || url,
        urlSolicitada: url,
        statusHttp,
        tempoRespostaMs,
        html: conteudo.html,
        conteudoEstavel: conteudo.estavel,
        dominiosRequisicoes: [...dominios],
        coletadoEm,
      };
      cachePaginas.gravar(url, resultado, coletadoEm);
      return resultado;
    });
  }

  async function verificarStatusLinks(
    urls: string[],
    opcoes: { semCache: boolean },
  ): Promise<StatusLink[]> {
    const resultados: StatusLink[] = [];

    for (const url of urls) {
      if (!opcoes.semCache) {
        const emCache = cacheLinks.ler<StatusLink>(url);
        if (emCache) {
          resultados.push(emCache.dados);
          continue;
        }
      }

      const coletadoEm = dataAtualIso();
      const status: StatusLink = await limitador.executar(url, async () => {
        try {
          const resposta = await contexto.request.get(url, { timeout: TIMEOUT_REQUISICAO_MS });
          return {
            url,
            tipo: "respondeu" as const,
            statusHttp: resposta.status(),
            urlFinal: resposta.url(),
            coletadoEm,
          };
        } catch {
          return { url, tipo: "falha_coleta" as const, coletadoEm };
        }
      });

      cacheLinks.gravar(url, status, coletadoEm);
      resultados.push(status);
    }

    return resultados;
  }

  const cacheArquivos = new CacheEmDisco(`${diretorioCache}/arquivos`);

  async function baixarArquivo(
    url: string,
    opcoes: { semCache: boolean },
  ): Promise<ArquivoBaixado> {
    if (!opcoes.semCache) {
      const emCache = cacheArquivos.ler<Omit<ArquivoBaixado, "bytes">>(url);
      if (emCache) {
        const bytes = cacheArquivos.lerBytes(url);
        // Metadado sem os bytes (só um erro foi gravado) também vale como cache.
        return { ...emCache.dados, bytes };
      }
    }

    const coletadoEm = dataAtualIso();
    const resultado: ArquivoBaixado = await limitador.executar(url, async () => {
      try {
        const resposta = await contexto.request.get(url, {
          timeout: TIMEOUT_DOWNLOAD_MS,
          maxRedirects: 5,
        });
        const base = {
          url,
          urlFinal: resposta.url(),
          statusHttp: resposta.status(),
          contentType: resposta.headers()["content-type"] ?? null,
          coletadoEm,
        };
        if (!resposta.ok()) {
          return { ...base, bytes: null, motivo: `retornou HTTP ${resposta.status()}` };
        }
        const tamanhoDeclarado = Number(resposta.headers()["content-length"] ?? 0);
        if (tamanhoDeclarado > TAMANHO_MAXIMO_ARQUIVO_BYTES) {
          return {
            ...base,
            bytes: null,
            motivo: `arquivo de ${tamanhoDeclarado} bytes, acima do limite`,
          };
        }
        const corpo = await resposta.body();
        if (corpo.length > TAMANHO_MAXIMO_ARQUIVO_BYTES) {
          return {
            ...base,
            bytes: null,
            motivo: `arquivo de ${corpo.length} bytes, acima do limite`,
          };
        }
        return { ...base, bytes: new Uint8Array(corpo) };
      } catch {
        return {
          url,
          urlFinal: url,
          statusHttp: null,
          contentType: null,
          bytes: null,
          motivo: "sem resposta na coleta",
          coletadoEm,
        };
      }
    });

    // Falha de rede não vai para o cache: na próxima rodada, tenta de novo.
    if (resultado.statusHttp !== null) {
      const { bytes, ...metadados } = resultado;
      cacheArquivos.gravar(url, metadados, coletadoEm);
      if (bytes) cacheArquivos.gravarBytes(url, bytes);
    }
    return resultado;
  }

  const cacheCliques = new CacheEmDisco(`${diretorioCache}/cliques`);

  async function capturarUrlAoClicar(
    urlPagina: string,
    captura: CapturaPorClique,
    opcoes: { semCache: boolean },
  ): Promise<ResultadoCapturaPorClique> {
    const chave = `${urlPagina}#clique=${JSON.stringify(captura.celulas)}`;
    if (!opcoes.semCache) {
      const emCache = cacheCliques.ler<ResultadoCapturaPorClique>(chave);
      if (emCache?.dados.url) return emCache.dados;
    }

    const resultado = await limitador.executar(urlPagina, async () => {
      const coletadoEm = dataAtualIso();
      const pagina = await contexto.newPage();
      const capturadas: string[] = [];
      await pagina.route(captura.requisicao, (rota) => {
        capturadas.push(rota.request().url());
        return rota.abort();
      });

      try {
        const status = await pagina
          .goto(urlPagina, { waitUntil: "networkidle", timeout: TIMEOUT_NAVEGACAO_MS })
          .then((resposta) => resposta?.status() ?? null)
          .catch(() => null);
        if (status === null || status >= 400) {
          return {
            url: null,
            motivo:
              status === null ? "a listagem não respondeu" : `a listagem retornou HTTP ${status}`,
            coletadoEm,
          };
        }
        await aguardarConteudoEstavel(pagina);

        for (let n = 1; n <= MAX_PAGINAS_LISTAGEM; n++) {
          const linha = localizarLinha(pagina, captura.celulas).first();
          if ((await linha.count().catch(() => 0)) > 0) {
            const botao = linha
              .locator("button, a, [role='button']")
              .filter({ hasText: captura.textoBotao })
              .first();
            if (!(await clicarSemNavegar(botao))) {
              return { url: null, motivo: "o botão da linha não pôde ser clicado", coletadoEm };
            }
            const inicio = Date.now();
            while (capturadas.length === 0 && Date.now() - inicio < TIMEOUT_CAPTURA_MS) {
              await pagina.waitForTimeout(250);
            }
            return capturadas[0]
              ? { url: capturadas[0], coletadoEm }
              : { url: null, motivo: "o clique não pediu nenhum arquivo", coletadoEm };
          }

          const proximo = pagina.locator(SELETOR_PROXIMA_PAGINA).first();
          if ((await proximo.count().catch(() => 0)) === 0) break;
          await pagina.waitForTimeout(INTERVALO_MINIMO_MS);
          if (!(await clicarSemNavegar(proximo))) break;
          await aguardarConteudoEstavel(pagina);
        }

        return { url: null, motivo: "a linha não foi encontrada na listagem", coletadoEm };
      } finally {
        await pagina.close();
      }
    });

    if (resultado.url) cacheCliques.gravar(chave, resultado, resultado.coletadoEm);
    return resultado;
  }

  async function capturarTela(
    url: string,
    destino: string,
  ): Promise<{ ok: boolean; motivo?: string }> {
    return limitador.executar(url, async () => {
      const pagina = await contexto.newPage();
      try {
        const resposta = await pagina
          .goto(url, { waitUntil: "networkidle", timeout: TIMEOUT_NAVEGACAO_MS })
          .catch(() => null);
        if (!resposta) return { ok: false, motivo: "a página não respondeu na captura" };
        await aguardarConteudoEstavel(pagina);
        mkdirSync(dirname(destino), { recursive: true });
        await pagina.screenshot({ path: destino, fullPage: true });
        return { ok: true };
      } catch (erro) {
        return {
          ok: false,
          motivo: `falha na captura: ${erro instanceof Error ? erro.message.split("\n")[0] : String(erro)}`,
        };
      } finally {
        await pagina.close().catch(() => {});
      }
    });
  }

  async function encerrar(): Promise<void> {
    await contexto.close();
    await browser.close();
  }

  return {
    visitarPagina,
    verificarStatusLinks,
    baixarArquivo,
    capturarUrlAoClicar,
    capturarTela,
    encerrar,
  };
}
