import { describe, expect, it } from "vitest";
import {
  candidatoEmail,
  executarLote,
  montarCsvLote,
  montarResumoLote,
  parseArquivoLote,
  portalBloqueado,
  type AlvoLote,
  type ExecucaoUnica,
} from "./lote.ts";
import { calcularEssenciaisPendentes } from "./pntp/resultado-oficial.ts";
import { comandoManterAcordado } from "./util/manter-acordado.ts";

describe("parseArquivoLote", () => {
  it("lê ibge e url com ';', URL vazia vira ausente, ignora BOM, comentários e linhas em branco", () => {
    const alvos = parseArquivoLote(
      String.fromCharCode(0xfeff) +
        "ibge;url\r\n# pilotos\r\n2924306;\r\n\r\n2930808;https://www.soutosoares.ba.gov.br\r\n",
    );

    expect(alvos).toEqual([
      { ibge: "2924306", url: undefined },
      { ibge: "2930808", url: "https://www.soutosoares.ba.gov.br" },
    ]);
  });

  it("aceita ',' como separador, colunas em outra ordem e só a coluna ibge", () => {
    expect(parseArquivoLote("url,ibge\nhttps://a.example.com,2924306")).toEqual([
      { ibge: "2924306", url: "https://a.example.com" },
    ]);
    expect(parseArquivoLote("IBGE\n2924306\n2900603")).toEqual([
      { ibge: "2924306", url: undefined },
      { ibge: "2900603", url: undefined },
    ]);
  });

  it("aponta a linha de um código IBGE inválido", () => {
    expect(() => parseArquivoLote("ibge\n2924306\n29243")).toThrow(/linha 3: código IBGE/);
  });

  it("rejeita URL inválida, IBGE repetido, cabeçalho sem ibge e arquivo sem alvos", () => {
    expect(() => parseArquivoLote("ibge;url\n2924306;nao-e-url")).toThrow(/URL inválida/);
    expect(() => parseArquivoLote("ibge\n2924306\n2924306")).toThrow(/repetido/);
    expect(() => parseArquivoLote("codigo\n2924306")).toThrow(/sem a coluna 'ibge'/);
    expect(() => parseArquivoLote("ibge\n")).toThrow(/sem nenhuma prefeitura/);
    expect(() => parseArquivoLote("")).toThrow(/vazio/);
  });
});

// Contagens e percentuais reais dos lotes de 30/11/2026 (resumo.json de cada
// cidade e CSV oficial do PNTP 2026).
const real = {
  lagoaReal: { atende: 0, nao_atende: 0, parcial: 0, nao_verificado: 19 }, // essenciais 97,37%
  pintadas: { atende: 2, nao_atende: 0, parcial: 2, nao_verificado: 5 }, // essenciais 76,32%
  ibirapua: { atende: 10, nao_atende: 0, parcial: 0, nao_verificado: 6 }, // essenciais 97,37%
  apuarema: { atende: 14, nao_atende: 0, parcial: 0, nao_verificado: 3 }, // essenciais 100%
  prado: { atende: 3, nao_atende: 0, parcial: 0, nao_verificado: 7 }, // 70% sem verificar
};
const GUAJERU =
  "A página inicial não terminou de carregar em 30 s (o conteúdo começou a chegar, mas a navegação não terminou)";
const execucao = (patch: Partial<ExecucaoUnica> = {}): ExecucaoUnica => ({
  municipio: "M",
  outDir: "out/m",
  motivoFalhaColeta: null,
  ...patch,
});

describe("executarLote", () => {
  const alvos: AlvoLote[] = [{ ibge: "2924306" }, { ibge: "2900603" }, { ibge: "2930808" }];

  it("roda um por vez, na ordem; um erro não interrompe; incompleta roda de novo no fim", async () => {
    const ordem: string[] = [];
    let emAndamento = 0;

    const situacoes = await executarLote(
      alvos,
      async (alvo) => {
        emAndamento++;
        expect(emAndamento).toBe(1);
        ordem.push(alvo.ibge);
        await new Promise((r) => setTimeout(r, 5));
        emAndamento--;
        if (alvo.ibge === "2900603") throw new Error("portal fora do ar");
        return execucao({
          municipio: `M${alvo.ibge}`,
          outDir: `out/${alvo.ibge}`,
          motivoFalhaColeta: alvo.ibge === "2930808" ? "timeout" : null,
        });
      },
      () => {},
    );

    expect(ordem).toEqual(["2924306", "2900603", "2930808", "2930808"]);
    expect(situacoes.map((s) => [s.situacao, s.tentativas])).toEqual([
      ["concluido", 1],
      ["erro", 1],
      ["coleta_incompleta", 2],
    ]);
  });

  it("a 2ª tentativa resolve a falha passageira (Guajeru, 30/11/2026)", async () => {
    let vez = 0;
    const [guajeru] = await executarLote(
      [{ ibge: "2911659" }],
      async () =>
        execucao({ motivoFalhaColeta: vez++ === 0 ? GUAJERU : null, contagens: real.apuarema }),
      () => {},
    );
    expect(guajeru).toMatchObject({ situacao: "concluido", tentativas: 2 });
  });

  it("portal quase todo sem verificação é bloqueado, não concluído (Lagoa Real, 30/11/2026)", async () => {
    const [lagoa] = await executarLote(
      [{ ibge: "2918753" }],
      async () =>
        execucao({
          contagens: real.lagoaReal,
          essenciaisPendentes: calcularEssenciaisPendentes(97.37),
        }),
      () => {},
    );
    expect(lagoa).toMatchObject({ situacao: "portal_bloqueado", tentativas: 2 });
    expect(portalBloqueado(real.prado)).toBe(false);
  });
});

