import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPO_ROOT } from "../util/repo-root.ts";
import {
  extrairPeriodos,
  prazoPublicacao,
  tipoDoRgf,
  ultimoPeriodoExigivel,
  verificarAtualidade,
  verificarSerieHistorica,
} from "./rreo-rgf.ts";

const FIXTURES = join(REPO_ROOT, "apps/diag/test/fixtures/pilotos");

function lerFixture(caminho: string): string {
  return readFileSync(join(FIXTURES, caminho), "utf8");
}

const COLETADO_EM = "2026-11-29T20:00:00.000Z";
const HOJE = new Date(2026, 10, 29);

function pagina(url: string, conteudoEstavel = true) {
  return { url, coletadoEm: COLETADO_EM, conteudoEstavel };
}

describe("prazoPublicacao / ultimoPeriodoExigivel", () => {
  it("bimestre: prazo e 30 dias apos o fim do periodo (fim de mes correto, incl. fevereiro)", () => {
    expect(prazoPublicacao("bimestre", 2026, 1).toISOString().slice(0, 10)).toBe("2026-03-30");
    expect(prazoPublicacao("bimestre", 2026, 4)).toEqual(new Date(2026, 8, 30));
  });

  it("quadrimestre: prazo e 30 dias apos o fim do periodo", () => {
    expect(prazoPublicacao("quadrimestre", 2026, 1)).toEqual(new Date(2026, 4, 30));
  });

  it("acha o ultimo bimestre exigivel, respeitando os 30 dias de prazo (achado real: 5º bimestre 2026 ainda nao vencia em 29/11/2026)", () => {
    expect(ultimoPeriodoExigivel("bimestre", HOJE)).toEqual({ ano: 2026, periodo: 4 });
  });

  it("acha o ultimo quadrimestre exigivel", () => {
    expect(ultimoPeriodoExigivel("quadrimestre", HOJE)).toEqual({ ano: 2026, periodo: 2 });
  });
});

describe("extrairPeriodos", () => {
  it("estrategia data-title (achado real: SAI/Aiquara usa data-title em vez da ordem das colunas)", () => {
    const html = lerFixture("aiquara/rreo.html");
    const periodos = extrairPeriodos(html);

    expect(periodos.length).toBeGreaterThan(0);
    expect(periodos.every((p) => p.tipo === "bimestre")).toBe(true);
    expect(periodos).toContainEqual({
      tipo: "bimestre",
      periodo: 2,
      ano: 2026,
      publicadoEm: "2026-05-25",
      trecho: "2º BIMESTRE 2026",
    });
  });

  it("estrategia de tabela generica (achado real: IPM/Souto Soares poe periodo+ano na mesma celula)", () => {
    const html = lerFixture("souto-soares/gestaofiscal-rreo.html");
    const periodos = extrairPeriodos(html);

    expect(periodos).toContainEqual({
      tipo: "quadrimestre",
      periodo: 4,
      ano: 2026,
      publicadoEm: "2026-09-22",
      trecho: "RREO - 4º QUADRIMESTRE -2026",
    });
    expect(periodos).toContainEqual({
      tipo: "bimestre",
      periodo: 1,
      ano: 2026,
      publicadoEm: expect.any(String),
      trecho: expect.stringContaining("1º BIMESTRE"),
    });
    // "RREO 5 BIMESTRE - 2025" (sem o "º") tambem precisa ser reconhecido.
    expect(periodos.some((p) => p.tipo === "bimestre" && p.periodo === 5 && p.ano === 2025)).toBe(
      true,
    );
  });

  it("variantes sem acento/sem dash de 'RGF - Nº QUADRIMESTRE ANO' tambem sao reconhecidas", () => {
    const html = lerFixture("souto-soares/gestaofiscal-rgf.html");
    const periodos = extrairPeriodos(html);

    expect(
      periodos.some((p) => p.tipo === "quadrimestre" && p.periodo === 1 && p.ano === 2022),
    ).toBe(true);
    expect(
      periodos.some((p) => p.tipo === "quadrimestre" && p.periodo === 2 && p.ano === 2022),
    ).toBe(true);
  });

  it(
    "Ibitiara: a seção de RREO lista cada relatório com a edição do Diário em que saiu; " +
      "os períodos e as datas são lidos dos cartões",
    () => {
      // Antes do 5.5 este teste esperava nenhum período, supondo que a página
      // fosse só uma lista de edições do Diário. É a própria seção de RREO
      // (mesma URL de ibitiara/rreo-cartoes.html), e o RREO de Ibitiara saía
      // "não verificado" por causa dessa suposição.
      const html = lerFixture("ibitiara/rreo-diario.html");
      const periodos = extrairPeriodos(html);
      expect(periodos).toHaveLength(15);
      expect(periodos.every((p) => p.tipo === "bimestre" && p.publicadoEm !== null)).toBe(true);
    },
  );
});

