import { describe, expect, it } from "vitest";
import {
  resumoDiario,
  resumoLicitacoes,
  resumoProtocolo,
  resumoRadar,
  resumoTransparencia,
} from "./inicio-resumos.ts";

// Só os campos que os resumos leem; o resto dos contratos não importa aqui.
const como = <F extends (dados: never, ...resto: never[]) => unknown>(_: F, dados: unknown) =>
  dados as Parameters<F>[0];

describe("Início da Administração: resumo dos módulos de gestão", () => {
  it("Radar: nota, pendências e só os riscos dos próximos 30 dias", () => {
    const dados = como(resumoRadar, {
      brokenLinks: [],
      current: {
        score: 33.333,
        items: [
          { id: "receitas", level: "automatic", status: "failed" },
          { id: "rreo", level: "documental", status: "missing" },
          { id: "sic-contato", level: "automatic", status: "passed" },
          { id: "pncp", level: "automatic", status: "outside" },
        ],
        // Calendário completo: o RREO em 52 dias não é risco próximo.
        alerts: [{ key: "rreo:2026:12", kind: "rreo", daysLeft: 52 }],
      },
    });
    expect(resumoRadar(dados)).toEqual({
      numero: "33,3%",
      rotulo: "nota estimada",
      detalhe: "2 pendências · 1 risco em 30 dias",
      atencao: true,
    });
  });

  it("Transparência: cargas a publicar e a competência publicada mais recente", () => {
    const dados = como(resumoTransparencia, [
      { status: "published", scopes: [{ period: "202512" }, { period: "202601" }] },
      { status: "published", scopes: [{ period: "202412" }] },
      { status: "staged", scopes: [{ period: "202611" }] },
      { status: "rejected", scopes: [{ period: "202610" }] },
    ]);
    expect(resumoTransparencia(dados)).toMatchObject({
      numero: "1",
      rotulo: "carga a publicar",
      detalhe: "Última competência publicada: 01/2026",
      atencao: true,
    });
    expect(resumoTransparencia([])).toMatchObject({
      numero: "0",
      detalhe: "Nenhuma carga publicada",
      atencao: false,
    });
  });

  it("Diário: matérias a aprovar e edição em fechamento", () => {
    const atos = [
      { state: "submitted", used: false },
      { state: "approved", used: false },
      { state: "approved", used: true },
    ];
    const fechando = como(resumoDiario, {
      acts: atos,
      pending: { year: 2026, number: 4 },
      published: [],
    });
    expect(resumoDiario(fechando).detalhe).toBe("Edição 4/2026 em fechamento");
    const aberto = como(resumoDiario, {
      acts: atos,
      pending: null,
      published: [{ year: 2026, number: 3 }],
    });
    expect(resumoDiario(aberto)).toMatchObject({
      numero: "1",
      rotulo: "matéria a aprovar",
      detalhe: "1 matéria pronta · última edição 3/2026",
    });
  });

  it("Protocolo: concluídos não contam e o prazo vence no dia seguinte ao vencimento", () => {
    const dados = como(resumoProtocolo, {
      requests: [
        { status: "open", due: "2026-12-08" },
        { status: "waiting", due: "2026-12-09" },
        { status: "granted", due: "2026-12-01" },
      ],
    });
    expect(resumoProtocolo(dados, "2026-12-09")).toEqual({
      numero: "2",
      rotulo: "pedidos em aberto",
      detalhe: "1 com prazo vencido",
      atencao: true,
    });
  });

  it("Licitações: processos em preparo e envios com falha", () => {
    const dados = como(resumoLicitacoes, {
      processes: [{ status: "draft" }, { status: "validated" }, { status: "simulated" }],
    });
    expect(resumoLicitacoes(dados)).toEqual({
      numero: "2",
      rotulo: "processos em preparo",
      detalhe: "3 processos cadastrados",
      atencao: false,
    });
    const falha = como(resumoLicitacoes, { processes: [{ status: "error" }] });
    expect(resumoLicitacoes(falha)).toMatchObject({ detalhe: "1 envio com falha", atencao: true });
  });
});
