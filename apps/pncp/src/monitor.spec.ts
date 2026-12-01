import { describe, expect, it } from "vitest";
import {
  consultarPncp,
  EXCLUIR_PADRAO,
  montarHtml,
  montarResumo,
  objetoInteressa,
  OBJETOS_PADRAO,
  PRIMEIRO_CLIENTE,
  prazoEmAte3Dias,
  type Filtros,
} from "./monitor.ts";

const filtros: Filtros = {
  uf: "BA",
  dias: 2,
  modalidades: [6, 8],
  objetos: ["transparencia"],
  valorMin: 1_000,
  valorMax: 10_000,
};
const agora = new Date("2026-11-30T01:00:00Z");
const exemplo = {
  numeroControlePNCP: "05816630000152-1-000042/2026",
  objetoCompra: "Desenvolvimento do Portal da Transparência Municipal",
  situacaoCompraId: 1,
  valorTotalEstimado: 10_000,
  dataPublicacaoPncp: "2026-11-28T08:00:00",
  dataEncerramentoProposta: "2026-11-29T23:00:00",
  orgaoEntidade: { razaoSocial: "Órgão de teste" },
  unidadeOrgao: { ufSigla: "BA", municipioNome: "Município de teste" },
};

describe("monitor interno do PNCP", () => {
  it("pagina por modalidade, aplica a data local e filtra objeto, UF, valor, situação e prazo", async () => {
    const urls: URL[] = [];
    const itens = await consultarPncp(filtros, agora, async (entrada) => {
      const url = new URL(String(entrada));
      urls.push(url);
      if (url.searchParams.get("codigoModalidadeContratacao") === "8")
        return new Response(null, { status: 204 });
      if (url.searchParams.get("pagina") === "2")
        return Response.json({ totalPaginas: 2, data: [exemplo] });
      return Response.json({
        totalPaginas: 2,
        data: [
          exemplo,
          {
            ...exemplo,
            numeroControlePNCP: "05816630000152-1-000043/2026",
            objetoCompra: "Material de escritório",
          },
          {
            ...exemplo,
            numeroControlePNCP: "05816630000152-1-000044/2026",
            valorTotalEstimado: null,
          },
          {
            ...exemplo,
            numeroControlePNCP: "05816630000152-1-000045/2026",
            valorTotalEstimado: 10_001,
          },
          {
            ...exemplo,
            numeroControlePNCP: "05816630000152-1-000046/2026",
            dataEncerramentoProposta: "2026-11-29T21:59:59",
          },
          { ...exemplo, numeroControlePNCP: "05816630000152-1-000047/2026", situacaoCompraId: 2 },
          {
            ...exemplo,
            numeroControlePNCP: "05816630000152-1-000048/2026",
            unidadeOrgao: { ...exemplo.unidadeOrgao, ufSigla: "SE" },
          },
        ],
      });
    });
    expect(urls.map((url) => url.searchParams.get("pagina"))).toEqual(["1", "2", "1"]);
    expect(urls[0]!.searchParams.get("dataInicial")).toBe("20261128");
    expect(urls[0]!.searchParams.get("dataFinal")).toBe("20261129");
    expect(itens.map((item) => item.numero)).toEqual([exemplo.numeroControlePNCP]);
    expect(montarResumo("2026-11-29", filtros, itens)).toContain(
      "https://pncp.gov.br/app/editais/05816630000152/2026/42",
    );
  });

  it("consulta o Brasil sem enviar o parâmetro de UF e mantém editais de estados diferentes", async () => {
    const requisicoes: URL[] = [];
    const itens = await consultarPncp(
      { ...filtros, uf: "BR", modalidades: [6] },
      agora,
      async (url) => {
        const consulta = new URL(String(url));
        requisicoes.push(consulta);
        const primeira = consulta.searchParams.get("pagina") === "1";
        return Response.json({
          totalPaginas: 2,
          data: primeira
            ? [exemplo]
            : [
                {
                  ...exemplo,
                  numeroControlePNCP: "05816630000152-1-000043/2026",
                  unidadeOrgao: { ...exemplo.unidadeOrgao, ufSigla: "SE" },
                },
                {
                  ...exemplo,
                  numeroControlePNCP: "05816630000152-1-000044/2026",
                  objetoCompra: "Aquisição de alimentos",
                },
              ],
        });
      },
    );
    expect(requisicoes.map((url) => url.searchParams.get("pagina"))).toEqual(["1", "2"]);
    expect(requisicoes.every((url) => !url.searchParams.has("uf"))).toBe(true);
    expect(itens.map((item) => item.uf)).toEqual(["BA", "SE"]);
  });

  it("não apresenta uma coleta parcial como bem-sucedida quando a segunda página falha", async () => {
    let chamadasPagina2 = 0;
    const consultar = consultarPncp(
      filtros,
      agora,
      async (entrada) => {
        const pagina = new URL(String(entrada)).searchParams.get("pagina");
        if (pagina !== "1") chamadasPagina2++;
        return pagina === "1"
          ? Response.json({ totalPaginas: 2, data: [exemplo] })
          : new Response(null, { status: 503 });
      },
      0,
    );
    await expect(consultar).rejects.toThrow("HTTP 503");
    expect(chamadasPagina2).toBe(2);
  });

  it("repete uma vez a página que esgotou o tempo (API lenta, 01/12/2026)", async () => {
    let tentativas = 0;
    const itens = await consultarPncp(
      { ...filtros, modalidades: [6] },
      agora,
      async () => {
        if (tentativas++ === 0) throw new DOMException("tempo esgotado", "TimeoutError");
        return Response.json({ totalPaginas: 1, data: [exemplo] });
      },
      0,
    );
    expect(tentativas).toBe(2);
    expect(itens).toHaveLength(1);
  });
});

