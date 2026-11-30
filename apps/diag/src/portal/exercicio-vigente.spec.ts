import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  anosNasLinhasDoInstrumento,
  contemExercicioVigente,
  extrairAnosMencionados,
  extrairIntervalos,
  paginaConfirmaCategoria,
  pareceErroSuave,
  removerCitacoesDeLei,
} from "./exercicio-vigente.ts";

const PADROES_LDO = [/\bldo\b/i, /lei\s+de\s+diretrizes\s+or[cç]ament[aá]rias/i];
const PADROES_LOA = [/\bloa\b/i, /lei\s+or[cç]ament[aá]ria\s+anual/i];
const PADROES_PPA = [/\bppa\b/i, /plano\s+plurianual/i];

describe("extrairAnosMencionados", () => {
  it("acha anos de 4 digitos comecando em 20, sem duplicar", () => {
    expect(extrairAnosMencionados("LDO 2022, 2023, 2024 e 2027")).toEqual([2022, 2023, 2024, 2027]);
  });

  it("retorna lista vazia quando nao ha ano no texto", () => {
    expect(extrairAnosMencionados("nenhum documento disponivel")).toEqual([]);
  });
});

describe("removerCitacoesDeLei", () => {
  it(
    "remove 'Lei NNN/AAAA' antes da extracao de ano (achado real: " +
      "'LDO - 2022 Lei 598/2021' tem dois anos, so 2022 e o exercicio)",
    () => {
      expect(extrairAnosMencionados(removerCitacoesDeLei("LDO - 2022 Lei 598/2021"))).toEqual([
        2022,
      ]);
    },
  );

  it("remove tambem a grafia 'Lei nº NNN/AAAA'", () => {
    expect(extrairAnosMencionados(removerCitacoesDeLei("LDO - 2026 Lei nº 670/2025"))).toEqual([
      2026,
    ]);
  });
});

describe("extrairIntervalos", () => {
  it("acha intervalos escritos como 2022-2025 ou 2022 a 2025", () => {
    expect(extrairIntervalos("PPA 2022-2025")).toEqual([[2022, 2025]]);
    expect(extrairIntervalos("Plano Plurianual 2022 a 2025")).toEqual([[2022, 2025]]);
  });
});

describe("contemExercicioVigente", () => {
  it("LDO/LOA: atende quando o ano vigente aparece perto do nome do instrumento", () => {
    expect(contemExercicioVigente("ldo", "LDO 2026", PADROES_LDO, 2026)).toBe(true);
    expect(contemExercicioVigente("loa", "LOA 2027", PADROES_LDO, 2026)).toBe(false);
  });

  it("reproduz o achado real de Souto Soares: lista 2022, 2023, 2024 e 2027, falta 2026", () => {
    expect(contemExercicioVigente("ldo", "LDO 2022, 2023, 2024 e 2027", PADROES_LDO, 2026)).toBe(
      false,
    );
  });

  it(
    "teste de regressao (achado real: Souto Soares mistura RGF e LDO na mesma listagem) -- " +
      "um 2026 que pertence a linha do RGF nao pode contar como a LDO de 2026",
    () => {
      const html = `
        <table>
          <tr><td>RGF - 2º QUADRIMESTRE - 2026</td><td>22/09/2026</td></tr>
          <tr><td>LDO - Lei de Diretrizes Orçamentárias - 2027</td><td>22/09/2026</td></tr>
          <tr><td>LDO - 2024</td><td>04/07/2023</td></tr>
          <tr><td>LDO - 2023</td><td>27/06/2022</td></tr>
        </table>
      `;

      expect(contemExercicioVigente("ldo", html, PADROES_LDO, 2026)).toBe(false);
    },
  );

  it("atende quando o ano vigente esta na mesma linha do nome do instrumento, mesmo com outras linhas de outros documentos", () => {
    const html = `
      <table>
        <tr><td>RGF - 2026</td></tr>
        <tr><td>LDO - 2026</td></tr>
      </table>
    `;

    expect(contemExercicioVigente("ldo", html, PADROES_LDO, 2026)).toBe(true);
  });

  it("PPA: exige um intervalo explicito que contenha o ano vigente -- um ano isolado nao basta", () => {
    expect(contemExercicioVigente("ppa", "Plano Plurianual 2022-2025", PADROES_PPA, 2024)).toBe(
      true,
    );
    expect(contemExercicioVigente("ppa", "Plano Plurianual 2022-2025", PADROES_PPA, 2026)).toBe(
      false,
    );
    // ano isolado, sem intervalo: nao confirma vigencia (podia ser so a data de publicacao)
    expect(contemExercicioVigente("ppa", "PPA 2026", PADROES_PPA, 2026)).toBe(false);
  });

  it(
    "teste de regressao (achado real: 'LDO - 2022 Lei 598/2021') -- o ano da citacao da " +
      "lei nao conta como o exercicio vigente",
    () => {
      const html = "<table><tr><td>LDO - 2022 Lei 598/2021</td></tr></table>";

      expect(contemExercicioVigente("ldo", html, PADROES_LDO, 2021)).toBe(false);
      expect(contemExercicioVigente("ldo", html, PADROES_LDO, 2022)).toBe(true);
    },
  );

  it("sem estrutura de tabela, trata a pagina inteira como uma linha so", () => {
    expect(
      contemExercicioVigente("ldo", "Lei de Diretrizes Orçamentárias 2026", PADROES_LDO, 2026),
    ).toBe(true);
  });
});

