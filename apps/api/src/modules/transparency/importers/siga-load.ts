import { z } from "zod";
import { readSigaFile } from "./siga-file.ts";
import {
  CreditorCpf,
  maskPublicText,
  type CanonicalExpense,
  type CanonicalPublication,
  type Scope,
} from "../model.ts";

const periodSchema = z.string().regex(/^\d{4}(?:0[1-9]|1[0-2])$/);
const scopeSchema = z.object({
  managementUnit: z.string().regex(/^\d{1,4}$/),
  period: periodSchema,
});
const field = (row: Buffer, start: number, end: number) =>
  new TextDecoder("windows-1252").decode(row.subarray(start, end + 1)).trim();
const cents = (row: Buffer, start: number, end: number) => {
  const value = field(row, start, end);
  const amount = Number(value);
  if (!/^-?\d+$/.test(value) || !Number.isSafeInteger(amount))
    throw new Error("Valor em centavos inválido.");
  return amount;
};
const add = (first: number, second: number) => {
  const result = first + second;
  if (!Number.isSafeInteger(result))
    throw new Error("Total em centavos fora do intervalo suportado.");
  return result;
};
function date(row: Buffer, start: number) {
  const value = field(row, start, start + 7);
  const iso = value.slice(4) + "-" + value.slice(2, 4) + "-" + value.slice(0, 2);
  if (!/^\d{8}$/.test(value) || !z.iso.date().safeParse(iso).success)
    throw new Error("Data SIGA inválida.");
  return iso;
}
const scopeKey = ({ managementUnit, period }: Scope) => JSON.stringify([managementUnit, period]);
const expenseKey = (
  unit: string,
  expense: Pick<CanonicalExpense, "agency" | "budgetUnit" | "number" | "year">,
) => JSON.stringify([unit, expense.agency, expense.budgetUnit, expense.year, expense.number]);

interface Movement {
  period: string;
  date: string;
  amount: number;
  stage: "settled" | "paid";
}

