import type { Evidencia } from "./evidencia.ts";

export type TipoPeriodo = "bimestre" | "quadrimestre" | "semestre";
export type CategoriaRreoRgf = "rreo" | "rgf";

export interface PeriodoRelatorio {
  tipo: TipoPeriodo;
  periodo: number;
  ano: number;
  /** ISO "AAAA-MM-DD", ou null quando a data de publicação não pôde ser lida nesta linha. */
  publicadoEm: string | null;
  trecho: string;
}

const TOTAL_PERIODOS: Record<TipoPeriodo, number> = { bimestre: 6, quadrimestre: 3, semestre: 2 };

/** Último mês (1-indexado) de cada período -- usado com `new Date(ano, mes, 0)` para achar o último dia do mês. */
const MES_FIM: Record<TipoPeriodo, Record<number, number>> = {
  bimestre: { 1: 2, 2: 4, 3: 6, 4: 8, 5: 10, 6: 12 },
  quadrimestre: { 1: 4, 2: 8, 3: 12 },
  semestre: { 1: 6, 2: 12 },
};

const PRAZO_PUBLICACAO_DIAS = 30;

function fimDoPeriodo(tipo: TipoPeriodo, ano: number, periodo: number): Date {
  const mes = MES_FIM[tipo][periodo];
  if (mes === undefined) {
    throw new Error(`período inválido para ${tipo}: ${periodo}`);
  }
  return new Date(ano, mes, 0);
}

export function prazoPublicacao(tipo: TipoPeriodo, ano: number, periodo: number): Date {
  const prazo = fimDoPeriodo(tipo, ano, periodo);
  prazo.setDate(prazo.getDate() + PRAZO_PUBLICACAO_DIAS);
  return prazo;
}

/**
 * O periodo mais recente (ano, periodo) cujo prazo de publicacao (fim do
 * periodo + 30 dias, LRF) ja passou, a partir de hoje. Caminha do periodo
 * mais recente possivel (ano atual) para tras, no maximo 1 ano, ate achar
 * um cujo prazo <= hoje.
 */
export function ultimoPeriodoExigivel(
  tipo: TipoPeriodo,
  hoje: Date,
): { ano: number; periodo: number } | null {
  const total = TOTAL_PERIODOS[tipo];
  for (let anosAtras = 0; anosAtras <= 1; anosAtras++) {
    const ano = hoje.getFullYear() - anosAtras;
    for (let periodo = total; periodo >= 1; periodo--) {
      if (prazoPublicacao(tipo, ano, periodo) <= hoje) {
        return { ano, periodo };
      }
    }
  }
  return null;
}

function formatarDataBr(data: Date): string {
  const dia = String(data.getDate()).padStart(2, "0");
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  return `${dia}/${mes}/${data.getFullYear()}`;
}

function paraDataLocal(iso: string): Date {
  const [ano, mes, dia] = iso.split("-").map(Number) as [number, number, number];
  return new Date(ano, mes - 1, dia);
}

const REGEX_PERIODO_E_ANO = /(\d)\s*º?\s*(bimestre|quadrimestre|semestre)\D{0,20}?(20\d{2})/i;
const REGEX_PERIODO_SOMENTE = /(\d)\s*º?\s*(bimestre|quadrimestre|semestre)/i;
const REGEX_DATA_BR = /(\d{1,2})\/(\d{1,2})\/(20\d{2})/;
const REGEX_LINHA_TABELA = /<tr[^>]*>[\s\S]*?<\/tr>/gi;
const REGEX_CELULA_TD = /<td[^>]*>([\s\S]*?)<\/td>/gi;

function paraTipo(texto: string): TipoPeriodo {
  const tipo = texto.toLowerCase();
  return tipo === "bimestre" || tipo === "semestre" ? tipo : "quadrimestre";
}

/**
 * Regime de publicação do RGF desta listagem: o tipo do período mais recente
 * entre quadrimestres e semestres. Municípios com até 50 mil habitantes podem
 * publicar por semestre (Cartilha PNTP 2026, p. 147). Sem nenhum dos dois,
 * quadrimestre (o padrão da LRF).
 */