describe("verificarAtualidade", () => {
  it(
    "ausência de verdade continua nao_atende: a listagem real de Souto Soares sem o item " +
      'com rótulo trocado ("RREO - 4º QUADRIMESTRE -2026") não tem o 4º bimestre de 2026',
    () => {
      // Antes do 5.12 este teste esperava nao_atende com a listagem inteira: era
      // a acusação falsa. A linha do rótulo trocado é removida aqui para provar
      // que uma ausência real ainda é apontada.
      const html = lerFixture("souto-soares/gestaofiscal-rreo.html")
        .split(/(?=<tr)/)
        .filter((pedaco) => !pedaco.includes("4º QUADRIMESTRE -2026"))
        .join("");
      expect(html).not.toContain("4º QUADRIMESTRE -2026");
      const periodos = extrairPeriodos(html);
      const evidencia = verificarAtualidade(
        periodos,
        "bimestre",
        "rreo",
        pagina("https://www.soutosoares.ba.gov.br/transparencia/gestaofiscal.php?id=rreo"),
        HOJE,
      );

      expect(evidencia).toMatchObject({ item: "rreo:atualidade", resultado: "nao_atende" });
      expect(evidencia.trecho).toContain("4º bimestre de 2026");
    },
  );

  it(
    "teste de regressao (achado real: Souto Soares) -- o 2º quadrimestre de 2026 (RGF), exigivel " +
      "desde 30/09/2026, nao aparece na listagem: nao_atende",
    () => {
      const periodos = extrairPeriodos(lerFixture("souto-soares/gestaofiscal-rgf.html"));
      const evidencia = verificarAtualidade(
        periodos,
        "quadrimestre",
        "rgf",
        pagina("https://www.soutosoares.ba.gov.br/transparencia/gestaofiscal.php?id=rgf"),
        HOJE,
      );

      expect(evidencia).toMatchObject({ item: "rgf:atualidade", resultado: "nao_atende" });
    },
  );

  it("atende quando o periodo exigivel foi publicado dentro do prazo", () => {
    const periodos = [
      { tipo: "bimestre" as const, periodo: 4, ano: 2026, publicadoEm: "2026-09-20", trecho: "x" },
    ];
    const evidencia = verificarAtualidade(
      periodos,
      "bimestre",
      "rreo",
      pagina("https://x/rreo"),
      HOJE,
    );
    expect(evidencia.resultado).toBe("atende");
  });

  it("parcial quando o periodo exigivel foi publicado, mas depois do prazo", () => {
    const periodos = [
      { tipo: "bimestre" as const, periodo: 4, ano: 2026, publicadoEm: "2026-10-05", trecho: "x" },
    ];
    const evidencia = verificarAtualidade(
      periodos,
      "bimestre",
      "rreo",
      pagina("https://x/rreo"),
      HOJE,
    );
    expect(evidencia.resultado).toBe("parcial");
  });

  it("nao_verificado quando o conteudo nao foi confirmado estavel, mesmo com periodos extraidos", () => {
    const periodos = [
      { tipo: "bimestre" as const, periodo: 1, ano: 2026, publicadoEm: "2026-03-01", trecho: "x" },
    ];
    const evidencia = verificarAtualidade(
      periodos,
      "bimestre",
      "rreo",
      pagina("https://x/rreo", false),
      HOJE,
    );
    expect(evidencia.resultado).toBe("nao_verificado");
  });

  it("nao_verificado (nunca nao_atende) quando nenhum periodo foi reconhecido na pagina", () => {
    const evidencia = verificarAtualidade([], "bimestre", "rreo", pagina("https://x/rreo"), HOJE);
    expect(evidencia.resultado).toBe("nao_verificado");
  });
});

