import { readFileSync } from "node:fs";
import { join } from "node:path";
import { criarColetor, type Coletor, type PaginaColetada } from "../rede/coletar.ts";
import { REPO_ROOT } from "../util/repo-root.ts";
import type { Evidencia } from "./evidencia.ts";
import {
  anoVigente,
  anosNasLinhasDoInstrumento,
  contemExercicioVigente,
  pareceErroSuave,
  type InstrumentoComExercicio,
} from "./exercicio-vigente.ts";
import { extrairLinks } from "./html.ts";
import { encontrarLinksTransparencia } from "./menu-transparencia.ts";
import {
  classificarPaginasChave,
  padroesDaCategoria,
  resolverPaginasChave,
  type CandidatoPaginaChave,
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

const INSTRUMENTOS_COM_EXERCICIO: InstrumentoComExercicio[] = ["ldo", "loa", "ppa"];

/**
 * Para LDO/LOA/PPA, caminha pelos candidatos em ordem de prioridade (texto
 * explicito do link primeiro) ate achar um que mostre o exercicio vigente.
 * Um link quebrado num candidato de prioridade mais alta nao reprova a
 * categoria se um candidato seguinte tiver o documento -- e por isso que
 * nao basta olhar so o primeiro link encontrado.
 */
export async function verificarInstrumentoVigente(
  coletor: Coletor,
  instrumento: InstrumentoComExercicio,
  candidatos: CandidatoPaginaChave[],
  opcoes: { semCache: boolean },
): Promise<Evidencia[]> {
  if (candidatos.length === 0) {
    return [];
  }

  const linksQuebrados: Evidencia[] = [];
  const anosPorCandidato: string[] = [];
  let inspecionouConteudo = false;
  let coletadoEmMaisRecente = "";

  for (const candidato of candidatos) {
    const pagina = await coletor.visitarPagina(candidato.url, opcoes);
    coletadoEmMaisRecente = pagina.coletadoEm;

    const erroSuave =
      pagina.statusHttp !== null &&
      pagina.statusHttp < 400 &&
      pareceErroSuave(pagina.url, pagina.html);

    if (pagina.statusHttp === null || pagina.statusHttp >= 400 || erroSuave) {
      linksQuebrados.push({
        item: `pagina:${instrumento}`,
        resultado: "nao_atende",
        url: candidato.url,
        coletadoEm: pagina.coletadoEm,
        trecho:
          pagina.statusHttp === null
            ? `link encontrado (via ${candidato.paginaOrigem}), mas a pagina nao respondeu`
            : erroSuave
              ? `link encontrado (via ${candidato.paginaOrigem}), mas a pagina leva a um erro 404 (rota ${pagina.url})`
              : `link encontrado (via ${candidato.paginaOrigem}), mas retornou HTTP ${pagina.statusHttp}`,
      });
      continue;
    }

    inspecionouConteudo = true;

    if (contemExercicioVigente(instrumento, pagina.html, padroesDaCategoria(instrumento))) {
      return [
        {
          item: `${instrumento}:exercicio_vigente`,
          resultado: "atende",
          url: pagina.url,
          coletadoEm: pagina.coletadoEm,
          trecho: `exercício ${anoVigente()} encontrado na listagem`,
        },
        ...linksQuebrados,
      ];
    }

    const anos = anosNasLinhasDoInstrumento(pagina.html, padroesDaCategoria(instrumento));
    anosPorCandidato.push(`${pagina.url} (${anos.length > 0 ? anos.join(", ") : "nenhum ano"})`);
  }

  return [
    {
      item: `${instrumento}:exercicio_vigente`,
      resultado: inspecionouConteudo ? "nao_atende" : "nao_verificado",
      url: candidatos[0]!.url,
      coletadoEm: coletadoEmMaisRecente,
      trecho: inspecionouConteudo
        ? `exercício ${anoVigente()} não localizado; exercícios encontrados: ${anosPorCandidato.join("; ")}`
        : `nenhum dos ${candidatos.length} candidato(s) pôde ser lido (link quebrado ou falha na coleta)`,
    },
    ...linksQuebrados,
  ];
}

/**
 * Roda as verificacoes do passo 3/4 (site, plataforma, links do menu de
 * transparencia, paginas-chave, exercicio vigente de LDO/LOA/PPA) contra o
 * portal real, via Playwright. Sem teste automatizado (ver `rede/coletor.ts`)
 * -- verificado manualmente contra as prefeituras do piloto.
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

    const links = extrairLinks(pagina.html);
    const linksTransparencia = encontrarLinksTransparencia(links, pagina.url);

    // Alem da homepage, visita a pagina principal do Portal da Transparencia
    // (se for distinta) -- muitos municipios so colocam um link generico de
    // "Transparencia" na homepage, e os links de LDO/LOA/PPA so aparecem
    // dentro desse portal, nao na homepage em si.
    const urlPortalTransparencia = linksTransparencia.find((url) => url !== pagina.url);
    let paginaTransparencia: PaginaColetada | null = null;
    if (urlPortalTransparencia) {
      paginaTransparencia = await coletor.visitarPagina(urlPortalTransparencia, opcoes);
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

    const encontradasHomepage = classificarPaginasChave(links, pagina.url);
    const encontradasTransparencia = paginaTransparencia
      ? classificarPaginasChave(extrairLinks(paginaTransparencia.html), paginaTransparencia.url)
      : [];
    const candidatosPorCategoria = resolverPaginasChave([
      ...encontradasHomepage,
      ...encontradasTransparencia,
    ]);

    // LDO/LOA/PPA ficam de fora do caminho generico abaixo: tem verificacao
    // propria (verificarInstrumentoVigente), que ja le o conteudo real via
    // navegacao completa -- repetir a checagem generica so por status HTTP
    // seria uma segunda requisicao redundante e menos precisa para esses 3.
    const urlRepresentantePorCategoria = new Map<ChavePaginaChave, string>();
    for (const [chave, candidatos] of candidatosPorCategoria) {
      if (INSTRUMENTOS_COM_EXERCICIO.includes(chave as InstrumentoComExercicio)) {
        continue;
      }
      if (candidatos[0]) {
        urlRepresentantePorCategoria.set(chave, candidatos[0].url);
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
        )),
      );
    }

    return {
      pagina,
      evidencias: [
        evidenciaSite,
        evidenciaPlataforma,
        evidenciaMenu,
        ...evidenciasPaginasChave,
        ...evidenciasExercicioVigente,
      ],
    };
  } finally {
    await coletor.encerrar();
  }
}
