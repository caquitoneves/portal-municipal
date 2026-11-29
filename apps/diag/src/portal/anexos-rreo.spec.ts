import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { REPO_ROOT } from "../util/repo-root.ts";
import {
  carregarRegrasAnexosRreo,
  detectarAnexosRreo,
  detectarPeriodosNoPdf,
  listarPaginas,
  verificarAnexosRreo,
  type RegrasAnexosRreo,
} from "./anexos-rreo.ts";
import {
  extrairTextoPdf,
  paginaLegivel,
  paginasIlegiveis,
  temTextoPesquisavel,
  type TextoPdf,
} from "./pdf-texto.ts";

const PILOTOS = join(REPO_ROOT, "apps/diag/test/fixtures/pilotos");

function lerFixturePdf(
  cidade: string,
  nome: string,
): { bytes: Uint8Array; url: string; coletadoEm: string } {
  const bytes = new Uint8Array(readFileSync(join(PILOTOS, cidade, nome)));
  const meta = JSON.parse(readFileSync(join(PILOTOS, cidade, `${nome}.meta.json`), "utf8")) as {
    url: string;
    coletadoEm: string;
  };
  return { bytes, url: meta.url, coletadoEm: meta.coletadoEm };
}

const regrasRascunho = carregarRegrasAnexosRreo(
  readFileSync(join(REPO_ROOT, "rules/lrf/rreo-anexos.yaml"), "utf8"),
);
const regrasValidadas: RegrasAnexosRreo = {
  ...regrasRascunho,
  versao: "mdf-teste",
  rascunho: false,
};

describe("carregarRegrasAnexosRreo", () => {
  it("lê o arquivo real e reconhece que ainda é rascunho", () => {
    expect(regrasRascunho.rascunho).toBe(true);
    expect(regrasRascunho.bimestres1a5).toEqual([1, 2, 3, 6, 7, 8, 12, 14]);
    expect(regrasRascunho.bimestre6).toEqual([1, 2, 3, 6, 7, 8, 9, 11, 12, 14]);
  });

  it("rejeita arquivo sem a lista de obrigatórios", () => {
    expect(() => carregarRegrasAnexosRreo("versao: x\nbimestres_1_a_5: {}\n")).toThrow();
  });
});

describe("detectarAnexosRreo", () => {
  it("só conta cabeçalhos com prefixo RREO, não menções no corpo", () => {
    const texto: TextoPdf = {
      paginas: [
        "RREO - Anexo 1 (LRF, Art. 52) receitas",
        "Meta fixada no Anexo de Metas Fiscais da LDO; ver Anexo 9 da portaria",
        "RREO – ANEXO 12 (LC 141/2012, art. 35)",
      ],
    };
    expect(detectarAnexosRreo(texto).map((a) => [a.numero, a.pagina])).toEqual([
      [1, 1],
      [12, 3],
    ]);
  });
});

describe("legibilidade por página", () => {
  it("página só com o carimbo do Diário não conta como legível", () => {
    const carimbo =
      "Quinta-feira 26 de Novembro de 2026 34 - Ano - Nº 4120 Piatã CERTIFICAÇÃO DIGITAL: AV3F12AJNJZ+BQW5C5CRQW";
    expect(paginaLegivel(carimbo)).toBe(false);
  });

  it("fonte sem mapeamento (símbolos ou caracteres de controle) não conta, mesmo com rodapé legível", () => {
    const rodape =
      "Fonte: Sistema Contábil. Esta edição encontra-se no site oficial deste ente. Piatã CERTIFICAÇÃO DIGITAL";
    expect(paginaLegivel(`!!"#$% & '() *+ ,"-,.% `.repeat(20))).toBe(false);
    expect(paginaLegivel(`${"  ".repeat(60)} ${rodape}`)).toBe(false);
  });

  it("tabela fiscal com muitos números continua legível", () => {
    const linha = "RECEITAS CORRENTES (I) 12.345.678,90 1.234.567,89 10,00 ";
    expect(paginaLegivel(linha.repeat(8))).toBe(true);
  });

  it("listarPaginas agrupa faixas consecutivas", () => {
    expect(listarPaginas([1, 2, 3, 5, 7, 8])).toBe("1–3, 5, 7–8");
    expect(listarPaginas([4])).toBe("4");
  });
});

