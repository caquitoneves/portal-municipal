import { readFileSync } from "node:fs";
import type { RadarItem, RadarItemId, RadarReport } from "@portal/contracts";
import { remainingDays } from "../../platform/attendance/terms.ts";

export const cycle = 2026;
const cartilha = "https://cdn.atricon.org.br/2026/08/Cartilha-PNTP-2026.pdf#page=";
const lai = "https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12527.htm";
const serviceLaw = "https://planalto.gov.br/ccivil_03/_ato2015-2018/2017/lei/l13460.htm";
const source = (page: number) => cartilha + page;

type Definition = Pick<RadarItem, "criterion" | "label" | "level" | "weight" | "source" | "steps">;
export const rules: Record<RadarItemId, Definition> = {
  receitas: {
    criterion: "3.1",
    label: "Atualidade da receita",
    level: "automatic",
    weight: 30,
    source: source(70),
    steps: [
      "Exporte a remessa contábil atual da receita.",
      "Confira e publique a competência em Transparência.",
      "Atualize o Radar.",
    ],
  },
  despesas: {
    criterion: "4.1",
    label: "Atualidade da despesa",
    level: "automatic",
    weight: 30,
    source: source(75),
    steps: [
      "Gere a remessa de empenhos, liquidações e pagamentos.",
      "Confira e publique a competência em Transparência.",
      "Atualize o Radar.",
    ],
  },
  "receitas-exportacao": {
    criterion: "3.1",
    label: "Exportação de receitas",
    level: "automatic",
    weight: 10,
    source: source(70),
    steps: [
      "Publique uma carga com receitas.",
      "Abra a consulta pública e baixe o recorte em CSV e JSON.",
    ],
  },
  "despesas-exportacao": {
    criterion: "4.1",
    label: "Exportação de despesas",
    level: "automatic",
    weight: 10,
    source: source(76),
    steps: [
      "Publique uma carga com despesas.",
      "Confira se CSV e JSON mostram os totais do recorte.",
    ],
  },
  "sic-prazos": {
    criterion: "LAI art. 11",
    label: "Prazos de resposta do e-SIC",
    level: "automatic",
    weight: 15,
    source: lai,
    steps: [
      "Abra Pedidos do SIC.",
      "Priorize os pedidos vencidos ou próximos do prazo e registre a resposta.",
    ],
  },
  "ouvidoria-prazos": {
    criterion: "Lei 13.460 art. 16",
    label: "Prazos de resposta da Ouvidoria",
    level: "automatic",
    weight: 15,
    source: serviceLaw,
    steps: [
      "Abra Manifestações da Ouvidoria.",
      "Priorize os casos vencidos. Registre uma resposta ou prorrogação justificada ainda no prazo.",
    ],
  },
  "sic-contatos": {
    criterion: "12.2",
    label: "Contatos e horário do SIC",
    level: "automatic",
    weight: 10,
    source: source(161),
    steps: [
      "Abra Aparência do site.",
      "Informe endereço, telefone, e-mail e horário. Publique e confira na página do SIC.",
    ],
  },
  "ouvidoria-contatos": {
    criterion: "14.1",
    label: "Atendimento presencial da Ouvidoria",
    level: "automatic",
    weight: 10,
    source: source(181),
    steps: [
      "Revise os contatos e o horário presencial em Aparência.",
      "Publique e confira a página da Ouvidoria.",
    ],
  },
  estrutura: {
    criterion: "2.2",
    label: "Estrutura organizacional e competências",
    level: "assisted",
    weight: 10,
    source: source(57),
    steps: [
      "Abra a estrutura organizacional no portal.",
      "Compare as atribuições divulgadas com o ato vigente da prefeitura.",
    ],
  },
  "relatorio-rreo": {
    criterion: "11.6",
    label: "RREO com anexos obrigatórios",
    level: "documental",
    weight: 25,
    source: source(148),
    steps: [
      "Localize a publicação do último bimestre exigível.",
      "Confira os anexos aplicáveis, anexe a evidência e confirme a conferência.",
    ],
  },
  "licitacoes-prazos": {
    criterion: "Controle interno D5",
    label: "Antecedência da publicação de contratações",
    level: "automatic",
    weight: 10,
    source: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm#art55",
    steps: [
      "Confira a data da publicação e o prazo de propostas. Na demo, a referência é de 8 dias úteis para bens e 10 para serviços comuns no pregão. Para o aviso de dispensa, confira a referência de 3 dias úteis.",
      "Revise os prazos pelo calendário do órgão.",
    ],
  },
  "licitacoes-documentos": {
    criterion: "Controle interno D5",
    label: "Aviso ou edital e Termo de Referência",
    level: "automatic",
    weight: 10,
    source: "https://pncp.gov.br/manual/pt-br/latest/contratacao/inserir_contratacao.html",
    steps: [
      "Abra Licitações e confira os dois PDFs do processo.",
      "Valide a contratação após corrigir os anexos.",
    ],
  },
  "licitacoes-pncp": {
    criterion: "Controle interno D5",
    label: "Vínculo oficial da contratação com o PNCP",
    level: "automatic",
    weight: 10,
    source: "https://pncp.gov.br/manual/pt-br/latest/contratacao/inserir_contratacao.html",
    steps: [
      "Use o código local para acompanhar a demonstração.",
      "A confirmação do vínculo oficial depende do recibo devolvido pelo PNCP após uma transmissão real.",
    ],
  },
  "diario-atualidade": {
    criterion: "Controle interno D4",
    label: "Atualidade do Diário Oficial",
    level: "automatic",
    weight: 10,
    source: "https://pntp.atricon.org.br/o-programa/",
    steps: [
      "Confira as matérias aprovadas e feche a próxima edição do Diário.",
      "Atualize o Radar.",
    ],
  },
  "diario-acervo": {
    criterion: "Controle interno D4",
    label: "Atos acessíveis no Diário Oficial",
    level: "automatic",
    weight: 10,
    source: "https://pntp.atricon.org.br/o-programa/",
    steps: [
      "Confira os atos e o PDF da última edição no acervo.",
      "Se o PDF estiver indisponível, restaure a cópia íntegra.",
      "Atualize o Radar.",
    ],
  },
  "relatorio-rgf": {
    criterion: "11.5",
    label: "RGF com anexos obrigatórios",
    level: "documental",
    weight: 25,
    source: source(147),
    steps: [
      "Localize o relatório mais recente exigível.",
      "Confira período, regime e anexos. Anexe a evidência e confirme a conferência.",
    ],
  },
};

