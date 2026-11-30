import type { ResultadoVerificacao } from "../portal/evidencia.ts";

/**
 * Nomes legíveis dos itens do diagnóstico, com o critério do PNTP (Cartilha
 * PNTP 2026: 1.1 p. 53, 3.1 p. 65, 4.1 p. 74, 11.5 p. 146, 11.6 p. 147,
 * 11.8 p. 149, 11.9 p. 150, 11.10 p. 151, 12.3 p. 162, 14.2 p. 182, 15.1
 * p. 185). O código interno (`ldo:exercicio_vigente`) continua só no
 * `evidencias.json`.
 */
const CATEGORIAS: Record<string, { criterio: string; nome: string; pagina: string }> = {
  receitas: { criterio: "3.1", nome: "Receitas", pagina: "página da seção" },
  despesas: { criterio: "4.1", nome: "Despesas", pagina: "página da seção" },
  rreo: { criterio: "11.6", nome: "RREO", pagina: "página da seção" },
  rgf: { criterio: "11.5", nome: "RGF", pagina: "página da seção" },
  ldo: { criterio: "11.9", nome: "LDO", pagina: "página da seção" },
  loa: { criterio: "11.10", nome: "LOA", pagina: "página da seção" },
  ppa: { criterio: "11.8", nome: "PPA", pagina: "página da seção" },
  e_sic: { criterio: "12.3", nome: "e-SIC", pagina: "página" },
  ouvidoria: { criterio: "14.2", nome: "Ouvidoria", pagina: "canal eletrônico" },
  lgpd: { criterio: "15.1", nome: "Encarregado de dados (LGPD)", pagina: "página" },
};

const ITENS_FIXOS: Record<string, string> = {
  site: "1.1 — Sítio oficial no ar",
  plataforma: "Fornecedores do portal",
  menu_transparencia: "Links do menu de transparência",
  "ldo:exercicio_vigente": "11.9 — LDO do exercício vigente",
  "loa:exercicio_vigente": "11.10 — LOA do exercício vigente",
  "ppa:exercicio_vigente": "11.8 — PPA vigente",
};

const ASPECTOS: Record<string, string> = {
  atualidade: "atualidade",
  serie_historica: "série histórica",
  anexos: "anexos",
};

export function nomeDoItem(item: string): string {
  const fixo = ITENS_FIXOS[item];
  if (fixo) return fixo;

  const [prefixo, resto] = item.split(":") as [string, string | undefined];
  if (resto === undefined) return item;

  if (prefixo === "pagina" || prefixo === "atalho") {
    const categoria = CATEGORIAS[resto];
    if (!categoria) return item;
    const descricao = prefixo === "pagina" ? categoria.pagina : "link quebrado para a página";
    return `${categoria.criterio} — ${categoria.nome}: ${descricao}`;
  }

  const categoria = CATEGORIAS[prefixo];
  const aspecto = ASPECTOS[resto];
  if (categoria && aspecto) return `${categoria.criterio} — ${categoria.nome}: ${aspecto}`;
  return item;
}

const SITUACOES: Record<ResultadoVerificacao, string> = {
  atende: "atende",
  nao_atende: "não atende",
  parcial: "parcial",
  nao_verificado: "não verificado",
};

export function situacaoPorExtenso(resultado: ResultadoVerificacao): string {
  return SITUACOES[resultado];
}

const FORMATO_BRASILIA = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** "2026-11-30T01:03:18.818Z" → "29/11/2026, 22:03" (horário de Brasília). */
export function dataBrasilia(iso: string): string {
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? iso : FORMATO_BRASILIA.format(data);
}

/** "2026-11-29" → "29/11/2026". */
export function dataCurtaBrasilia(aaaaMmDd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(aaaaMmDd);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : aaaaMmDd;
}

export interface Fornecedor {
  nome: string;
  papel?: string;
}

/** "Fornecedores: Fator Sistemas (transparência), IPM (e-SIC)." */
export function linhaFornecedores(fornecedores: Fornecedor[]): string {
  const textos = [
    ...new Set(fornecedores.map((f) => (f.papel ? `${f.nome} (${f.papel})` : f.nome))),
  ];
  return textos.length > 0
    ? `Fornecedores: ${textos.join(", ")}.`
    : "Fornecedores: nenhum fornecedor conhecido foi identificado no portal.";
}
