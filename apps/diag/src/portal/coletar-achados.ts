import { readFileSync } from "node:fs";
import { join } from "node:path";
import { criarColetor, type PaginaColetada } from "../rede/coletar.ts";
import { REPO_ROOT } from "../util/repo-root.ts";
import type { Evidencia } from "./evidencia.ts";
import { extrairLinks } from "./html.ts";
import { encontrarLinksTransparencia } from "./menu-transparencia.ts";
import { classificarPaginasChave, resolverPaginasChave } from "./paginas-chave.ts";
import { carregarPlataformas } from "./plataformas.ts";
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
    const evidenciaPlataforma = verificarPlataforma(
      pagina.dominiosRequisicoes,
      pagina.html,
      regrasPlataforma,
      pagina.url,
      pagina.coletadoEm,
    );

    const links = extrairLinks(pagina.html);
    const linksTransparencia = encontrarLinksTransparencia(links, pagina.url);
    const statusLinksTransparencia = await coletor.verificarStatusLinks(linksTransparencia, opcoes);
    const evidenciaMenu = verificarLinksMenu(
      statusLinksTransparencia,
      pagina.url,
      pagina.coletadoEm,
    );

    const paginasChave = resolverPaginasChave(classificarPaginasChave(links), pagina.url);
    const evidenciasPaginasChave = verificarPaginasChave(
      paginasChave,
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
