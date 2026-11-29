import { readFileSync } from "node:fs";
import { join } from "node:path";
import { criarColetor, type PaginaColetada } from "../rede/coletar.ts";
import { REPO_ROOT } from "../util/repo-root.ts";
import type { Evidencia } from "./evidencia.ts";
import { extrairLinks } from "./html.ts";
import { encontrarLinksTransparencia } from "./menu-transparencia.ts";
import {
  classificarPaginasChave,
  resolverPaginasChave,
  type ChavePaginaChave,
} from "./paginas-chave.ts";
import { carregarPlataformas, identificarSinaisPlataforma } from "./plataformas.ts";
import type { StatusLink } from "./verificacoes.ts";
import {
  verificarLinksMenu,
  verificarPaginasChave,
  verificarPlataforma,
  verificarSite,
} from "./verificacoes.ts";

export interface ResultadoColeta {
  pagina: PaginaColetada;
  evidencias: Evidencia[];
}

/**
 * Roda as verificacoes do passo 3 (site, plataforma, links do menu de
 * transparencia, paginas-chave) contra o portal real, via Playwright.
 * Sem teste automatizado (ver `rede/coletar.ts`) -- verificado manualmente
 * contra as prefeituras do piloto.
 */
export async function coletarAchados(
  urlPortal: string,
  opcoes: { semCache: boolean },
): Promise<ResultadoColeta> {
  const coletor = await criarColetor(join(REPO_ROOT, ".cache"));

  try {
    const pagina = await coletor.visitarPagina(urlPortal, opcoes);
    const evidenciaSite = verificarSite(pagina);

    const regrasPlataforma = carregarPlataformas(
      readFileSync(join(REPO_ROOT, "rules/plataformas.yaml"), "utf8"),
    );
    const sinaisPlataforma = identificarSinaisPlataforma(
      pagina.dominiosRequisicoes,
      pagina.html,
      regrasPlataforma,
      pagina.url,
    );
    const evidenciaPlataforma = verificarPlataforma(
      sinaisPlataforma,
      pagina.url,
      pagina.coletadoEm,
    );

    const links = extrairLinks(pagina.html);

    const linksTransparencia = encontrarLinksTransparencia(links, pagina.url);

    const paginasChave = resolverPaginasChave(classificarPaginasChave(links), pagina.url);
    const urlRepresentantePorCategoria = new Map<ChavePaginaChave, string>();
    for (const [chave, urls] of paginasChave) {
      if (urls[0]) {
        urlRepresentantePorCategoria.set(chave, urls[0]);
      }
    }

    // Uma unica verificacao por URL unica nesta execucao, mesmo que ela
    // apareca no menu de transparencia E como representante de uma
    // pagina-chave -- evita bater duas vezes no mesmo link (CLAUDE.md
    // regra 8) e evidencias contraditorias sobre a mesma URL no relatorio.
    const todasUrls = [
      ...new Set([...linksTransparencia, ...urlRepresentantePorCategoria.values()]),
    ];
    const statusPorUrl = new Map(
      (await coletor.verificarStatusLinks(todasUrls, opcoes)).map((s) => [s.url, s] as const),
    );

    const statusLinksTransparencia = linksTransparencia
      .map((url) => statusPorUrl.get(url))
      .filter((status): status is StatusLink => status !== undefined);
    const evidenciaMenu = verificarLinksMenu(
      statusLinksTransparencia,
      pagina.url,
      pagina.coletadoEm,
    );

    const statusPorCategoria = new Map<ChavePaginaChave, StatusLink>();
    for (const [chave, url] of urlRepresentantePorCategoria) {
      const status = statusPorUrl.get(url);
      if (status) {
        statusPorCategoria.set(chave, status);
      }
    }

    const evidenciasPaginasChave = verificarPaginasChave(
      statusPorCategoria,
      pagina.url,
      pagina.coletadoEm,
    );

    return {
      pagina,
      evidencias: [evidenciaSite, evidenciaPlataforma, evidenciaMenu, ...evidenciasPaginasChave],
    };
  } finally {
    await coletor.encerrar();
  }
}