describe("candidato a e-mail", () => {
  const concluida = (contagens: ExecucaoUnica["contagens"], essenciais: number) => ({
    ibge: "0000000",
    situacao: "concluido" as const,
    municipio: "M",
    outDir: "out/m",
    tentativas: 1,
    contagens,
    essenciaisPendentes: calcularEssenciaisPendentes(essenciais),
  });

  it("portal bloqueado nunca é candidato, mesmo com essencial pendente no Radar", () => {
    const bloqueada = {
      ...concluida(real.lagoaReal, 97.37),
      situacao: "portal_bloqueado" as const,
    };
    expect(bloqueada.essenciaisPendentes).toBe(1);
    expect(candidatoEmail(bloqueada)).toEqual({
      candidato: false,
      motivo: "portal bloqueado: nunca entra como candidato",
    });
  });

  it("achado no portal ou essencial pendente no CSV rendem e-mail; nenhum dos dois, não", () => {
    expect(candidatoEmail(concluida(real.pintadas, 76.32)).candidato).toBe(true);
    expect(candidatoEmail(concluida(real.ibirapua, 97.37))).toEqual({
      candidato: true,
      motivo: "sem achado no portal; essenciais pendentes no Radar",
    });
    expect(candidatoEmail(concluida(real.apuarema, 100)).candidato).toBe(false);
  });
});

describe("resumo do lote", () => {
  it("texto sem esconder erro, coleta incompleta nem portal bloqueado", () => {
    const resumo = montarResumoLote([
      {
        ibge: "2924306",
        situacao: "concluido",
        municipio: "Piatã/BA",
        outDir: "out/piata",
        tentativas: 1,
      },
      { ibge: "2900603", situacao: "erro", motivo: "portal fora do ar", tentativas: 1 },
      {
        ibge: "2930808",
        situacao: "coleta_incompleta",
        municipio: "Souto Soares/BA",
        outDir: "out/souto",
        motivo: "timeout",
        tentativas: 2,
      },
    ]);

    expect(resumo).toContain("Lote: 1 de 3 prefeitura(s) concluída(s); 0 candidata(s) a e-mail.");
    expect(resumo).toContain("IBGE 2900603: erro, relatório não gerado (portal fora do ar)");
    expect(resumo).toContain(
      "Souto Soares/BA (2930808): relatório gerado, coleta do portal não concluída (timeout) (2ª tentativa)",
    );
  });

  it("CSV com essenciais pendentes no CSV 2026 (quantos; o CSV não diz quais)", () => {
    const csv = montarCsvLote([
      {
        ibge: "2924652",
        situacao: "concluido",
        municipio: "Pintadas/BA",
        outDir: "out/pintadas",
        tentativas: 1,
        segundos: 41,
        contagens: real.pintadas,
        essenciaisPendentes: calcularEssenciaisPendentes(76.32),
      },
    ]).split("\n");
    expect(csv[0]).toContain("essenciais_pendentes_csv_2026;candidato_email");
    expect(csv[1]).toBe(
      "Pintadas/BA;2924652;concluído;1;41;0;2;2;5;56%;9 de 38 itens (o CSV não diz quais);sim;2 achado(s) no portal e essenciais pendentes no Radar;out/pintadas",
    );
  });
});

describe("manter o notebook acordado durante o lote", () => {
  it("pede ao Windows para não suspender enquanto o processo do lote existir", () => {
    const comando = comandoManterAcordado(4321);
    // Em decimal: no PowerShell 5.1, 0x80000001 vira Int32 negativo e a chamada falha.
    expect(comando).toContain("SetThreadExecutionState([uint32]2147483649)");
    expect(comando).toContain("Get-Process -Id 4321");
  });
});
