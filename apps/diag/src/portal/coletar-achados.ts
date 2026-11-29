import { readFileSync } from "node:fs";
import { join } from "node:path";
import { criarColetor, type Coletor, type PaginaColetada } from "../rede/coletar.ts";
import { REPO_ROOT } from "../util/repo-root.ts";
import type { Evidencia } from "./evidencia.ts";
import {
  anoVigente,
  anosNasLinhasDoInstrumento,
  contemExercicioVigente,
  temListagemPertinente,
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
import { candidatosEntradaPortal } from "./portal-entrada.ts";
import {
  verificarLinksMenu,
  verificarPaginasChave,
  verificarPlataforma,
  verificarSite,
} from "./verificacoes.ts";
import {
  candidatoEstaQuebrado,
  filtrarCandidatosViaveis,
  visitarCandidatos,
  type ResultadoVisitaCandidatos,
} from "./visitar-candidatos.ts";

export interface ResultadoColeta {
  pagina: PaginaColetada;
  evidencias: Evidencia[];
}

const INSTRUMENTOS_COM_EXERCICIO: InstrumentoComExercicio[] = ["ldo", "loa", "ppa"];
const MAX_TENTATIVAS_PORTAL = 3;

/**
 * Para LDO/LOA/PPA, caminha pelos candidatos em ordem de prioridade (texto
 * explicito do link primeiro) ate achar uma listagem PERTINENTE (que de
 * fato fala desse instrumento) e confirmar se o exercicio vigente aparece
 * nela. Um link quebrado num candidato de prioridade mais alta nao reprova
 * a categoria se um candidato seguinte tiver o documento. Uma pagina
 * generica (sem nenhuma linha sobre o instrumento) nunca conta como
 * "exercicio ausente" -- so "nao verificado".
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

  const padroes = padroesDaCategoria(instrumento);
  const { viaveis, quebrados: quebradosNaFaseBarata } = await filtrarCandidatosViaveis(
    coletor,
    candidatos,
    opcoes,
  );

  const linksQuebrados: Evidencia[] = quebradosNaFaseBarata.map((q) => ({
    item: `pagina:${instrumento}`,
    resultado: "nao_atende",
    url: q.candidato.url,
    coletadoEm: q.pagina.coletadoEm,
    trecho: `link encontrado (via ${q.candidato.paginaOrigem}), mas ${q.motivo}`,
  }));
  const anosPorCandidatoPertinente: string[] = [];
  let encontrouListagemPertinente = false;
  let coletadoEmMaisRecente = "";

  for (const candidato of viaveis) {
    const pagina = await coletor.visitarPagina(candidato.url, opcoes);
    coletadoEmMaisRecente = pagina.coletadoEm;

    const { quebrado, motivo } = candidatoEstaQuebrado(pagina);
    if (quebrado) {
      linksQuebrados.push({
        item: `pagina:${instrumento}`,
        resultado: "nao_atende",
        url: candidato.url,
        coletadoEm: pagina.coletadoEm,
        trecho: `link encontrado (via ${candidato.paginaOrigem}), mas ${motivo}`,
      });
      continue;
    }

    if (!temListagemPertinente(pagina.html, padroes)) {
      // Pagina generica: respondeu bem, mas nenhuma linha fala desse
      // instrumento. Tenta o proximo candidato, sem contar esta como
      // uma inspecao de conteudo valida.
      continue;
    }

    encontrouListagemPertinente = true;

    if (contemExercicioVigente(instrumento, pagina.html, padroes)) {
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

    const anos = anosNasLinhasDoInstrumento(pagina.html, padroes);
    anosPorCandidatoPertinente.push(
      `${pagina.url} (${anos.length > 0 ? anos.join(", ") : "nenhum ano"})`,
    );
  }

  return [
    {
      item: `${instrumento}:exercicio_vigente`,
      resultado: encontrouListagemPertinente ? "nao_atende" : "nao_verificado",
      url: candidatos[0]!.url,
      coletadoEm: coletadoEmMaisRecente,
      trecho: encontrouListagemPertinente
        ? `exercício ${anoVigente()} não localizado; exercícios encontrados: ${anosPorCandidatoPertinente.join("; ")}`
        : `nenhuma listagem de ${instrumento.toUpperCase()} pertinente foi confirmada (pagina generica, link quebrado ou falha na coleta)`,
    },
    ...linksQuebrados,
  ];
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
 * Roda as verificacoes do passo 3/4 (site, plataforma, links do menu de
 * transparencia, paginas-chave, exercicio vigente de LDO/LOA/PPA) contra o
 * portal real, via Playwright. Sem teste automatizado (ver `rede/coletar.ts`)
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

    // Alem da homepage (cujo menu ja e expandido dentro de `visitarPagina`),
    // visita a pagina principal do Portal da Transparencia quando ela for
    // do mesmo orgao -- muitos municipios so tem o link de LDO/LOA/PPA
    // dentro dela, nao na homepage.
    const paginaTransparencia = await visitarPortalTransparencia(
      coletor,
      candidatosEntradaPortal(linksTransparencia, pagina.url),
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

    const encontradasHomepage = classificarPaginasChave(links, pagina.url);
    const encontradasTransparencia = paginaTransparencia
      ? classificarPaginasChave(extrairLinks(paginaTransparencia.html), paginaTransparencia.url)
      : [];
    const candidatosPorCategoria = resolverPaginasChave([
      ...encontradasHomepage,
      ...encontradasTransparencia,
    ]);

    // Links do menu de transparencia: checagem leve (so status), separada
    // dos candidatos a pagina-chave (que levam navegacao completa, para
    // poder detectar 404 suave e conteudo).
    const statusLinksTransparencia = await coletor.verificarStatusLinks(linksTransparencia, opcoes);
    const evidenciaMenu = verificarLinksMenu(
      statusLinksTransparencia,
      pagina.url,
      pagina.coletadoEm,
    );

    // Para TODAS as categorias (nao so LDO/LOA/PPA), caminha pelos
    // candidatos em ordem de prioridade em vez de travar no primeiro
    // achado no HTML -- um 404 num candidato nao impede a verificacao de
    // outro candidato plausivel da mesma categoria.
    const resultadosPorCategoria = new Map<ChavePaginaChave, ResultadoVisitaCandidatos>();
    for (const [chave, candidatos] of candidatosPorCategoria) {
      resultadosPorCategoria.set(chave, await visitarCandidatos(coletor, candidatos, opcoes));
    }

    const evidenciasPaginasChave = verificarPaginasChave(
      resultadosPorCategoria,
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
