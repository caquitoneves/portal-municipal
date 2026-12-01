import { z } from "zod";

const cpfSchema = z.string().regex(/^\d{11}$/);

export class CreditorCpf {
  #digits: string;

  constructor(digits: string) {
    const cpf = cpfSchema.safeParse(digits);
    if (!cpf.success) throw new Error("CPF do credor inválido.");
    this.#digits = cpf.data;
  }

  toJSON() {
    return maskPublicText(this.#digits);
  }

  forInternalUse(options: { unmasked: true }) {
    if (options?.unmasked !== true) throw new Error("Acesso interno explícito é obrigatório.");
    return this.#digits;
  }
}

export function maskPublicText(value: string) {
  return value.replace(/(?<!\d)\d{3}\.?([0-9]{3})\.?([0-9]{3})-?\d{2}(?!\d)/g, "***.$1.$2-**");
}

export interface Scope {
  managementUnit: string;
  period: string;
}

export interface Revenue {
  item: string;
  /** Descrição do catálogo EspRec da remessa; ausente em cargas anteriores aos catálogos. */
  itemName?: string | null;
  originalForecast: number;
  forecast: number;
  collected: number;
}

export interface Expense {
  number: string;
  year: string;
  budgetUnit: string;
  agency: string;
  element: string;
  fundingSource: string;
  /** Classificação funcional do empenho (SIGA: função 478–479, subfunção 480–483). */
  function?: string | null;
  subfunction?: string | null;
  /** Descrições dos catálogos da remessa (Orgao, UnidOrca, EspDesp, Fonte). */
  agencyName?: string | null;
  budgetUnitName?: string | null;
  elementName?: string | null;
  fundingSourceName?: string | null;
  date: string;
  object: string;
  procedure: string | null;
  creditorName: string;
  creditorDocument: string | null;
  committed: number;
  settled: number;
  paid: number;
}

export interface Publication extends Scope {
  revenues: Revenue[];
  expenses: Expense[];
}

export type CanonicalExpense = Omit<Expense, "creditorDocument"> & {
  cpf: CreditorCpf | null;
  cnpj: string | null;
};
export type CanonicalPublication = Omit<Publication, "expenses"> & {
  expenses: CanonicalExpense[];
};

export function publicPublication(scope: CanonicalPublication): Publication {
  return {
    ...scope,
    expenses: scope.expenses.map(({ cpf, cnpj, ...expense }) => ({
      ...expense,
      creditorDocument: cpf?.toJSON() ?? cnpj,
    })),
  };
}

function protectExpense(expense: Expense): Expense {
  return {
    ...expense,
    object: maskPublicText(expense.object),
    procedure: expense.procedure === null ? null : maskPublicText(expense.procedure),
    creditorName: maskPublicText(expense.creditorName),
    creditorDocument:
      expense.creditorDocument === null ? null : maskPublicText(expense.creditorDocument),
  };
}

export function publicJson(scopes: readonly Publication[]) {
  return JSON.stringify(
    scopes.map((scope) => ({
      ...scope,
      expenses: scope.expenses.map(protectExpense),
    })),
  );
}

const csvCell = (value: string | number | null) => {
  const text = String(value ?? "");
  const safe =
    typeof value === "string" && /^[\s]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
};

export function publicCsv(scopes: readonly Publication[], view: "receitas" | "empenhos") {
  const income = view === "receitas";
  const rows = [
    income
      ? [
          "Unidade gestora",
          "Competência",
          "Item",
          "Previsão original (centavos)",
          "Previsão atualizada (centavos)",
          "Arrecadado (centavos)",
        ]
      : [
          "Unidade gestora",
          "Competência",
          "Empenho",
          "Exercício de origem",
          "Unidade orçamentária",
          "Órgão",
          "Elemento",
          "Fonte",
          "Data",
          "Objeto",
          "Procedimento",
          "Credor",
          "Documento",
          "Empenhado (centavos)",
          "Liquidado (centavos)",
          "Pago (centavos)",
        ],
    ...scopes.flatMap(({ managementUnit, period, revenues, expenses }) =>
      income
        ? revenues.map((r) => [
            managementUnit,
            period,
            r.item,
            r.originalForecast,
            r.forecast,
            r.collected,
          ])
        : expenses
            .map(protectExpense)
            .map((r) => [
              managementUnit,
              period,
              r.number,
              r.year,
              r.budgetUnit,
              r.agency,
              r.element,
              r.fundingSource,
              r.date,
              r.object,
              r.procedure,
              r.creditorName,
              r.creditorDocument,
              r.committed,
              r.settled,
              r.paid,
            ]),
    ),
  ];
  return rows.map((row) => row.map(csvCell).join(";")).join("\r\n") + "\r\n";
}
