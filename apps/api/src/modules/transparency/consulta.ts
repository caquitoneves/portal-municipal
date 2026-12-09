import type {
  PublicCommitmentRow,
  PublicExpenseRow,
  PublicRevenueRow,
  PublicTransparencyMeta,
  PublicTransparencyQuery,
  PublicTransparencyResponse,
  TransparencySection,
} from "@portal/contracts";
import {
  descricaoCategoria,
  descricaoFuncao,
  descricaoGrupo,
  descricaoSubfuncao,
} from "./classificacao.ts";
import { maskPublicText, type Expense, type Publication } from "./model.ts";

/** Uma competência publicada e quando ela foi publicada. */
export interface PublishedScope {
  payload: Publication;
  publishedAt: Date;
}

/** Filtro recusado (400) com mensagem para a pessoa. */
export class ConsultaInvalida extends Error {}

export const POR_PAGINA = 20;
const ORIGEM = "Remessa SIGA do sistema contábil ao TCM-BA (leiaute 105)";

const semAcento = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
const codigo = (valor: string, descricao: string | null | undefined) => ({
  codigo: valor,
  descricao: descricao ?? null,
});
const documentoPublico = (expense: Expense) =>
  expense.creditorDocument === null ? null : maskPublicText(expense.creditorDocument);

/**
 * Busca por credor: nome (sem acento e sem diferença de maiúsculas) ou o
 * identificador como aparece no site. CPF completo não é aceito: a busca não
 * pode servir para confirmar o CPF de uma pessoa.
 */
export function filtroCredor(consulta: string) {
  const digitos = consulta.replace(/\D/g, "");
  if (!consulta.includes("*") && digitos.length === 11) {
    throw new ConsultaInvalida(
      "Para buscar pessoa física, use o identificador como aparece no site, por exemplo ***.456.789-**.",
    );
  }
  const nome = semAcento(consulta.trim());
  const identificador = consulta.replace(/\s/g, "");
  return (credor: string, documento: string | null) => {
    if (semAcento(credor).includes(nome)) return true;
    if (!documento) return false;
    if (identificador.includes("*")) return documento.includes(identificador);
    return digitos.length >= 3 && documento.replace(/\D/g, "").includes(digitos);
  };
}

function recorte(scopes: readonly PublishedScope[], filtros: PublicTransparencyQuery) {
  const exercicios = [...new Set(scopes.map((s) => s.payload.period.slice(0, 4)))].sort().reverse();
  const exercicio = filtros.exercicio ?? exercicios[0] ?? null;
  const mesInicio = filtros.mes_inicio ?? 1;
  const mesFim = filtros.mes_fim ?? 12;
  if (mesInicio > mesFim) throw new ConsultaInvalida("O mês inicial vem depois do mês final.");
  const noExercicio = scopes
    .filter((s) => s.payload.period.slice(0, 4) === exercicio)
    .sort((a, b) => a.payload.period.localeCompare(b.payload.period));
  const noPeriodo = noExercicio.filter((s) => {
    const mes = Number(s.payload.period.slice(4));
    return mes >= mesInicio && mes <= mesFim;
  });
  return { exercicios, exercicio, mesInicio, mesFim, noExercicio, noPeriodo };
}

function opcoes(scopes: readonly PublishedScope[]) {
  const mapa = (pares: [string, string | null | undefined][]) =>
    [...new Map(pares.map(([c, d]) => [c, d ?? null])).entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([c, d]) => codigo(c, d));
  const despesas = scopes.flatMap((s) => s.payload.expenses);
  return {
    orgaos: mapa(despesas.map((e) => [e.agency, e.agencyName])),
    elementos: mapa(despesas.map((e) => [e.element, e.elementName])),
    fontes: mapa(despesas.map((e) => [e.fundingSource, e.fundingSourceName])),
  };
}

function filtraDespesa(filtros: PublicTransparencyQuery) {
  return (e: Expense) =>
    (!filtros.orgao || e.agency === filtros.orgao) &&
    (!filtros.elemento || e.element === filtros.elemento) &&
    (!filtros.categoria || e.element.startsWith(filtros.categoria)) &&
    (!filtros.grupo || e.element.charAt(1) === filtros.grupo) &&
    (!filtros.fonte || e.fundingSource === filtros.fonte);
}

