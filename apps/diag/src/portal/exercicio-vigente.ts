export type InstrumentoComExercicio = "ldo" | "loa" | "ppa";

const PADROES_URL_ERRO = [
  /\/erro\/404\b/i,
  /\/404\b/i,
  /\/pagina-nao-encontrada\b/i,
  /\/not-found\b/i,
];
const PADROES_TEXTO_ERRO = [/p[aá]gina\s+n[aã]o\s+encontrada/i, /erro\s+404/i, /^\s*404\s*$/];

/**
 * Detecta um "404 suave": a navegacao deu HTTP 200 (o servidor sempre
 * responde 200 porque e uma SPA que roteia no cliente), mas o roteador da
 * SPA levou para uma pagina de erro -- achado real: em Ibitiara (SAI), o
 * link de LDO/LOA leva a `/erro/404`, HTTP 200, e sem isso o conteudo vazio
 * dessa pagina de erro seria lido como "documento nao encontrado" (parece
 * com a conclusao certa por acidente) em vez de "link quebrado" (a causa
 * real). Confere a URL final e, como reforco, um titulo de pagina tipico
 * de erro.
 */
export function pareceErroSuave(urlFinal: string, html: string): boolean {
  if (PADROES_URL_ERRO.some((padrao) => padrao.test(urlFinal))) {
    return true;
  }
  const tituloMatch = /<title>([^<]*)<\/title>/i.exec(html);
  const titulo = tituloMatch?.[1] ?? "";
  return PADROES_TEXTO_ERRO.some((padrao) => padrao.test(titulo));
}

export function anoVigente(data: Date = new Date()): number {
  return data.getFullYear();
}

const REGEX_ANO = /\b(20\d{2})\b/g;

export function extrairAnosMencionados(texto: string): number[] {
  return [...new Set([...texto.matchAll(REGEX_ANO)].map((m) => Number(m[1])))];
}

const REGEX_CITACAO_LEI = /\blei\s*n?[ºo°]?\.?\s*\d+[/.-]\d{4}\b/gi;

/**
 * Remove citacoes de lei (ex.: "Lei 598/2021", "Lei nº 670/2025") antes de
 * procurar o exercicio -- achado real: "LDO - 2022 Lei 598/2021" tem dois
 * anos na mesma celula, mas so 2022 e o exercicio; 2021 e so o ano em que a
 * lei foi promulgada.
 */
export function removerCitacoesDeLei(texto: string): string {
  return texto.replace(REGEX_CITACAO_LEI, " ");
}

const REGEX_INTERVALO = /\b(20\d{2})\s*(?:-|a|\/|–)\s*(20\d{2})\b/gi;

/**
 * Extrai intervalos explicitos de anos do texto (ex.: "2022-2025",
 * "2022 a 2025"). Usado so para o PPA, que cobre varios anos -- um intervalo
 * assim e um sinal bem mais forte de vigencia do que so listar anos
 * soltos na pagina (que podem ser qualquer coisa, de rodape a noticia).
 */
export function extrairIntervalos(texto: string): Array<[number, number]> {
  return [...texto.matchAll(REGEX_INTERVALO)].map(
    ([, inicio, fim]) => [Number(inicio), Number(fim)] as [number, number],
  );
}

const REGEX_LINHA_TABELA = /<tr[\s\S]*?<\/tr>/gi;
const REGEX_CELULA = /<td[^>]*>([\s\S]*?)<\/td>/gi;

function somenteTexto(html: string): string {
  return html.replace(/<[^>]+>/g, " ");
}

/**
 * Pedacos de HTML onde vale a pena procurar o ano: a CELULA da tabela que
 * menciona o instrumento, nao a linha inteira (achado real: em Souto
 * Soares a celula do titulo tem "LDO ... 2027" e a celula vizinha, na
 * mesma linha, tem a data de publicacao "22/09/2026" -- se olhasse a linha
 * toda, o 2026 da data batia e dava um "atende" errado). Pagina sem
 * `<tr>`/`<td>` (ou sem instrumento em nenhuma celula de uma linha com
 * tabela) cai no fallback de tratar a pagina inteira como um pedaco so.
 */