describe("verificarSerieHistorica", () => {
  it(
    "teste de regressao (achado real: Souto Soares RREO) -- 2023 incompleto (so 5º e 6º " +
      "bimestre), 2024 e 2025 completos: parcial, nunca nao_atende so por uma lacuna",
    () => {
      const periodos = extrairPeriodos(lerFixture("souto-soares/gestaofiscal-rreo.html"));
      const evidencia = verificarSerieHistorica(
        periodos,
        "bimestre",
        "rreo",
        pagina("https://www.soutosoares.ba.gov.br/transparencia/gestaofiscal.php?id=rreo"),
        2026,
      );

      expect(evidencia).toMatchObject({ item: "rreo:serie_historica", resultado: "parcial" });
      expect(evidencia.trecho).toContain("2023: 2/6");
      expect(evidencia.trecho).toContain("2024: 6/6");
      expect(evidencia.trecho).toContain("2025: 6/6");
    },
  );

  it("lacuna real continua parcial: o RGF real de Souto Soares sem o 2º quadrimestre de 2025", () => {
    // Antes do 5.5 este teste esperava parcial com a listagem inteira: era a
    // conclusão falsa ("SEGUNDO QUADRIMESTRE" e "QUADIMESTRE" não eram
    // lidos). A linha do 2º quadrimestre de 2025 é removida aqui para provar
    // que uma lacuna real ainda é apontada.
    const html = lerFixture("souto-soares/gestaofiscal-rgf.html")
      .split(/(?=<tr)/)
      .filter((linha) => !linha.includes("SEGUNDO QUADRIMESTRE - 2025"))
      .join("");
    expect(html).not.toContain("SEGUNDO QUADRIMESTRE - 2025");
    const periodos = extrairPeriodos(html);
    const evidencia = verificarSerieHistorica(
      periodos,
      "quadrimestre",
      "rgf",
      pagina("https://www.soutosoares.ba.gov.br/transparencia/gestaofiscal.php?id=rgf"),
      2026,
    );

    expect(evidencia).toMatchObject({ item: "rgf:serie_historica", resultado: "parcial" });
  });

  it("atende quando os 3 anos anteriores estao completos", () => {
    const periodos = [2023, 2024, 2025].flatMap((ano) =>
      [1, 2, 3, 4, 5, 6].map((periodo) => ({
        tipo: "bimestre" as const,
        periodo,
        ano,
        publicadoEm: null,
        trecho: "x",
      })),
    );
    const evidencia = verificarSerieHistorica(
      periodos,
      "bimestre",
      "rreo",
      pagina("https://x/rreo"),
      2026,
    );
    expect(evidencia.resultado).toBe("atende");
  });

  it("nao_atende quando nenhum dos 3 anos anteriores tem um unico periodo", () => {
    const periodos = [
      { tipo: "bimestre" as const, periodo: 1, ano: 2026, publicadoEm: null, trecho: "x" },
    ];
    const evidencia = verificarSerieHistorica(
      periodos,
      "bimestre",
      "rreo",
      pagina("https://x/rreo"),
      2026,
    );
    expect(evidencia.resultado).toBe("nao_atende");
  });

  it("nao_verificado quando nenhum periodo foi reconhecido na pagina", () => {
    const evidencia = verificarSerieHistorica(
      [],
      "bimestre",
      "rreo",
      pagina("https://x/rreo"),
      2026,
    );
    expect(evidencia.resultado).toBe("nao_verificado");
  });
});

describe("rótulo trocado na listagem do RREO (fixture real de Souto Soares)", () => {
  const html = readFileSync(
    join(REPO_ROOT, "apps/diag/test/fixtures/pilotos/souto-soares/gestaofiscal-rreo.html"),
    "utf8",
  );
  const pagina = {
    url: "https://www.soutosoares.ba.gov.br/transparencia/gestaofiscal.php?id=rreo",
    coletadoEm: "2026-11-29T19:59:43.277Z",
    conteudoEstavel: true,
  };

  // Erro real (29/11/2026): "O 4º bimestre de 2026 ... não está na listagem".
  // Está: a prefeitura publicou em 22/09/2026 como "RREO - 4º QUADRIMESTRE
  // -2026" (não existe 4º quadrimestre). Atualidade do RREO: Cartilha PNTP
  // 2026, p. 148.
  it("não acusa ausência quando há um item do mesmo número e ano com o rótulo trocado", () => {
    const evidencia = verificarAtualidade(
      extrairPeriodos(html),
      "bimestre",
      "rreo",
      pagina,
      new Date(2026, 10, 29),
    );

    expect(evidencia.resultado).toBe("nao_verificado");
    expect(evidencia.trecho).toContain("4º QUADRIMESTRE");
    expect(evidencia.trecho).toContain("22/09/2026");
  });
});

