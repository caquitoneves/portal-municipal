import { chromium, type Browser, type BrowserContext } from "playwright";
import { CacheEmDisco } from "./cache.ts";
import { LimitadorPorDominio } from "./limitador.ts";

/**
 * TODO(fundador): falta o contato real. CLAUDE.md regra 8 exige um
 * user-agent identificado -- troque "+contato-pendente" por um e-mail ou
 * URL antes de rodar isto contra portais de verdade.
 */
export const USER_AGENT = "MencerDiag/0.1 (+contato-pendente)";

const INTERVALO_MINIMO_MS = 1000;
const TIMEOUT_NAVEGACAO_MS = 30_000;
const TIMEOUT_REQUISICAO_MS = 15_000;

export interface PaginaColetada {
  url: string;
  statusHttp: number | null;
  tempoRespostaMs: number;
  html: string;
  dominiosRequisicoes: string[];
  coletadoEm: string;
}

export interface StatusLinkColetado {
  url: string;
  statusHttp: number | null;
}

export interface Coletor {
  visitarPagina(url: string, opcoes: { semCache: boolean }): Promise<PaginaColetada>;
  verificarStatusLinks(
    urls: string[],
    opcoes: { semCache: boolean },
  ): Promise<StatusLinkColetado[]>;
  encerrar(): Promise<void>;
}

function dataAtualIso(): string {
  return new Date().toISOString();
}

/**
 * Cria um coletor com um unico browser/contexto Playwright, cache em disco
 * e limite de 1 requisicao por vez por dominio (CLAUDE.md regra 8). Nao tem
 * teste automatizado: depende de rede e de um browser real, o que violaria
 * "testes passam sem rede" (spec M1 secao 5) -- e verificado manualmente,
 * rodando `pnpm dev` contra as prefeituras do piloto.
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
      const html = await pagina.content().catch(() => "");
      await pagina.close();

      const coletadoEm = dataAtualIso();
      const resultado: PaginaColetada = {
        url,
        statusHttp,
        tempoRespostaMs,
        html,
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
  ): Promise<StatusLinkColetado[]> {
    const resultados: StatusLinkColetado[] = [];

    for (const url of urls) {
      if (!opcoes.semCache) {
        const emCache = cacheLinks.ler<{ statusHttp: number | null }>(url);
        if (emCache) {
          resultados.push({ url, statusHttp: emCache.dados.statusHttp });
          continue;
        }
      }

      const statusHttp = await limitador.executar(url, async () => {
        try {
          const resposta = await contexto.request.get(url, { timeout: TIMEOUT_REQUISICAO_MS });
          return resposta.status();
        } catch {
          return null;
        }
      });

      cacheLinks.gravar(url, { statusHttp }, dataAtualIso());
      resultados.push({ url, statusHttp });
    }

    return resultados;
  }

  async function encerrar(): Promise<void> {
    await contexto.close();
    await browser.close();
  }

  return { visitarPagina, verificarStatusLinks, encerrar };
}