// Objetos reais do PNCP na Bahia, rodada de 30/11/2026.
const real = {
  rioDoPires:
    "[LICITANET] - Contratação de empresa especializada na prestação de serviços de publicação de atos oficiais e demais matérias de interesse da Prefeitura Municipal de Rio do Pires/BA, no Diário Oficial da União (DOU) e em jornal diário de grande circulação, conforme as exigências legais aplicáveis e de acordo com as necessidades da Administração Municipal.",
  capimGrosso:
    "[LICITANET] - CONTRATAÇÃO DE EMPRESA ESPECIALIZADA PARA PRESTAÇÃO DE SERVIÇOS DE SOLUÇÃO INTEGRADA PARA GERENCIAMENTO DO DIÁRIO OFICIAL ELETRÔNICO, DO PORTAL DA TRANSPARÊNCIA E DAS FERRAMENTAS DE ATENDIMENTO AO CIDADÃO, BEM COMO A PRESTAÇÃO DE SERVIÇOS PARA ENVIO, PUBLICAÇÃO, COMPROVAÇÃO E CONTROLE DAS PUBLICAÇÕES DE ATOS OFICIAIS NO DIÁRIO OFICIAL DA UNIÃO E EM JORNAL DIÁRIO DE GRANDE CIRCULAÇÃO, DESTINADAS ÀS DEMANDAS DOS DIVERSOS SETORES ADMINISTRATIVOS DO MUNICÍPIO DE CAPIM GROSSO/BA.",
  mataDeSaoJoao:
    "CONTRATAÇÃO DE EMPRESA ESPECIALIZADA PARA PRESTAÇÃO DE SERVIÇOS NA CRIAÇÃO/DESENVOLVIMENTO IMPLANTAÇÃO E MANUTENÇÃO DO NOVO WEB SITE OFICIAL DO MUNICÍPIO DE MATA DE SÃO JOÃO",
};