describe("verificarAnexosRreo com texto sintético", () => {
  const pdf = {
    url: "https://exemplo.ba.gov.br/rreo.pdf",
    coletadoEm: "2026-11-29T00:00:00Z",
    periodo: 1,
    ano: 2026,
  };
  const paginaLonga = (cabecalho: string) => `${cabecalho} 1º Bimestre de 2026 ${"x".repeat(300)}`;

  it("PDF sem texto (imagem escaneada) fica não verificado", () => {
    const evidencia = verificarAnexosRreo({ paginas: ["", "", "12"] }, pdf, regrasRascunho);
    expect(evidencia.resultado).toBe("nao_verificado");
    expect(evidencia.trecho).toMatch(/OCR/);
  });

  it("anexo ausente com lista rascunho é parcial, nunca não atende", () => {
    const texto = { paginas: [paginaLonga("RREO - Anexo 1"), paginaLonga("RREO - Anexo 2")] };
    const evidencia = verificarAnexosRreo(texto, pdf, regrasRascunho);
    expect(evidencia.resultado).toBe("parcial");
    expect(evidencia.trecho).toContain("não foram encontrados os anexos 3, 6, 7, 8, 12, 14");
    expect(evidencia.trecho).toContain("rascunho");
  });

  it("anexo ausente com lista validada é não atende", () => {
    const texto = { paginas: [paginaLonga("RREO - Anexo 1")] };
    expect(verificarAnexosRreo(texto, pdf, regrasValidadas).resultado).toBe("nao_atende");
  });

  it("anexo ausente com páginas ilegíveis fica não verificado, citando as páginas", () => {
    const texto = {
      paginas: [paginaLonga("RREO - Anexo 1"), "", "", paginaLonga("RREO - Anexo 2")],
    };
    const evidencia = verificarAnexosRreo(texto, pdf, regrasRascunho);
    expect(evidencia.resultado).toBe("nao_verificado");
    expect(evidencia.trecho).toContain("2 de 4 páginas não têm texto legível (p. 2–3)");
  });

  it("nenhum cabeçalho reconhecido fica não verificado, não não atende", () => {
    const texto = { paginas: [paginaLonga("Demonstrativo da receita")] };
    const evidencia = verificarAnexosRreo(texto, pdf, regrasValidadas);
    expect(evidencia.resultado).toBe("nao_verificado");
    expect(evidencia.trecho).toContain("nenhum cabeçalho");
  });

  it("PDF que declara outro bimestre fica não verificado", () => {
    const texto = { paginas: [`RREO - Anexo 1 3º Bimestre de 2025 ${"x".repeat(300)}`] };
    const evidencia = verificarAnexosRreo(texto, pdf, regrasRascunho);
    expect(evidencia.resultado).toBe("nao_verificado");
    expect(evidencia.trecho).toContain("3º bimestre de 2025");
  });
});

describe("PDFs reais do piloto (sem rede)", () => {
  let souto: TextoPdf;
  let ibitiara: TextoPdf;
  const fixtureSouto = lerFixturePdf("souto-soares", "rreo-1bim-2026.pdf");
  const fixtureIbitiara = lerFixturePdf("ibitiara", "rreo-1bim-2026.pdf");

  beforeAll(async () => {
    [souto, ibitiara] = await Promise.all([
      extrairTextoPdf(fixtureSouto.bytes),
      extrairTextoPdf(fixtureIbitiara.bytes),
    ]);
  }, 60_000);

  it("extrai texto pesquisável das edições do Diário com o RREO", () => {
    expect(souto.paginas).toHaveLength(25);
    expect(ibitiara.paginas).toHaveLength(28);
    expect(temTextoPesquisavel(souto)).toBe(true);
    expect(temTextoPesquisavel(ibitiara)).toBe(true);
  });

  it("Souto Soares, 1º bim. 2026: anexos 1, 2, 3, 4, 6, 7, 8, 12 e 14", () => {
    expect(detectarAnexosRreo(souto).map((a) => a.numero)).toEqual([1, 2, 3, 4, 6, 7, 8, 12, 14]);
    expect(detectarPeriodosNoPdf(souto)[0]).toEqual({ periodo: 1, ano: 2026 });
  });

  it("Ibitiara, 1º bim. 2026: anexos 1 a 4 e 6 a 14", () => {
    expect(detectarAnexosRreo(ibitiara).map((a) => a.numero)).toEqual([
      1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14,
    ]);
  });

  it("com a lista ainda em rascunho, PDF completo não vira atende", () => {
    const evidencia = verificarAnexosRreo(
      souto,
      { url: fixtureSouto.url, coletadoEm: fixtureSouto.coletadoEm, periodo: 1, ano: 2026 },
      regrasRascunho,
    );
    expect(evidencia.resultado).toBe("nao_verificado");
    expect(evidencia.url).toBe(fixtureSouto.url);
    expect(evidencia.trecho).toContain(
      "todos os anexos da lista de referência (1, 2, 3, 6, 7, 8, 12, 14)",
    );
    expect(evidencia.trecho).toContain("12 (p. 23)");
  });

  it("com a lista validada, o mesmo PDF atende", () => {
    const evidencia = verificarAnexosRreo(
      ibitiara,
      { url: fixtureIbitiara.url, coletadoEm: fixtureIbitiara.coletadoEm, periodo: 1, ano: 2026 },
      regrasValidadas,
    );
    expect(evidencia.resultado).toBe("atende");
  });
});

describe("Piatã, RREO do 6º bim. 2025 (SAI, fonte sem mapeamento Unicode)", () => {
  let piata: TextoPdf;
  const fixture = lerFixturePdf("piata", "rreo-6bim-2025.pdf");

  beforeAll(async () => {
    piata = await extrairTextoPdf(fixture.bytes);
  }, 60_000);

  it("só a p. 5 (rodapé com a nota da Betha e o carimbo) tem texto legível", () => {
    expect(piata.paginas).toHaveLength(35);
    expect(paginasIlegiveis(piata)).toEqual(
      Array.from({ length: 35 }, (_, i) => i + 1).filter((p) => p !== 5),
    );
  });

  it("sem cabeçalho reconhecível, os anexos ficam não verificados", () => {
    const evidencia = verificarAnexosRreo(
      piata,
      { url: fixture.url, coletadoEm: fixture.coletadoEm, periodo: 6, ano: 2025 },
      regrasValidadas,
    );
    expect(evidencia).toMatchObject({ resultado: "nao_verificado", url: fixture.url });
    expect(evidencia.trecho).toContain("nenhum cabeçalho");
  });
});