describe("RGF semestral (Cartilha PNTP 2026, p. 147)", () => {
  // Municípios com até 50 mil habitantes podem publicar o RGF por semestre
  // (prazo: 30 dias após o fim do semestre). Ainda não há caso real nos
  // pilotos: a listagem abaixo é SINTÉTICA, no layout real da IPM (Souto
  // Soares: Nome | Data | Republicação | Link | Anexo).
  function listagemIpm(linhas: Array<[string, string]>): string {
    const tr = linhas
      .map(
        ([nome, data]) =>
          `<tr><td>${nome}</td><td>${data}</td><td>não</td><td></td><td>Anexo</td></tr>`,
      )
      .join("");
    return `<table><tbody>${tr}</tbody></table>`;
  }
  const pagina = {
    url: "https://exemplo.ba.gov.br/transparencia/gestaofiscal.php?id=rgf",
    coletadoEm: "2026-11-29T12:00:00Z",
    conteudoEstavel: true,
  };
  const hoje = new Date(2026, 10, 29);

  it("listagem semestral: o 1º semestre de 2026 em dia não vira 2º quadrimestre ausente", () => {
    const periodos = extrairPeriodos(
      listagemIpm([
        ["RGF - 1º SEMESTRE - 2026", "25/07/2026"],
        ["RGF - 2º SEMESTRE - 2025", "28/01/2026"],
        ["RGF - 1º SEMESTRE - 2025", "29/07/2025"],
      ]),
    );

    expect(tipoDoRgf(periodos)).toBe("semestre");
    expect(verificarAtualidade(periodos, tipoDoRgf(periodos), "rgf", pagina, hoje)).toMatchObject({
      resultado: "atende",
    });
  });

  it("série histórica aceita a troca de quadrimestral para semestral no meio do caminho", () => {
    const periodos = extrairPeriodos(
      listagemIpm([
        ["RGF - 2º SEMESTRE - 2025", "28/01/2026"],
        ["RGF - 1º SEMESTRE - 2025", "29/07/2025"],
        ["RGF - 3º QUADRIMESTRE - 2024", "29/01/2025"],
        ["RGF - 2º QUADRIMESTRE - 2024", "27/09/2024"],
        ["RGF - 1º QUADRIMESTRE - 2024", "28/05/2024"],
        ["RGF - 3º QUADRIMESTRE - 2023", "29/01/2024"],
        ["RGF - 2º QUADRIMESTRE - 2023", "27/09/2023"],
        ["RGF - 1º QUADRIMESTRE - 2023", "28/05/2023"],
      ]),
    );

    expect(
      verificarSerieHistorica(periodos, tipoDoRgf(periodos), "rgf", pagina, 2026),
    ).toMatchObject({ resultado: "atende" });
  });

  it("a listagem real de Souto Soares continua quadrimestral", () => {
    const periodos = extrairPeriodos(lerFixture("souto-soares/gestaofiscal-rgf.html"));
    expect(tipoDoRgf(periodos)).toBe("quadrimestre");
  });
});

describe("texto da ausência na atualidade (fixture real de Aiquara)", () => {
  // Pedido do fundador (29/11/2026): dizer o que a seção tem e listar todos os
  // períodos exigíveis ausentes do ano. Seção própria: Cartilha PNTP 2026, p. 44.
  it("lista os bimestres exigíveis ausentes e o que a listagem tem", () => {
    const evidencia = verificarAtualidade(
      extrairPeriodos(lerFixture("aiquara/rreo.html")),
      "bimestre",
      "rreo",
      pagina("https://transparencia.aiquara.ba.gov.br/rreo"),
      HOJE,
    );

    expect(evidencia.resultado).toBe("nao_atende");
    expect(evidencia.trecho).toBe(
      "O 4º bimestre de 2026, exigível desde 30/09/2026, não está na seção de RREO do portal " +
        "(a listagem tem só o 2º bimestre de 2026). Bimestres exigíveis de 2026 ausentes: 1º, 3º e 4º. " +
        "A Cartilha PNTP exige a publicação na seção própria do portal (p. 44).",
    );
  });
});