function receitas(scopes: readonly PublishedScope[]): PublicRevenueRow[] {
  const linhas = new Map<string, PublicRevenueRow>();
  for (const { payload } of scopes) {
    for (const r of payload.revenues) {
      const chave = JSON.stringify([payload.managementUnit, r.item]);
      const anterior = linhas.get(chave);
      linhas.set(chave, {
        unidadeGestora: payload.managementUnit,
        natureza: codigo(r.item, r.itemName ?? anterior?.natureza.descricao),
        // Previsão é posição acumulada: vale a da competência mais recente do recorte.
        previsaoInicial: r.originalForecast,
        previsaoAtualizada: r.forecast,
        // Arrecadação é fluxo: soma das competências do recorte.
        arrecadado: (anterior?.arrecadado ?? 0) + r.collected,
      });
    }
  }
  return [...linhas.values()].sort(
    (a, b) =>
      a.unidadeGestora.localeCompare(b.unidadeGestora) ||
      a.natureza.codigo.localeCompare(b.natureza.codigo),
  );
}

function despesas(
  scopes: readonly PublishedScope[],
  filtros: PublicTransparencyQuery,
): PublicExpenseRow[] {
  const aceita = filtraDespesa(filtros);
  const linhas = new Map<string, PublicExpenseRow>();
  for (const { payload } of scopes) {
    for (const e of payload.expenses.filter(aceita)) {
      const chave = JSON.stringify([
        payload.managementUnit,
        e.agency,
        e.budgetUnit,
        e.function ?? null,
        e.subfunction ?? null,
        e.element,
        e.fundingSource,
        e.year,
      ]);
      const anterior = linhas.get(chave);
      linhas.set(chave, {
        unidadeGestora: payload.managementUnit,
        orgao: codigo(e.agency, e.agencyName),
        unidadeOrcamentaria: codigo(e.budgetUnit, e.budgetUnitName),
        funcao: e.function ? codigo(e.function, descricaoFuncao(e.function)) : null,
        subfuncao: e.subfunction ? codigo(e.subfunction, descricaoSubfuncao(e.subfunction)) : null,
        categoria: codigo(e.element.charAt(0), descricaoCategoria(e.element.charAt(0))),
        grupo: codigo(e.element.charAt(1), descricaoGrupo(e.element.charAt(1))),
        elemento: codigo(e.element, e.elementName),
        fonte: codigo(e.fundingSource, e.fundingSourceName),
        exercicioEmpenho: e.year,
        empenhado: (anterior?.empenhado ?? 0) + e.committed,
        liquidado: (anterior?.liquidado ?? 0) + e.settled,
        pago: (anterior?.pago ?? 0) + e.paid,
      });
    }
  }
  const ordem = (l: PublicExpenseRow) =>
    [
      l.unidadeGestora,
      l.orgao.codigo,
      l.unidadeOrcamentaria.codigo,
      l.funcao?.codigo ?? "",
      l.subfuncao?.codigo ?? "",
      l.elemento.codigo,
      l.fonte.codigo,
      l.exercicioEmpenho,
    ].join("|");
  return [...linhas.values()].sort((a, b) => ordem(a).localeCompare(ordem(b)));
}