describe("anosNasLinhasDoInstrumento", () => {
  it("lista so os anos das linhas que mencionam o instrumento, nao da pagina inteira", () => {
    const html = `
      <table>
        <tr><td>RGF - 2026</td></tr>
        <tr><td>LDO - 2027</td></tr>
        <tr><td>LDO - 2024</td></tr>
      </table>
    `;

    expect(anosNasLinhasDoInstrumento(html, PADROES_LDO)).toEqual([2024, 2027]);
  });

  it("nao lista o ano da citacao da lei junto com o exercicio", () => {
    const html = "<table><tr><td>LDO - 2022 Lei 598/2021</td></tr></table>";
    expect(anosNasLinhasDoInstrumento(html, PADROES_LDO)).toEqual([2022]);
  });
});

describe("paginaConfirmaCategoria", () => {
  it("confirma pelo titulo da pagina", () => {
    expect(
      paginaConfirmaCategoria("<title>Receitas | Portal da Transparência</title>", [/receita/i]),
    ).toBe(true);
  });

  it("sem titulo descritivo, confirma pelo conteudo da pagina (fallback para fornecedores como Fator Sistemas)", () => {
    expect(
      paginaConfirmaCategoria("<table><tr><td>Receita Prevista</td></tr></table>", [/receita/i]),
    ).toBe(true);
  });

  it("nao confirma uma pagina generica, sem titulo nem conteudo pertinente", () => {
    expect(paginaConfirmaCategoria("<title>Início</title><p>Bem-vindo</p>", [/receita/i])).toBe(
      false,
    );
  });
});

describe("pareceErroSuave", () => {
  it(
    "achado real: Ibitiara (SAI) leva o link de LDO/LOA a /erro/404 com HTTP 200 " +
      "(a SPA sempre responde 200; o erro e so no roteamento do cliente)",
    () => {
      expect(
        pareceErroSuave("https://www.ibitiara.ba.gov.br/erro/404", "<title>Erro 404</title>"),
      ).toBe(true);
    },
  );

  it("detecta pelo titulo da pagina mesmo quando a URL final nao denuncia o erro", () => {
    expect(
      pareceErroSuave("https://www.exemplo.gov.br/x", "<title>Página não encontrada</title>"),
    ).toBe(true);
  });

  it("nao marca uma pagina normal como erro suave", () => {
    expect(
      pareceErroSuave(
        "https://www.piata.ba.gov.br/ldo",
        "<title>Lei de Diretrizes Orçamentárias (LDO) | Portal da Transparência</title>",
      ),
    ).toBe(false);
  });
});

describe("LOA de Jitaúna (fixture real): ano da lei na coluna, exercício no texto", () => {
  const html = readFileSync(
    join(import.meta.dirname, "../../test/fixtures/pilotos/jitauna/loa.html"),
    "utf8",
  );

  // Erro real (29/11/2026): "não atende" para a LOA 2026 de Jitaúna. A linha
  // diz "Estima a receita e fixa a despesa ... para o exercício financeiro de
  // 2026", mas a coluna de ano mostra 2025, o ano da lei. A LOA do exercício
  // vigente é o que a Cartilha PNTP 2026 pede (11.10, p. 151).
  it("reconhece o exercício 2026 declarado no texto da linha", () => {
    expect(contemExercicioVigente("loa", html, PADROES_LOA, 2026)).toBe(true);
    expect(anosNasLinhasDoInstrumento(html, PADROES_LOA)).toContain(2026);
  });

  it("uma data solta na célula vizinha continua sem contar como exercício", () => {
    const linha =
      "<table><tr><td>Lei Orçamentária Anual - LOA 2025</td><td>Publicado em 22/09/2026</td></tr></table>";
    expect(contemExercicioVigente("loa", linha, PADROES_LOA, 2026)).toBe(false);
  });
});