function trechosDoInstrumento(html: string, padroesInstrumento: readonly RegExp[]): string[] {
  const linhas = html.match(REGEX_LINHA_TABELA) ?? [html];
  const trechos: string[] = [];
  const cabecalho = [...html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map((m) =>
    somenteTexto(m[1]!).replace(/\s+/g, " ").trim(),
  );

  for (const linhaHtml of linhas) {
    const celulasHtml = [...linhaHtml.matchAll(REGEX_CELULA)];
    const celulas = celulasHtml.map((m) => removerCitacoesDeLei(somenteTexto(m[1])));
    const alvos = celulas.length > 0 ? celulas : [removerCitacoesDeLei(somenteTexto(linhaHtml))];

    let linhaDoInstrumento = false;
    for (const alvo of alvos) {
      if (padroesInstrumento.some((padrao) => padrao.test(alvo))) {
        trechos.push(alvo);
        linhaDoInstrumento = true;
      }
    }

    // Nas outras células da mesma linha, só vale a frase explícita "exercício
    // (financeiro) de AAAA", nunca uma data solta. Achado real (Jitaúna, LOA):
    // a coluna de ano mostra 2025 (o ano da lei) e a descrição diz "para o
    // exercício financeiro de 2026".
    if (linhaDoInstrumento && celulas.length > 0) {
      for (const celula of celulas) {
        for (const m of celula.matchAll(REGEX_EXERCICIO_DECLARADO)) {
          trechos.push(m[0]);
        }
      }

      // A coluna Período/Ano/Exercício da linha do instrumento, lida pelo
      // cabeçalho: `data-title` (SAI) ou o `<th>` da mesma posição. Achado
      // real (Taperoá, LDO 2026): o ano estava só na coluna "PERÍODO" e na
      // descrição "Lei Orçamentária de 2026". Datas soltas continuam fora.
      celulasHtml.forEach((m, indice) => {
        const titulo =
          /data-title\s*=\s*["']([^"']*)["']/i.exec(m[0])?.[1] ?? cabecalho[indice] ?? "";
        if (REGEX_COLUNA_DE_EXERCICIO.test(titulo)) {
          trechos.push(celulas[indice]!);
        }
      });
    }
  }

  return trechos;
}

const REGEX_COLUNA_DE_EXERCICIO = /^\s*(?:per[íi]odo|ano|exerc[íi]cio|vig[êe]ncia)\s*$/i;

/**
 * Frases que declaram o exercício: "exercício (financeiro) de AAAA" (Jitaúna,
 * LOA) e "Lei Orçamentária (Anual) de AAAA" (Taperoá, descrição da LDO).
 */
const REGEX_EXERCICIO_DECLARADO =
  /exerc[íi]cio\s+(?:financeiro\s+)?de\s+20\d{2}|lei\s+or[çc]ament[áa]ria\s+(?:anual\s+)?(?:de|para)\s+20\d{2}/gi;

/**
 * O exercicio vigente esta mencionado na celula/trecho que fala do
 * instrumento? `padroesInstrumento` sao os mesmos regex usados para achar
 * o link da categoria (`CATEGORIAS_PAGINA_CHAVE`), reaproveitados aqui para
 * saber que trecho da pagina de fato fala desse instrumento.
 *
 * Para LDO/LOA, basta o ano corrente aparecer nesse trecho. Para o PPA
 * (plano de varios anos) EXIGE um intervalo explicito que contenha o ano
 * vigente (ex.: "2022-2025") -- um ano isolado no trecho do PPA nao basta:
 * poderia ser so a data de publicacao ou outro numero qualquer na mesma
 * celula, igual ao que aconteceu com LDO/RGF em Souto Soares (ver teste de
 * regressao). Regra aproximada, porque a Cartilha nao foi conferida ainda
 * para o criterio exato do PPA (so temos o exemplo real de LDO, em
 * achados-piloto.md).
 */
export function contemExercicioVigente(
  instrumento: InstrumentoComExercicio,
  html: string,
  padroesInstrumento: readonly RegExp[],
  ano = anoVigente(),
): boolean {
  for (const trecho of trechosDoInstrumento(html, padroesInstrumento)) {
    if (instrumento === "ppa") {
      const dentroDeIntervalo = extrairIntervalos(trecho).some(([inicio, fim]) => {
        const [de, ate] = inicio <= fim ? [inicio, fim] : [fim, inicio];
        return ano >= de && ano <= ate;
      });
      if (dentroDeIntervalo) {
        return true;
      }
      continue;
    }

    if (extrairAnosMencionados(trecho).includes(ano)) {
      return true;
    }
  }

  return false;
}

/**
 * A página tem uma tabela com uma linha que cita o instrumento? É o que
 * distingue a listagem da seção (LDO, LOA, PPA) de uma notícia, página de tag
 * ou formulário que só menciona o instrumento. Erro real do segundo lote
 * (30/11/2026): notícias de Brejões e Nordestina, a tag de Almadina e um
 * formulário do Google em Aramari viraram "atende" porque citavam a LDO ou a
 * LOA e tinham "2026" em qualquer lugar (data da notícia, rodapé).
 */
export function temLinhaDoInstrumento(
  html: string,
  padroesInstrumento: readonly RegExp[],
): boolean {
  for (const linha of html.match(REGEX_LINHA_TABELA) ?? []) {
    for (const celula of linha.matchAll(REGEX_CELULA)) {
      const texto = removerCitacoesDeLei(somenteTexto(celula[1]!));
      if (padroesInstrumento.some((padrao) => padrao.test(texto))) return true;
    }
  }
  return false;
}

/**
 * Alguma celula/trecho da pagina de fato fala desse instrumento? Usado
 * para distinguir "pagina generica" (nao verificado -- nunca vimos uma
 * listagem de LDO/LOA/PPA de verdade) de "listagem do instrumento
 * carregou e esta vazia do exercicio vigente" (nao_atende, uma conclusao
 * de verdade).
 */
export function temListagemPertinente(
  html: string,
  padroesInstrumento: readonly RegExp[],
): boolean {
  return trechosDoInstrumento(html, padroesInstrumento).length > 0;
}

/**
 * Essa pagina confirma a categoria pelo conteudo (nao so por ter sido
 * encontrada no menu)? Olha o `<title>` primeiro; sem titulo descritivo
 * (ex.: Fator Sistemas), cai no mesmo teste de "listagem pertinente" usado
 * para LDO/LOA/PPA. Generico -- `padroes` vem de `padroesDaCategoria`, para
 * qualquer categoria de pagina-chave, nao so os 3 instrumentos.
 */
export function paginaConfirmaCategoria(html: string, padroes: readonly RegExp[]): boolean {
  const tituloMatch = /<title>([^<]*)<\/title>/i.exec(html);
  const titulo = tituloMatch?.[1] ?? "";
  if (padroes.some((padrao) => padrao.test(titulo))) {
    return true;
  }
  return temListagemPertinente(html, padroes);
}

/** Anos mencionados so nos trechos que de fato falam do instrumento (para a evidencia, nao o filtro). */
export function anosNasLinhasDoInstrumento(
  html: string,
  padroesInstrumento: readonly RegExp[],
): number[] {
  const anos = new Set<number>();
  for (const trecho of trechosDoInstrumento(html, padroesInstrumento)) {
    for (const ano of extrairAnosMencionados(trecho)) {
      anos.add(ano);
    }
  }
  return [...anos].sort((a, b) => a - b);
}

/**
 * Quantos trechos da página falam do instrumento: serve para escolher, entre
 * as listagens examinadas, a que é de fato a seção do instrumento (a prova).
 * Achado real (Macajuba, PPA): a evidência apontava uma página de relatórios
 * fiscais, e não a seção de PPA examinada.
 */
export function contarTrechosDoInstrumento(
  html: string,
  padroesInstrumento: readonly RegExp[],
): number {
  return trechosDoInstrumento(html, padroesInstrumento).length;
}