describe("filtro de projetos de sites e portais", () => {
  it("mantém criação ou reformulação mesmo quando inclui hospedagem e manutenção", () => {
    const objetos = [
      real.mataDeSaoJoao,
      "[Portal de Compras Públicas] - Reformulação e hospedagem do portal institucional.",
      "Criação, desenvolvimento, implantação e manutenção de um novo sítio eletrônico municipal.",
      "Implantação de portal da transparência com gerenciamento do Diário Oficial.",
    ];
    for (const objeto of objetos)
      expect(objetoInteressa(objeto, OBJETOS_PADRAO, EXCLUIR_PADRAO), objeto).toBe(true);
  });

  it("rejeita o rótulo da plataforma, referências ao site e serviços sem projeto web", () => {
    const objetos = [
      "[Portal de Compras Públicas] - REGISTRO DE PREÇOS para fornecimento parcelado de INSUMOS ODONTOLÓGICOS, em atendimento a Secretaria Municipal de Saúde.",
      "[Portal de Compras Públicas] - Registro de Preços para o fornecimento parcelado de CESTAS BÁSICAS compostas por gêneros alimentícios, destinadas ao atendimento das demandas da Secretaria Municipal de Desenvolvimento Social SMDS e da Secretaria Municipal de Saúde - SMS, pelo período de 01 (um) ano.",
      "Aquisição de equipamentos para desenvolvimento de atividades. Anexos no site oficial.",
      "Criação de portal de compras públicas.",
      "Hospedagem e manutenção do site institucional.",
      "Implantação do e-SIC municipal.",
      real.rioDoPires,
      real.capimGrosso,
    ];
    for (const objeto of objetos)
      expect(objetoInteressa(objeto, OBJETOS_PADRAO, EXCLUIR_PADRAO), objeto).toBe(false);
  });

  it("permite restringir com termos personalizados sem aceitar compras de outro objeto", () => {
    expect(objetoInteressa(real.mataDeSaoJoao, ["transparência"])).toBe(false);
    expect(objetoInteressa(real.mataDeSaoJoao, ["site oficial"])).toBe(true);
    expect(objetoInteressa("[Portal de Compras Públicas] - Aquisição de leite.", ["portal"])).toBe(
      false,
    );
  });
});

describe("perfil de primeiro cliente", () => {
  it("prioriza contratações de escopo compatível sem ampliar a busca padrão", () => {
    const esic = "[Portal de Compras Públicas] - Licenciamento de sistema de e-SIC.";
    const analisar = (objeto: string) =>
      objetoInteressa(
        objeto,
        PRIMEIRO_CLIENTE.objetos,
        PRIMEIRO_CLIENTE.excluir,
        PRIMEIRO_CLIENTE.perfil,
      );
    expect(analisar(esic)).toBe(true);
    expect(analisar("Implantação de portal da transparência.")).toBe(true);
    expect(analisar("Criação de site institucional.")).toBe(true);
    expect(analisar("Criação de site institucional e implantação de e-SIC.")).toBe(false);
    expect(analisar("Implantação de portal da transparência com publicação no DOU.")).toBe(false);
    expect(
      analisar("Criação de site institucional com hospedagem de e-mails institucionais."),
    ).toBe(false);
    expect(analisar("Criação de site institucional com cadastro de fornecedores.")).toBe(false);
    expect(analisar("Criação de site institucional e publicação em jornal.")).toBe(false);
    expect(
      analisar("Compra de material de escritório. Aviso disponível no site institucional."),
    ).toBe(false);
    expect(objetoInteressa(esic, OBJETOS_PADRAO)).toBe(false);
  });
});