function empenhos(
  scopes: readonly PublishedScope[],
  filtros: PublicTransparencyQuery,
): PublicCommitmentRow[] {
  const aceita = filtraDespesa(filtros);
  const credor = filtros.credor ? filtroCredor(filtros.credor) : null;
  const numero = filtros.numero?.replace(/^0+(?=\d)/, "");
  const linhas = new Map<string, PublicCommitmentRow>();
  for (const { payload } of scopes) {
    for (const e of payload.expenses.filter(aceita)) {
      const documento = documentoPublico(e);
      if (numero && e.number.trim().replace(/^0+(?=\d)/, "") !== numero) continue;
      if (credor && !credor(e.creditorName, documento)) continue;
      const chave = JSON.stringify([
        payload.managementUnit,
        e.agency,
        e.budgetUnit,
        e.year,
        e.number,
      ]);
      const anterior = linhas.get(chave);
      linhas.set(chave, {
        unidadeGestora: payload.managementUnit,
        numero: e.number.trim(),
        exercicio: e.year,
        data: e.date,
        credor: e.creditorName,
        documento,
        objeto: e.object,
        procedimento: e.procedure,
        orgao: codigo(e.agency, e.agencyName),
        elemento: codigo(e.element, e.elementName),
        fonte: codigo(e.fundingSource, e.fundingSourceName),
        empenhado: (anterior?.empenhado ?? 0) + e.committed,
        liquidado: (anterior?.liquidado ?? 0) + e.settled,
        pago: (anterior?.pago ?? 0) + e.paid,
      });
    }
  }
  return [...linhas.values()].sort(
    (a, b) =>
      b.data.localeCompare(a.data) ||
      b.exercicio.localeCompare(a.exercicio) ||
      Number(b.numero) - Number(a.numero) ||
      a.unidadeGestora.localeCompare(b.unidadeGestora),
  );
}

/** Somas do recorte filtrado inteiro, para o resumo acima da tabela. */
function somar(
  secao: TransparencySection,
  linhas: readonly (PublicRevenueRow | PublicExpenseRow | PublicCommitmentRow)[],
): PublicTransparencyMeta["totais"] {
  const soma = <T>(itens: readonly T[], valor: (item: T) => number) =>
    itens.reduce((total, item) => total + valor(item), 0);
  if (secao === "receitas") {
    const receitas = linhas as readonly PublicRevenueRow[];
    return {
      previsaoInicial: soma(receitas, (l) => l.previsaoInicial),
      previsaoAtualizada: soma(receitas, (l) => l.previsaoAtualizada),
      arrecadado: soma(receitas, (l) => l.arrecadado),
    };
  }
  const despesas = linhas as readonly (PublicExpenseRow | PublicCommitmentRow)[];
  return {
    empenhado: soma(despesas, (l) => l.empenhado),
    liquidado: soma(despesas, (l) => l.liquidado),
    pago: soma(despesas, (l) => l.pago),
  };
}

/**
 * Consulta de uma seção. Com `tudo`, devolve todas as linhas do recorte
 * (exportação); sem ele, a página pedida, com a mesma ordenação.
 */
export function consultar<S extends TransparencySection>(
  secao: S,
  scopes: readonly PublishedScope[],
  filtros: PublicTransparencyQuery,
  { tudo = false }: { tudo?: boolean } = {},
): Extract<PublicTransparencyResponse, { secao: S }> {
  const r = recorte(scopes, filtros);
  const todas =
    secao === "receitas"
      ? receitas(r.noPeriodo)
      : secao === "despesas"
        ? despesas(r.noPeriodo, filtros)
        : empenhos(r.noPeriodo, filtros);
  const paginas = Math.ceil(todas.length / POR_PAGINA);
  const pagina = tudo ? 1 : Math.min(filtros.pagina ?? 1, Math.max(paginas, 1));
  const publicadoEm = r.noPeriodo.reduce<Date | null>(
    (maior, s) => (!maior || s.publishedAt > maior ? s.publishedAt : maior),
    null,
  );
  const meta: PublicTransparencyMeta = {
    secao,
    exercicio: r.exercicio,
    exercicios: r.exercicios,
    mesInicio: r.mesInicio,
    mesFim: r.mesFim,
    competencias: r.noPeriodo.map((s) => s.payload.period).filter((p, i, a) => a.indexOf(p) === i),
    publicadoEm: publicadoEm?.toISOString() ?? null,
    origem: ORIGEM,
    ficticio: true,
    total: todas.length,
    pagina,
    paginas,
    porPagina: tudo ? Math.max(todas.length, 1) : POR_PAGINA,
    totais: somar(secao, todas),
    opcoes: opcoes(r.noExercicio),
  };
  const linhas = tudo ? todas : todas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  return { secao, meta, linhas } as Extract<PublicTransparencyResponse, { secao: S }>;
}

const AVISO = "Dados fictícios de demonstração. Não correspondem a nenhuma prefeitura real.";