export function decodeSigaLoad(
  files: readonly Buffer[],
  declarations: readonly Scope[],
): CanonicalPublication[] {
  const validScopes = z.array(scopeSchema).min(1).safeParse(declarations);
  if (!validScopes.success) throw new Error("Informe unidades e competências válidas.");
  const keys = validScopes.data.map(scopeKey);
  if (new Set(keys).size !== keys.length)
    throw new Error("Unidade e competência repetidas na declaração.");
  const input = files.map((bytes, index) => {
    try {
      return readSigaFile(bytes);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Formato SIGA inválido.";
      throw new Error(`Arquivo ${index + 1}: ${message}`, { cause: error });
    }
  });

  type Table = ReturnType<typeof readSigaFile>["table"];
  function read(table: Table, callback: (row: Buffer, unit: string) => void) {
    for (const file of input.filter((entry) => entry.table === table)) {
      for (const [index, row] of file.records.entries()) {
        try {
          callback(row, file.managementUnit);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Campo SIGA inválido.";
          throw new Error(`${table}, registro ${index + 2}: ${message}`, { cause: error });
        }
      }
    }
  }
  function requireUnit(unit: string, fromRecord: string) {
    if (unit !== fromRecord) throw new Error("Unidade gestora diverge do cabeçalho.");
  }
  function period(row: Buffer, start: number) {
    const parsed = periodSchema.safeParse(field(row, start, start + 5));
    if (!parsed.success) throw new Error("Competência SIGA inválida.");
    return parsed.data;
  }

  const revenues = new Map<
    string,
    {
      unit: string;
      year: string;
      item: string;
      original: number;
      changes: { period: string; amount: number; forecast: boolean }[];
    }
  >();
  const revenueKey = (unit: string, year: string, item: string, criterion: string) =>
    JSON.stringify([unit, year, item, criterion]);
  read("PrevRec", (row, unit) => {
    requireUnit(unit, field(row, 5, 8));
    const year = field(row, 1, 4),
      item = field(row, 9, 26);
    const key = revenueKey(unit, year, item, field(row, 43, 46));
    if (revenues.has(key)) throw new Error("Previsão de receita duplicada.");
    revenues.set(key, { unit, year, item, original: cents(row, 27, 42), changes: [] });
  });
  read("AprevRec", (row, unit) => {
    requireUnit(unit, field(row, 5, 8));
    const month = period(row, 44);
    const entry = revenues.get(
      revenueKey(unit, field(row, 1, 4), field(row, 9, 26), field(row, 50, 53)),
    );
    const direction = field(row, 27, 27);
    if (!entry || entry.year !== month.slice(0, 4) || !["1", "2"].includes(direction)) {
      throw new Error("Alteração sem previsão de origem válida.");
    }
    entry.changes.push({
      period: month,
      amount: (direction === "2" ? -1 : 1) * cents(row, 28, 43),
      forecast: true,
    });
  });
  const collections = new Map<
    string,
    { balance: number; entry: NonNullable<ReturnType<typeof revenues.get>> }
  >();
  read("RecArrec", (row, unit) => {
    requireUnit(unit, field(row, 1, 4));
    const month = period(row, 23),
      item = field(row, 5, 22),
      criterion = field(row, 87, 90);
    const key = revenueKey(unit, month.slice(0, 4), item, criterion);
    const origin = date(row, 79);
    const entry = revenues.get(key) ?? {
      unit,
      year: month.slice(0, 4),
      item,
      original: 0,
      changes: [],
    };
    revenues.set(key, entry);
    const id = JSON.stringify([
      unit,
      item,
      field(row, 29, 62),
      origin,
      criterion,
      field(row, 346, 349),
    ]);
    const amount = cents(row, 63, 78);
    if (collections.has(id) || amount < 0) throw new Error("Arrecadação duplicada ou inválida.");
    collections.set(id, { balance: amount, entry });
    entry.changes.push({ period: month, amount, forecast: false });
  });
  read("EstorRec", (row, unit) => {
    requireUnit(unit, field(row, 1, 4));
    const month = period(row, 23);
    const id = JSON.stringify([
      unit,
      field(row, 5, 22),
      field(row, 29, 62),
      date(row, 63),
      field(row, 95, 98),
      field(row, 354, 357),
    ]);
    date(row, 87);
    const amount = cents(row, 71, 86);
    const original = collections.get(id);
    if (!original || amount < 0 || amount > original.balance)
      throw new Error("Estorno de receita sem saldo de origem.");
    original.balance -= amount;
    original.entry.changes.push({ period: month, amount: -amount, forecast: false });
  });

  // Catálogos da remessa: descrições por gestora, exercício e código. Ausentes,
  // a consulta mostra só o código; divergentes, a carga é recusada.
  const catalog = new Map<string, string>();
  const catalogKey = (kind: string, unit: string, year: string, code: string) =>
    JSON.stringify([kind, unit, year, code]);
  function describe(kind: string, unit: string, year: string, code: string, text: string) {
    const key = catalogKey(kind, unit, year, code);
    const name = maskPublicText(text);
    if (!code || !name) throw new Error("Catálogo sem código ou descrição.");
    if (catalog.has(key) && catalog.get(key) !== name)
      throw new Error("Catálogo com descrições divergentes.");
    catalog.set(key, name);
  }
  const named = (kind: string, unit: string, year: string, code: string) =>
    catalog.get(catalogKey(kind, unit, year, code)) ?? null;
  read("Orgao", (row, unit) => {
    requireUnit(unit, field(row, 5, 8));
    describe("orgao", unit, field(row, 1, 4), field(row, 9, 12), field(row, 13, 62));
  });
  read("UnidOrca", (row, unit) => {
    requireUnit(unit, field(row, 5, 8));
    const year = field(row, 1, 4);
    describe(
      "unidade",
      unit,
      year,
      field(row, 69, 72) + ":" + field(row, 9, 12),
      field(row, 13, 62),
    );
  });
  read("EspDesp", (row, unit) => {
    requireUnit(unit, field(row, 1, 4));
    describe("elemento", unit, field(row, 121, 124), field(row, 5, 12), field(row, 21, 120));
  });
  read("Fonte", (row, unit) => {
    requireUnit(unit, field(row, 1, 4));
    describe("fonte", unit, field(row, 93, 96), field(row, 9, 12), field(row, 13, 92));
  });
  read("EspRec", (row, unit) => {
    requireUnit(unit, field(row, 1, 4));
    describe("receita", unit, field(row, 185, 188), field(row, 5, 22), field(row, 23, 172));
  });

  const procedures = new Map<string, string>();
  read("Licitaca", (row, unit) => {
    requireUnit(unit, field(row, 1, 4));
    const id = JSON.stringify([unit, field(row, 5, 40)]);
    const modality = field(row, 463, 464),
      number = field(row, 483, 498);
    if (!modality || !number || procedures.has(id))
      throw new Error("Procedimento duplicado ou incompleto.");
    procedures.set(id, maskPublicText(`${modality} · ${number}`));
  });
  const expenses = new Map<
    string,
    { unit: string; period: string; expense: CanonicalExpense; movements: Movement[] }
  >();
  read("Empenho", (row, unit) => {
    requireUnit(unit, field(row, 1, 4));
    const identity = {
      number: field(row, 9, 18),
      year: field(row, 55, 58),
      budgetUnit: field(row, 5, 8),
      agency: field(row, 457, 460),
    };
    const id = expenseKey(unit, identity);
    const month = period(row, 436),
      document = field(row, 442, 455);
    const person = field(row, 456, 456);
    const process = field(row, 19, 54);
    const procedure = procedures.get(JSON.stringify([unit, process])) ?? null;
    const committed = cents(row, 90, 105);
    if (
      expenses.has(id) ||
      !identity.number ||
      identity.year !== month.slice(0, 4) ||
      committed < 0 ||
      (field(row, 489, 489) === "S" && !procedure)
    )
      throw new Error("Empenho duplicado, inválido ou sem procedimento obrigatório.");
    const documentValid =
      person === "2" ? /^\d{14}$/.test(document) : person === "1" && /^\d{11}$/.test(document);
    if (!documentValid) throw new Error("Documento do credor inválido.");
    // Credor é campo obrigatório da consulta pública (spec D1, seção 3: vínculo
    // obrigatório ausente é recusado). A mensagem nunca repete dados do registro.
    if (!field(row, 386, 435)) throw new Error("Credor do empenho ausente.");
    expenses.set(id, {
      unit,
      period: month,
      movements: [],
      expense: {
        ...identity,
        date: date(row, 362),
        element: field(row, 82, 89),
        fundingSource: field(row, 64, 67),
        function: field(row, 478, 479) || null,
        subfunction: field(row, 480, 483) || null,
        agencyName: named("orgao", unit, identity.year, identity.agency),
        budgetUnitName: named(
          "unidade",
          unit,
          identity.year,
          identity.agency + ":" + identity.budgetUnit,
        ),
        elementName: named("elemento", unit, identity.year, field(row, 82, 89)),
        fundingSourceName: named("fonte", unit, identity.year, field(row, 64, 67)),
        object: maskPublicText(field(row, 106, 360)),
        creditorName: maskPublicText(field(row, 386, 435)),
        procedure,
        cpf: person === "1" ? new CreditorCpf(document) : null,
        cnpj: person === "2" ? document : null,
        committed,
        settled: 0,
        paid: 0,
      },
    });
  });

  const seenMovements = new Set<string>();
  function stage(table: "LiqEmp" | "PagEmp2", kind: Movement["stage"]) {
    read(table, (row, unit) => {
      const settlement = kind === "settled";
      requireUnit(unit, settlement ? field(row, 15, 18) : field(row, 1, 4));
      const identity = settlement
        ? {
            budgetUnit: field(row, 1, 4),
            number: field(row, 5, 14),
            year: field(row, 43, 46),
            agency: field(row, 53, 56),
          }
        : {
            budgetUnit: field(row, 5, 8),
            number: field(row, 9, 18),
            year: field(row, 27, 30),
            agency: field(row, 116, 119),
          };
      const key = expenseKey(unit, identity);
      const entry = expenses.get(key);
      if (!entry) throw new Error("Movimento sem empenho de origem.");
      const day = date(row, 19);
      const month = period(row, settlement ? 47 : 110);
      const amount = settlement ? cents(row, 27, 42) : cents(row, 31, 46);
      const id = JSON.stringify([kind, key, day, month, settlement ? "" : field(row, 120, 129)]);
      if (seenMovements.has(id)) throw new Error("Movimento de despesa duplicado.");
      seenMovements.add(id);
      entry.movements.push({ date: day, period: month, amount, stage: kind });
    });
  }
  stage("LiqEmp", "settled");
  stage("PagEmp2", "paid");

  for (const { expense, movements, period: origin } of expenses.values()) {
    const periods = [...new Set(movements.map((m) => m.period))].sort();
    let settled = 0,
      paid = 0;
    for (const month of periods) {
      for (const movement of movements.filter((m) => m.period === month)) {
        if (movement.stage === "settled") settled = add(settled, movement.amount);
        else paid = add(paid, movement.amount);
      }
      if (
        month < origin ||
        settled < 0 ||
        paid < 0 ||
        expense.committed < settled ||
        settled < paid
      ) {
        throw new Error("Totais do empenho não conciliam na mesma competência acumulada.");
      }
    }
  }

  return validScopes.data.map((scope) => {
    const { managementUnit: unit, period: month } = scope;
    const byItem = new Map<string, CanonicalPublication["revenues"][number]>();
    for (const revenue of revenues.values()) {
      if (revenue.unit !== unit) continue;
      const annual = revenue.year === month.slice(0, 4);
      const flows = revenue.changes.filter((c) =>
        c.forecast ? annual && c.period <= month : c.period === month,
      );
      if (!annual && !flows.length) continue;
      const total = byItem.get(revenue.item) ?? {
        item: revenue.item,
        itemName: named("receita", unit, revenue.year, revenue.item),
        originalForecast: 0,
        forecast: 0,
        collected: 0,
      };
      total.originalForecast = add(total.originalForecast, annual ? revenue.original : 0);
      total.forecast = add(total.forecast, annual ? revenue.original : 0);
      for (const flow of flows) {
        if (flow.forecast) total.forecast = add(total.forecast, flow.amount);
        else total.collected = add(total.collected, flow.amount);
      }
      byItem.set(revenue.item, total);
    }
    const rows = [...expenses.values()]
      .filter(
        (entry) =>
          entry.unit === unit &&
          (entry.period === month || entry.movements.some((m) => m.period === month)),
      )
      .map(({ expense, period: origin, movements }) => ({
        ...expense,
        committed: origin === month ? expense.committed : 0,
        settled: movements
          .filter((m) => m.period === month && m.stage === "settled")
          .reduce((total, m) => add(total, m.amount), 0),
        paid: movements
          .filter((m) => m.period === month && m.stage === "paid")
          .reduce((total, m) => add(total, m.amount), 0),
      }));
    if (!input.some((file) => file.managementUnit === unit) || (!rows.length && !byItem.size)) {
      throw new Error("Unidade e competência declaradas sem dados de origem.");
    }
    return { ...scope, revenues: [...byItem.values()], expenses: rows };
  });
}