export function tipoDoRgf(periodos: PeriodoRelatorio[]): "quadrimestre" | "semestre" {
  let maisRecente: PeriodoRelatorio | undefined;
  for (const p of periodos) {
    if (p.tipo !== "quadrimestre" && p.tipo !== "semestre") continue;
    if (
      !maisRecente ||
      fimDoPeriodo(p.tipo, p.ano, p.periodo) >
        fimDoPeriodo(maisRecente.tipo, maisRecente.ano, maisRecente.periodo)
    ) {
      maisRecente = p;
    }
  }
  return maisRecente?.tipo === "semestre" ? "semestre" : "quadrimestre";
}

function paraDataIso(texto: string): string | null {
  const m = REGEX_DATA_BR.exec(texto);
  if (!m) return null;
  const [, dia, mes, ano] = m;
  return `${ano}-${mes!.padStart(2, "0")}-${dia!.padStart(2, "0")}`;
}

function textoDaCelula(htmlCelula: string): string {
  return htmlCelula
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Estrategia 1: celulas com `data-title` (achado real: SAI/Angular usa
 * `data-title="Período"`, `data-title="Ano"`, `data-title="Data"` em vez de
 * depender da ordem das colunas).
 */
function extrairPorDataTitle(html: string): PeriodoRelatorio[] {
  const linhas = html.match(REGEX_LINHA_TABELA) ?? [];
  const resultado: PeriodoRelatorio[] = [];

  for (const linha of linhas) {
    const periodoCelula = /data-title=["']Per[ií]odo["'][^>]*>([\s\S]*?)<\/td>/i.exec(linha);
    const anoCelula = /data-title=["']Ano["'][^>]*>([\s\S]*?)<\/td>/i.exec(linha);
    if (!periodoCelula || !anoCelula) continue;

    const periodoTexto = textoDaCelula(periodoCelula[1]!);
    const m = REGEX_PERIODO_SOMENTE.exec(periodoTexto);
    if (!m) continue;

    const ano = Number(textoDaCelula(anoCelula[1]!).replace(/\D/g, ""));
    if (!ano) continue;

    const dataCelula = /data-title=["']Data["'][^>]*>([\s\S]*?)<\/td>/i.exec(linha);

    resultado.push({
      tipo: paraTipo(m[2]!),
      periodo: Number(m[1]),
      ano,
      publicadoEm: dataCelula ? paraDataIso(textoDaCelula(dataCelula[1]!)) : null,
      trecho: `${periodoTexto} ${ano}`,
    });
  }

  return resultado;
}

/**
 * Estrategia 2 (fallback generico): tabela comum, sem `data-title`. Acha, em
 * cada `<tr>`, a primeira celula cujo texto tem periodo+tipo+ano juntos
 * (achado real: IPM poe tudo numa celula so, ex. "RREO - 4º QUADRIMESTRE
 * -2026") e, nas OUTRAS celulas da mesma linha, a primeira data (a celula
 * "Data de publicacao", qualquer que seja a posicao da coluna).
 */
function extrairPorTabelaGenerica(html: string): PeriodoRelatorio[] {
  const linhas = html.match(REGEX_LINHA_TABELA) ?? [];
  const resultado: PeriodoRelatorio[] = [];

  for (const linha of linhas) {
    const celulas = [...linha.matchAll(REGEX_CELULA_TD)].map((m) => textoDaCelula(m[1]!));
    if (celulas.length === 0) continue;

    let indicePeriodo = -1;
    let periodoAno: { tipo: TipoPeriodo; periodo: number; ano: number } | null = null;
    for (let i = 0; i < celulas.length; i++) {
      const m = REGEX_PERIODO_E_ANO.exec(celulas[i]!);
      if (m) {
        indicePeriodo = i;
        periodoAno = { tipo: paraTipo(m[2]!), periodo: Number(m[1]), ano: Number(m[3]) };
        break;
      }
    }
    if (!periodoAno) continue;

    let publicadoEm: string | null = null;
    for (let i = 0; i < celulas.length; i++) {
      if (i === indicePeriodo) continue;
      const data = paraDataIso(celulas[i]!);
      if (data) {
        publicadoEm = data;
        break;
      }
    }

    resultado.push({ ...periodoAno, publicadoEm, trecho: celulas[indicePeriodo]! });
  }

  return resultado;
}

/**
 * Extrai os periodos (RREO/RGF, bimestre ou quadrimestre, misturados) de
 * uma listagem. Tenta as estrategias de tabela conhecidas, nessa ordem;
 * paginas sem nenhuma (ex.: achado real -- em Ibitiara o "pagina:rreo"
 * resolvido foi uma pagina de edicoes do Diario Oficial, nao a tabela do
 * sistema contabil) devolvem lista vazia -- quem usa o resultado nao deve
 * concluir "ausente" so por isso, so "nao verificado" (ver
 * `verificarAtualidade`/`verificarSerieHistorica`).
 */
export function extrairPeriodos(html: string): PeriodoRelatorio[] {
  const porDataTitle = extrairPorDataTitle(html);
  if (porDataTitle.length > 0) return porDataTitle;
  return extrairPorTabelaGenerica(html);
}

interface PaginaParaVerificacao {
  url: string;
  coletadoEm: string;
  conteudoEstavel: boolean;
}

/**
 * Atualidade (Cartilha PNTP 11.6 e equivalente de RGF): o ultimo periodo
 * exigivel (prazo de 30 dias apos o fim do periodo, LRF) esta na listagem?
 * Publicado dentro do prazo = atende; publicado mas apos o prazo = parcial
 * (existe, so atrasado); nao esta na listagem = nao_atende, mas so quando a
 * listagem foi de fato confirmada estavel e pertinente -- senao, nao
 * verificado (nunca concluimos ausencia de uma listagem que nao carregou ou
 * que nao conseguimos nem reconhecer).
 */
export function verificarAtualidade(
  periodos: PeriodoRelatorio[],
  tipo: TipoPeriodo,
  categoria: CategoriaRreoRgf,
  pagina: PaginaParaVerificacao,
  hoje: Date = new Date(),
): Evidencia {
  const item = `${categoria}:atualidade`;
  const base = { item, url: pagina.url, coletadoEm: pagina.coletadoEm };

  if (!pagina.conteudoEstavel) {
    return {
      ...base,
      resultado: "nao_verificado",
      trecho: "A listagem não terminou de carregar a tempo. Tente novamente.",
    };
  }

  const relevantes = periodos.filter((p) => p.tipo === tipo);
  if (relevantes.length === 0) {
    return {
      ...base,
      resultado: "nao_verificado",
      trecho: `Nenhum período de ${tipo} foi identificado nesta listagem.`,
    };
  }

  const exigivel = ultimoPeriodoExigivel(tipo, hoje);
  if (!exigivel) {
    return {
      ...base,
      resultado: "nao_verificado",
      trecho: "Não foi possível determinar o último período exigível.",
    };
  }

  const rotulo = `${exigivel.periodo}º ${tipo} de ${exigivel.ano}`;
  const prazo = prazoPublicacao(tipo, exigivel.ano, exigivel.periodo);
  const encontrado = relevantes.find(
    (p) => p.ano === exigivel.ano && p.periodo === exigivel.periodo,
  );

  // Rótulo trocado: o mesmo número e ano com o outro tipo de período.
  // Achado real (Souto Soares): o RREO do 4º bimestre de 2026 foi publicado
  // como "RREO - 4º QUADRIMESTRE -2026". Pode ser o relatório certo com o
  // nome errado, então a ausência não é afirmada.
  const rotuloTrocado = !encontrado
    ? periodos.find(
        (p) => p.tipo !== tipo && p.ano === exigivel.ano && p.periodo === exigivel.periodo,
      )
    : undefined;
  if (rotuloTrocado) {
    const publicado = rotuloTrocado.publicadoEm
      ? `, publicado em ${formatarDataBr(paraDataLocal(rotuloTrocado.publicadoEm))}`
      : "";
    return {
      ...base,
      resultado: "nao_verificado",
      trecho: `O ${rotulo} não aparece com esse nome, mas a listagem tem "${rotuloTrocado.trecho}"${publicado}, possivelmente o mesmo relatório com o rótulo trocado; a ausência não foi confirmada.`,
    };
  }

  if (!encontrado) {
    return {
      ...base,
      resultado: "nao_atende",
      trecho: `O ${rotulo}, exigível desde ${formatarDataBr(prazo)}, não está na listagem consultada.`,
    };
  }

  if (!encontrado.publicadoEm) {
    return {
      ...base,
      resultado: "nao_verificado",
      trecho: `O ${rotulo} está na listagem, mas a data de publicação não pôde ser lida ("${encontrado.trecho}").`,
    };
  }

  if (paraDataLocal(encontrado.publicadoEm) > prazo) {
    return {
      ...base,
      resultado: "parcial",
      trecho: `O ${rotulo} foi publicado em ${formatarDataBr(paraDataLocal(encontrado.publicadoEm))}, após o prazo (${formatarDataBr(prazo)}).`,
    };
  }

  return {
    ...base,
    resultado: "atende",
    trecho: `O ${rotulo} foi publicado em ${formatarDataBr(paraDataLocal(encontrado.publicadoEm))}, dentro do prazo (até ${formatarDataBr(prazo)}).`,
  };
}

/**
 * Serie historica (Cartilha PNTP 11.6 e equivalente de RGF): os 3 anos
 * anteriores ao ano de referencia estao completos (todos os periodos
 * daquele tipo) na listagem? Atende so com os 3 completos; nao_atende so
 * quando NENHUM dos 3 anos tem um unico periodo (listagem claramente nao
 * cobre esse passado); o resto (alguns periodos faltando em algum ano) e
 * parcial -- nunca reprova so por uma lacuna pontual.
 */
export function verificarSerieHistorica(
  periodos: PeriodoRelatorio[],
  tipo: TipoPeriodo,
  categoria: CategoriaRreoRgf,
  pagina: PaginaParaVerificacao,
  anoReferencia: number = new Date().getFullYear(),
): Evidencia {
  const item = `${categoria}:serie_historica`;
  const base = { item, url: pagina.url, coletadoEm: pagina.coletadoEm };

  if (!pagina.conteudoEstavel) {
    return {
      ...base,
      resultado: "nao_verificado",
      trecho: "A listagem não terminou de carregar a tempo. Tente novamente.",
    };
  }

  // RGF: um ano conta como completo em qualquer dos dois regimes, porque o
  // município pode ter trocado de quadrimestral para semestral (Cartilha PNTP
  // 2026, p. 147).
  const tiposAceitos: TipoPeriodo[] =
    tipo === "quadrimestre" || tipo === "semestre" ? ["quadrimestre", "semestre"] : [tipo];
  const relevantes = periodos.filter((p) => tiposAceitos.includes(p.tipo));
  if (relevantes.length === 0) {
    return {
      ...base,
      resultado: "nao_verificado",
      trecho: `Nenhum período de ${tipo} foi identificado nesta listagem.`,
    };
  }

  const anos = [anoReferencia - 3, anoReferencia - 2, anoReferencia - 1];
  const porAno = anos.map((ano) => {
    // O regime que mais cobre o ano decide a contagem mostrada.
    const contagens = tiposAceitos.map((t) => ({
      tipo: t,
      total: TOTAL_PERIODOS[t],
      presentes: new Set(
        relevantes.filter((p) => p.tipo === t && p.ano === ano).map((p) => p.periodo),
      ).size,
    }));
    const melhor = contagens.reduce((a, b) =>
      b.presentes / b.total > a.presentes / a.total ? b : a,
    );
    return { ano, ...melhor };
  });
  const detalhe = porAno
    .map((a) => `${a.ano}: ${a.presentes}/${a.total}${a.tipo !== tipo ? ` (${a.tipo}s)` : ""}`)
    .join(", ");
  const anosCompletos = porAno.filter((a) => a.presentes === a.total).length;
  const anosAusentes = porAno.filter((a) => a.presentes === 0).length;

  if (anosCompletos === anos.length) {
    return { ...base, resultado: "atende", trecho: `3 anos anteriores completos (${detalhe}).` };
  }

  if (anosAusentes === anos.length) {
    return {
      ...base,
      resultado: "nao_atende",
      trecho: `Nenhum dos 3 anos anteriores está completo na listagem consultada (${detalhe}).`,
    };
  }

  return {
    ...base,
    resultado: "parcial",
    trecho: `Série histórica incompleta na listagem consultada (${detalhe}).`,
  };
}