/** Célula CSV com proteção contra fórmulas (=, +, -, @, tabulação e quebra no início). */
export function celulaCsv(valor: string | number | null) {
  const texto = String(valor ?? "");
  const seguro =
    typeof valor === "string" && /^[\s]*[=+\-@]|^[\t\r\n]/.test(texto) ? "'" + texto : texto;
  return '"' + seguro.replaceAll('"', '""') + '"';
}

/** Exportação CSV: mesmos campos e ordem da tela, com a indicação de dado fictício. */
export function exportarCsv(resposta: PublicTransparencyResponse) {
  const cabecalho: Record<TransparencySection, string[]> = {
    receitas: [
      "Unidade gestora",
      "Natureza da receita",
      "Descrição",
      "Previsão inicial (centavos)",
      "Previsão atualizada (centavos)",
      "Arrecadado no período (centavos)",
    ],
    despesas: [
      "Unidade gestora",
      "Órgão",
      "Órgão (descrição)",
      "Unidade orçamentária",
      "Unidade orçamentária (descrição)",
      "Função",
      "Função (descrição)",
      "Subfunção",
      "Subfunção (descrição)",
      "Categoria econômica",
      "Categoria econômica (descrição)",
      "Grupo de despesa",
      "Grupo de despesa (descrição)",
      "Elemento",
      "Elemento (descrição)",
      "Fonte",
      "Fonte (descrição)",
      "Exercício do empenho",
      "Empenhado (centavos)",
      "Liquidado (centavos)",
      "Pago (centavos)",
    ],
    empenhos: [
      "Unidade gestora",
      "Empenho",
      "Exercício",
      "Data",
      "Credor",
      "Documento do credor",
      "Objeto",
      "Procedimento",
      "Órgão",
      "Órgão (descrição)",
      "Elemento",
      "Elemento (descrição)",
      "Fonte",
      "Fonte (descrição)",
      "Empenhado no período (centavos)",
      "Liquidado no período (centavos)",
      "Pago no período (centavos)",
    ],
  };
  const linhas: (string | number | null)[][] =
    resposta.secao === "receitas"
      ? resposta.linhas.map((l) => [
          l.unidadeGestora,
          l.natureza.codigo,
          l.natureza.descricao,
          l.previsaoInicial,
          l.previsaoAtualizada,
          l.arrecadado,
        ])
      : resposta.secao === "despesas"
        ? resposta.linhas.map((l) => [
            l.unidadeGestora,
            l.orgao.codigo,
            l.orgao.descricao,
            l.unidadeOrcamentaria.codigo,
            l.unidadeOrcamentaria.descricao,
            l.funcao?.codigo ?? null,
            l.funcao?.descricao ?? null,
            l.subfuncao?.codigo ?? null,
            l.subfuncao?.descricao ?? null,
            l.categoria.codigo,
            l.categoria.descricao,
            l.grupo.codigo,
            l.grupo.descricao,
            l.elemento.codigo,
            l.elemento.descricao,
            l.fonte.codigo,
            l.fonte.descricao,
            l.exercicioEmpenho,
            l.empenhado,
            l.liquidado,
            l.pago,
          ])
        : resposta.linhas.map((l) => [
            l.unidadeGestora,
            l.numero,
            l.exercicio,
            l.data,
            l.credor,
            l.documento,
            l.objeto,
            l.procedimento,
            l.orgao.codigo,
            l.orgao.descricao,
            l.elemento.codigo,
            l.elemento.descricao,
            l.fonte.codigo,
            l.fonte.descricao,
            l.empenhado,
            l.liquidado,
            l.pago,
          ]);
  const m = resposta.meta;
  const recorteTexto = `Exercício ${m.exercicio ?? "—"}, meses ${m.mesInicio} a ${m.mesFim}; competências com dados: ${m.competencias.join(", ") || "nenhuma"}; publicado em ${m.publicadoEm ?? "—"}; origem: ${m.origem}`;
  return (
    [[AVISO], [recorteTexto], cabecalho[resposta.secao], ...linhas]
      .map((linha) => linha.map(celulaCsv).join(";"))
      .join("\r\n") + "\r\n"
  );
}

/** Exportação JSON: o recorte completo com a indicação de dado fictício. */
export function exportarJson(resposta: PublicTransparencyResponse) {
  return JSON.stringify({ aviso: AVISO, ...resposta });
}
