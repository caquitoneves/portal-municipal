import type { Evidencia } from "./evidencia.ts";

export type TipoPeriodo = "bimestre" | "quadrimestre" | "semestre";
export type CategoriaRreoRgf = "rreo" | "rgf";

export interface PeriodoRelatorio {
  /**
   * "indefinido": rótulo com número e ano, mas tipo de período ambíguo
   * (achado real: "RREO - 4º MIMESTRE -2023", a uma letra de "bimestre" e de
   * "semestre"). Não é contado como período; só impede concluir ausência.
   */
  tipo: TipoPeriodo | "indefinido";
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
  // "Até 30 dias" inclui o 30º dia: o período só é exigível a partir do dia
  // seguinte ao prazo (erro real do lote de 30/11/2026: Apuarema e Taperoá,
  // 5º bimestre acusado no próprio dia 30/11).
  const inicioDeHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  for (let anosAtras = 0; anosAtras <= 1; anosAtras++) {
    const ano = hoje.getFullYear() - anosAtras;
    for (let periodo = total; periodo >= 1; periodo--) {
      if (prazoPublicacao(tipo, ano, periodo) < inicioDeHoje) {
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

/**
 * Número do período em algarismo ou por extenso, e qualquer palavra terminada
 * em "mestre" (o tipo é decidido em `paraTipo`). Achados reais em Souto
 * Soares: "SEGUNDO QUADRIMESTRE - 2025", "3º QUADIMESTRE - 2023",
 * "4º MIMESTRE -2023".
 */
const REGEX_PERIODO_E_ANO =
  /(\d|primeiro|segundo|terceiro|quarto|quinto|sexto)\s*[º°ª]?\s*(\p{L}*mestre)\b\D{0,20}?(20\d{2})/iu;
const REGEX_PERIODO_E_ANO_G = new RegExp(REGEX_PERIODO_E_ANO.source, "giu");
const REGEX_PERIODO_SOMENTE =
  /(\d|primeiro|segundo|terceiro|quarto|quinto|sexto)\s*[º°ª]?\s*(\p{L}*mestre)\b/iu;
const REGEX_DATA_BR = /(\d{1,2})\/(\d{1,2})\/(20\d{2})/;
const REGEX_LINHA_TABELA = /<tr[^>]*>[\s\S]*?<\/tr>/gi;
const REGEX_CELULA_TD = /<td[^>]*>([\s\S]*?)<\/td>/gi;
const REGEX_DATA_PUBLICACAO = /data\s+da\s+publica[çc][ãa]o\s*:?\s*(\d{1,2}\/\d{1,2}\/20\d{2})/giu;

const ORDINAIS: Record<string, number> = {
  primeiro: 1,
  segundo: 2,
  terceiro: 3,
  quarto: 4,
  quinto: 5,
  sexto: 6,
};

function numeroDoPeriodo(texto: string): number {
  return ORDINAIS[texto.toLowerCase()] ?? Number(texto);
}

/**
 * "quadimestre" (letra faltando) só pode ser quadrimestre. Outra palavra em
 * "mestre" fora das três conhecidas fica "indefinido": não adivinhamos.
 */
function paraTipo(texto: string): TipoPeriodo | "indefinido" {
  const tipo = texto.toLowerCase();
  if (tipo === "bimestre" || tipo === "semestre") return tipo;
  if (/^quadr?imestre$/.test(tipo)) return "quadrimestre";
  return "indefinido";
}

/**
 * Regime de publicação do RGF desta listagem: o tipo do período mais recente
 * entre quadrimestres e semestres. Municípios com até 50 mil habitantes podem
 * publicar por semestre (Cartilha PNTP 2026, p. 147). Sem nenhum dos dois,
 * quadrimestre (o padrão da LRF).
 */
export function tipoDoRgf(periodos: PeriodoRelatorio[]): "quadrimestre" | "semestre" {
  let maisRecente: { tipo: "quadrimestre" | "semestre"; fim: Date } | undefined;
  for (const p of periodos) {
    if (p.tipo !== "quadrimestre" && p.tipo !== "semestre") continue;
    if (!MES_FIM[p.tipo][p.periodo]) continue;
    const fim = fimDoPeriodo(p.tipo, p.ano, p.periodo);
    if (!maisRecente || fim > maisRecente.fim) {
      maisRecente = { tipo: p.tipo, fim };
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
      periodo: numeroDoPeriodo(m[1]!),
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
    let periodoAno: Omit<PeriodoRelatorio, "publicadoEm" | "trecho"> | null = null;
    for (let i = 0; i < celulas.length; i++) {
      const m = REGEX_PERIODO_E_ANO.exec(celulas[i]!);
      if (m) {
        indicePeriodo = i;
        periodoAno = {
          tipo: paraTipo(m[2]!),
          periodo: numeroDoPeriodo(m[1]!),
          ano: Number(m[3]),
        };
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
  const porTabela = extrairPorTabelaGenerica(html);
  if (porTabela.length > 0) return porTabela;
  return extrairPorCartoes(html);
}

/**
 * Estratégia 3, para listagens sem tabela: cartões em que cada publicação tem
 * um "Data da Publicação: dd/mm/aaaa". Achado real: Ibitiara ("Relatório
 * Resumido de Execução Orçamentária (RREO) do 4º Bimestre de 2026 Data da
 * Publicação: 16/09/2026"). Cada data é ligada ao último período citado antes
 * dela, desde a data anterior: o título do próprio cartão.
 */
function extrairPorCartoes(html: string): PeriodoRelatorio[] {
  const texto = html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ");
  const resultado: PeriodoRelatorio[] = [];
  let inicio = 0;

  for (const data of texto.matchAll(REGEX_DATA_PUBLICACAO)) {
    const antes = texto.slice(inicio, data.index);
    inicio = data.index + data[0].length;
    const ultimo = [...antes.matchAll(REGEX_PERIODO_E_ANO_G)].at(-1);
    if (!ultimo) continue;
    resultado.push({
      tipo: paraTipo(ultimo[2]!),
      periodo: numeroDoPeriodo(ultimo[1]!),
      ano: Number(ultimo[3]),
      publicadoEm: paraDataIso(data[1]!),
      trecho: ultimo[0].trim(),
    });
  }

  return resultado;
}

/** [1, 3, 4] → "1º, 3º e 4º". */
function listarOrdinais(numeros: number[]): string {
  const ordinais = numeros.map((n) => `${n}º`);
  return ordinais.length > 1
    ? `${ordinais.slice(0, -1).join(", ")} e ${ordinais.at(-1)}`
    : (ordinais[0] ?? "");
}

const PLURAL_TIPO: Record<TipoPeriodo, string> = {
  bimestre: "Bimestres",
  quadrimestre: "Quadrimestres",
  semestre: "Semestres",
};

/**
 * Texto da ausência do período exigível (só apresentação; o resultado não
 * muda): o que a seção tem do ano e todos os períodos exigíveis ausentes.
 * Pedido do fundador, a partir do caso real de Aiquara (29/11/2026). Seção
 * própria do portal: Cartilha PNTP 2026, p. 44.
 */
function textoAusencia(
  relevantes: PeriodoRelatorio[],
  tipo: TipoPeriodo,
  categoria: CategoriaRreoRgf,
  exigivel: { ano: number; periodo: number },
  rotulo: string,
  prazo: Date,
): string {
  const doAno = [
    ...new Set(relevantes.filter((p) => p.ano === exigivel.ano).map((p) => p.periodo)),
  ].sort((a, b) => a - b);
  const ausentes = Array.from({ length: exigivel.periodo }, (_, i) => i + 1).filter(
    (n) => !doAno.includes(n),
  );
  const temDoAno =
    doAno.length === 0
      ? `a listagem não tem nenhum ${tipo} de ${exigivel.ano}`
      : `a listagem tem só ${doAno.length === 1 ? "o" : "os"} ${listarOrdinais(doAno)} ${tipo}${doAno.length === 1 ? "" : "s"} de ${exigivel.ano}`;
  return (
    `O ${rotulo}, exigível desde ${formatarDataBr(prazo)}, não está na seção de ${categoria.toUpperCase()} do portal (${temDoAno}). ` +
    `${PLURAL_TIPO[tipo]} exigíveis de ${exigivel.ano} ausentes: ${listarOrdinais(ausentes)}. ` +
    "A Cartilha PNTP exige a publicação na seção própria do portal (p. 44)."
  );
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
      trecho: textoAusencia(relevantes, tipo, categoria, exigivel, rotulo, prazo),
      ausente: { categoria, ano: exigivel.ano, tipo, periodo: exigivel.periodo },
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
  const relevantes = periodos.filter(
    (p): p is PeriodoRelatorio & { tipo: TipoPeriodo } =>
      p.tipo !== "indefinido" && tiposAceitos.includes(p.tipo),
  );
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
        relevantes
          .filter((p) => p.tipo === t && p.ano === ano && p.periodo <= TOTAL_PERIODOS[t])
          .map((p) => p.periodo),
      ).size,
    }));
    const melhor = contagens.reduce((a, b) =>
      b.presentes / b.total > a.presentes / a.total ? b : a,
    );
    const ambiguos = periodos.filter((p) => p.tipo === "indefinido" && p.ano === ano);
    return { ano, ...melhor, ambiguos };
  });
  const detalhe = porAno
    .map((a) => `${a.ano}: ${a.presentes}/${a.total}${a.tipo !== tipo ? ` (${a.tipo}s)` : ""}`)
    .join(", ");
  const anosCompletos = porAno.filter((a) => a.presentes === a.total).length;
  const anosAusentes = porAno.filter((a) => a.presentes === 0).length;

  if (anosCompletos === anos.length) {
    return { ...base, resultado: "atende", trecho: `3 anos anteriores completos (${detalhe}).` };
  }

  // Rótulo ambíguo que pode completar o ano: a ausência não está provada.
  const talvezCompletos = porAno.filter(
    (a) => a.presentes < a.total && a.presentes + a.ambiguos.length >= a.total,
  );
  if (anosCompletos + talvezCompletos.length === anos.length) {
    const rotulos = talvezCompletos.flatMap((a) => a.ambiguos.map((p) => `"${p.trecho}"`));
    return {
      ...base,
      resultado: "nao_verificado",
      trecho: `Série histórica (${detalhe}) com rótulo não reconhecido na listagem: ${rotulos.join(", ")}; pode ser o período que falta, e a ausência não foi confirmada.`,
    };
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