describe("prefeituras até 50 mil habitantes", () => {
  const populacao = new Map([
    ["2926806", 10_781], // Rio do Pires (IBGE 2025)
    ["2927408", 2_564_204], // Salvador
  ]);
  const base = {
    ...exemplo,
    objetoCompra: "Criação e manutenção do portal da transparência",
    valorTotalEstimado: 0,
    dataEncerramentoProposta: "2026-12-02T09:00:00",
  };
  const filtrosPrefeitura: Filtros = {
    uf: "BA",
    dias: 1,
    modalidades: [6],
    objetos: OBJETOS_PADRAO,
    populacaoMaxima: 50_000,
    populacao,
  };

  it("aceita prefeitura pequena e recusa capital, estado e câmara", async () => {
    const compra = (n: number, esferaId: string, poderId: string, codigoIbge: string) => ({
      ...base,
      numeroControlePNCP: `13783279000179-1-00000${n}/2026`,
      orgaoEntidade: { razaoSocial: "Órgão", esferaId, poderId },
      unidadeOrgao: { ufSigla: "BA", municipioNome: "M", codigoIbge },
    });
    const itens = await consultarPncp(filtrosPrefeitura, agora, async () =>
      Response.json({
        totalPaginas: 1,
        data: [
          compra(1, "M", "E", "2926806"),
          compra(2, "M", "E", "2927408"),
          compra(3, "E", "E", "2926806"),
          compra(4, "M", "L", "2926806"),
        ],
      }),
    );
    expect(itens.map((i) => i.numero)).toEqual(["13783279000179-1-000001/2026"]);
    expect(itens[0]).toMatchObject({ habitantes: 10_781, valor: null });
  });

  it("reconhece a prefeitura de Mata de São João com poder N, sem aceitar câmara ou fundo", async () => {
    const compra = {
      ...base,
      numeroControlePNCP: "13805528000180-1-000262/2026",
      objetoCompra: real.mataDeSaoJoao,
      orgaoEntidade: { razaoSocial: "MUNICIPIO DE MATA DE SAO JOAO", esferaId: "M", poderId: "N" },
      unidadeOrgao: { ufSigla: "BA", municipioNome: "Mata de São João", codigoIbge: "2921005" },
      dataPublicacaoPncp: "2026-11-27T10:47:09",
      dataEncerramentoProposta: "2026-12-01T23:59:00",
    };
    const outros = ["CÂMARA MUNICIPAL DE MATA DE SÃO JOÃO", "FUNDO MUNICIPAL DE SAÚDE"].map(
      (razaoSocial, indice) => ({
        ...compra,
        numeroControlePNCP: `13805528000180-1-00026${indice + 3}/2026`,
        orgaoEntidade: { ...compra.orgaoEntidade, razaoSocial },
      }),
    );
    const itens = await consultarPncp(
      {
        ...filtrosPrefeitura,
        dias: 5,
        modalidades: [8],
        populacao: new Map([["2921005", 44_962]]),
      },
      new Date("2026-12-01T13:31:00Z"),
      async () => Response.json({ totalPaginas: 1, data: [compra, ...outros] }),
    );
    expect(itens.map((item) => item.numero)).toEqual([compra.numeroControlePNCP]);
    expect(itens[0]?.habitantes).toBe(44_962);
  });

  it("HTML: bloco 'Prazo em até 3 dias' no topo, valor 0 como não informado, texto escapado", () => {
    const html = montarHtml(
      "2026-11-30",
      filtrosPrefeitura,
      [
        {
          numero: "13783279000179-1-000001/2026",
          objeto: "Portal <b>da</b> transparência",
          orgao: "MUNICIPIO DE RIO DO PIRES",
          municipio: "Rio do Pires",
          uf: "BA",
          ibge: "2926806",
          habitantes: 10_781,
          valor: null,
          publicadoEm: "2026-11-30T08:00:00",
          prazo: "2026-12-02T09:00:00",
          url: "https://pncp.gov.br/app/editais/13783279000179/2026/1",
          novo: true,
        },
      ],
      agora,
    );
    expect(html.indexOf("Prazo em até 3 dias (1)")).toBeLessThan(
      html.indexOf("Todas as oportunidades"),
    );
    expect(html).toContain("não informado (sigiloso ou não divulgado)");
    expect(html).toContain("02/12/2026 às 09h00");
    expect(html).toContain("Portal &lt;b&gt;da&lt;/b&gt; transparência");
    expect(html).toContain('<b class="novo">novo</b>');
    expect(prazoEmAte3Dias("2026-12-03T23:00:00", agora)).toBe(false);
  });
});