type Alert = RadarReport["alerts"][number];
export function alert(
  kind: Alert["kind"],
  key: string,
  title: string,
  due: string,
  today: string,
): Alert {
  const daysLeft = remainingDays(today, due);
  return { kind, key, title, due, daysLeft, critical: daysLeft >= 0 && daysLeft <= 3 };
}

export function lrfDeadlines(today: string) {
  const year = Number(today.slice(0, 4));
  const result: Alert[] = [];
  for (const [kind, months, title, period] of [
    ["rreo", 2, "RREO", "bimestre"],
    ["rgf", 4, "RGF", "quadrimestre"],
  ] as const) {
    for (const y of [year - 1, year, year + 1]) {
      for (let month = months; month <= 12; month += months) {
        const due = new Date(Date.UTC(y, month, 30)).toISOString().slice(0, 10);
        if (due < today) continue;
        const label = month / months + "º " + period + " de " + y;
        result.push(alert(kind, kind + ":" + y + ":" + month, title + " · " + label, due, today));
        break;
      }
      if (result.some((item) => item.kind === kind)) break;
    }
  }
  return result;
}

let cached: { cycle: number; score: number; sample: number }[] | undefined;
/** Série oficial, somente prefeituras da Bahia que têm índice publicado em cada ciclo. */
export function reference() {
  if (cached) return cached;
  const url = new URL("../../../../../rules/pntp/resultados/2026.csv", import.meta.url);
  const [head, ...lines] = readFileSync(url, "utf8").trim().split(/\r?\n/);
  const keys = head!.replace(/^\uFEFF/, "").split(";");
  const rows = lines
    .map((line) => line.split(";"))
    .filter(
      (row) =>
        row.length === keys.length &&
        row[keys.indexOf("uf")] === "BA" &&
        row[keys.indexOf("poder")] === "Executivo" &&
        row[keys.indexOf("esfera")] === "Municipal",
    );
  cached = [2022, 2023, 2024, 2025, 2026].flatMap((cycle) => {
    const col = keys.indexOf("indice_" + cycle);
    const values = rows
      .map((row) => row[col]?.trim())
      .filter(Boolean)
      .map(Number)
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= 100);
    return values.length
      ? [
          {
            cycle,
            score:
              Math.round((values.reduce((sum, value) => sum + value, 0) * 100) / values.length) /
              100,
            sample: values.length,
          },
        ]
      : [];
  });
  return cached;
}
