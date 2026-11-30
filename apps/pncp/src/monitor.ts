import { z } from "zod";

const API = "https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao";
const pageSchema = z.object({
  totalPaginas: z.number().int().nonnegative(),
  data: z.array(
    z.object({
      numeroControlePNCP: z.string().regex(/^\d{14}-1-\d+\/\d{4}$/),
      objetoCompra: z.string(),
      situacaoCompraId: z.number(),
      valorTotalEstimado: z.number().nullable().optional(),
      dataEncerramentoProposta: z.string().nullable().optional(),
      dataPublicacaoPncp: z.string(),
      orgaoEntidade: z.object({ razaoSocial: z.string() }),
      unidadeOrgao: z.object({ ufSigla: z.string(), municipioNome: z.string() }),
    }),
  ),
});

type Compra = z.infer<typeof pageSchema>["data"][number];

export interface Filtros {
  uf: string;
  dias: number;
  modalidades: number[];
  objetos: string[];
  valorMin?: number;
  valorMax?: number;
}

export const FUSO = "America/Fortaleza";
const dataLocal = new Intl.DateTimeFormat("sv-SE", { timeZone: FUSO });
const horaLocal = new Intl.DateTimeFormat("sv-SE", {
  timeZone: FUSO,
  dateStyle: "short",
  timeStyle: "medium",
});

export function diaLocal(agora: Date): string {
  return dataLocal.format(agora);
}

function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function prazoVencido(prazo: string | null | undefined, agora: Date): boolean {
  if (!prazo) return false;
  if (/(?:Z|[+-]\d{2}:\d{2})$/i.test(prazo)) return Date.parse(prazo) < agora.getTime();
  return (
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(prazo) &&
    prazo.slice(0, 19) < horaLocal.format(agora).replace(" ", "T")
  );
}

function corresponde(compra: Compra, filtros: Filtros, agora: Date): boolean {
  if (
    compra.situacaoCompraId !== 1 ||
    compra.unidadeOrgao.ufSigla !== filtros.uf ||
    prazoVencido(compra.dataEncerramentoProposta, agora)
  )
    return false;

  const valor = compra.valorTotalEstimado;
  if (filtros.valorMin !== undefined && (valor == null || valor < filtros.valorMin)) return false;
  if (filtros.valorMax !== undefined && (valor == null || valor > filtros.valorMax)) return false;

  const objeto = normalizar(compra.objetoCompra);
  return filtros.objetos.some((termo) => objeto.includes(normalizar(termo)));
}

function linkDaCompra(numero: string): string {
  const [cnpj, , sequencial] = numero.split("-");
  const [id, ano] = sequencial!.split("/");
  return `https://pncp.gov.br/app/editais/${cnpj}/${ano}/${Number(id)}`;
}

export async function consultarPncp(
  filtros: Filtros,
  agora: Date,
  requisitar: typeof fetch = fetch,
) {
  const dia = diaLocal(agora);
  const inicio = new Date(`${dia}T00:00:00Z`);
  inicio.setUTCDate(inicio.getUTCDate() - filtros.dias + 1);
  const resultados = new Map<string, Compra>();
  for (const modalidade of filtros.modalidades) {
    let total = 1;
    for (let pagina = 1; pagina <= total; pagina++) {
      const url = new URL(API);
      url.search = new URLSearchParams({
        uf: filtros.uf,
        dataInicial: inicio.toISOString().slice(0, 10).replaceAll("-", ""),
        dataFinal: dia.replaceAll("-", ""),
        codigoModalidadeContratacao: String(modalidade),
        pagina: String(pagina),
        tamanhoPagina: "50",
      }).toString();
      const resposta = await requisitar(url, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(30_000),
      });
      if (resposta.status === 204) break;
      if (!resposta.ok)
        throw new Error(
          `PNCP respondeu HTTP ${resposta.status} (modalidade ${modalidade}, página ${pagina}).`,
        );
      const lote = pageSchema.parse(await resposta.json());
      total = lote.totalPaginas;
      for (const compra of lote.data) {
        if (corresponde(compra, filtros, agora)) resultados.set(compra.numeroControlePNCP, compra);
      }
    }
  }
  return [...resultados.values()]
    .sort(
      (a, b) =>
        b.dataPublicacaoPncp.localeCompare(a.dataPublicacaoPncp) ||
        a.numeroControlePNCP.localeCompare(b.numeroControlePNCP),
    )
    .map((compra) => ({
      numero: compra.numeroControlePNCP,
      objeto: compra.objetoCompra,
      orgao: compra.orgaoEntidade.razaoSocial,
      municipio: compra.unidadeOrgao.municipioNome,
      valor: compra.valorTotalEstimado ?? null,
      publicadoEm: compra.dataPublicacaoPncp,
      prazo: compra.dataEncerramentoProposta ?? null,
      url: linkDaCompra(compra.numeroControlePNCP),
    }));
}

type Oportunidade = Awaited<ReturnType<typeof consultarPncp>>[number];

export function montarResumo(dia: string, filtros: Filtros, itens: Oportunidade[]): string {
  const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const linhas = itens.map((item) =>
    [
      `${item.municipio} · ${item.orgao}`,
      item.objeto.replace(/\s+/g, " ").trim(),
      `Valor estimado: ${item.valor === null ? "não informado" : moeda.format(item.valor)} · Prazo: ${item.prazo ?? "não informado"}`,
      item.url,
    ].join("\n"),
  );

  return (
    [
      `Monitor PNCP · ${filtros.uf} · ${dia}`,
      `${itens.length} oportunidade(s) na janela de ${filtros.dias} dia(s).`,
      ...linhas,
    ].join("\n\n") + "\n"
  );
}
