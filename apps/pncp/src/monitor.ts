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
      orgaoEntidade: z.object({
        razaoSocial: z.string(),
        /** "M" municipal, "E" estadual, "F" federal. */
        esferaId: z.string().optional(),
        /** "E" executivo, "L" legislativo, "J" judiciário. */
        poderId: z.string().optional(),
      }),
      unidadeOrgao: z.object({
        ufSigla: z.string(),
        municipioNome: z.string(),
        codigoIbge: z.string().optional(),
      }),
    }),
  ),
});

type Compra = z.infer<typeof pageSchema>["data"][number];

export interface Filtros {
  uf: string;
  dias: number;
  modalidades: number[];
  objetos: string[];
  perfil?: "primeiro-cliente";
  /** Trechos que não contam como interesse (ex.: publicação no Diário Oficial da União). */
  excluir?: string[];
  valorMin?: number;
  valorMax?: number;
  /** Só prefeituras (esfera municipal, poder executivo) até esta população. */
  populacaoMaxima?: number;
  /** População por código IBGE (rules/ibge/populacao-<uf>-2025.csv). */
  populacao?: ReadonlyMap<string, number>;
}

export const OBJETOS_PADRAO = [
  "site",
  "website",
  "web site",
  "sitio eletronico",
  "portal institucional",
  "portal oficial",
  "portal municipal",
  "portal da prefeitura",
  "portal do municipio",
  "portal da transparencia",
  "portal de transparencia",
];
export const EXCLUIR_PADRAO = [
  "diario oficial da uniao",
  "jornal diario de grande circulacao",
  "jornal de grande circulacao",
];
export const POPULACAO_MAXIMA_PADRAO = 50_000;
export const BRASIL = "BR";
const objetosPrimeiroCliente = [
  ["site institucional", "site oficial", "sitio eletronico"],
  ["portal da transparencia", "portal de transparencia"],
  ["e-sic", "esic", "servico de informacao ao cidadao"],
];

export const PRIMEIRO_CLIENTE = {
  perfil: "primeiro-cliente" as const,
  uf: "BA",
  modalidades: [8],
  objetos: objetosPrimeiroCliente.flat(),
  excluir: [
    "dou",
    "diario oficial da uniao",
    "jornal",
    "jornais",
    "e-mail institucional",
    "e-mails institucionais",
    "email institucional",
    "emails institucionais",
    "cadastro de fornecedores",
  ],
  populacaoMaxima: POPULACAO_MAXIMA_PADRAO,
  valorMin: 15_000,
  valorMax: 65_000,
};
export const nomeRegiao = (uf: string) => (uf === BRASIL ? "Brasil todo" : uf);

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

/** "AAAA-MM-DDTHH:MM:SS" no fuso local, comparável com os prazos sem fuso do PNCP. */
function instanteLocal(agora: Date): string {
  return horaLocal.format(agora).replace(" ", "T");
}

export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Termo como palavra inteira ("site" não casa com "requisitos"). */
function contemTermo(texto: string, termo: string): boolean {
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${escaparRegex(normalizar(termo))}(?![\\p{L}\\p{N}])`,
    "u",
  ).test(texto);
}

const acaoDeProjeto =
  "(?:criacao|desenvolvimento|redesenho|reformulacao|recriacao|implantacao|implementacao|construcao|elaboracao|confeccao)";
const servicoComplementar =
  "(?:manutencao|hospedagem|migracao|suporte(?: tecnico)?|atualizacao|design)";
const separador = "(?:\\s*[,/]\\s*(?:e\\s+)?|\\s+(?:e|ou)\\s+|\\s+)";
const alvoDeProjeto = OBJETOS_PADRAO.map(escaparRegex).join("|");
const projetoWeb = new RegExp(
  `(?<![\\p{L}\\p{N}])${acaoDeProjeto}(?:${separador}(?:${acaoDeProjeto}|${servicoComplementar}))*` +
    `\\s+(?:de|do|da|dos|das|para)\\s+(?:(?:um|uma|o|a|novo|nova)\\s+)*(?:${alvoDeProjeto})(?![\\p{L}\\p{N}])`,
  "u",
);

const servicoPrimeiroCliente = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${acaoDeProjeto}|licenciamento|locacao|fornecimento|manutencao|contratacao)` +
    "(?:\\s+e\\s+(?:implantacao|manutencao|suporte))*" +
    "\\s+(?:de|do|da|para)\\s+(?:(?:um|uma|o|a|novo|nova)\\s+)*" +
    "(?:(?:software|sistema|plataforma|solucao)(?:\\s+eletronic[ao])?\\s+(?:de|do|da|para)\\s+)?" +
    `(?:${PRIMEIRO_CLIENTE.objetos.map(escaparRegex).join("|")})(?![\\p{L}\\p{N}])`,
  "u",
);

export function objetoInteressa(
  objeto: string,
  termos: string[],
  excluir: string[] = [],
  perfil?: Filtros["perfil"],
): boolean {
  // O PNCP inclui rótulos como [Portal de Compras Públicas] no início do objeto.
  let texto = normalizar(objeto).replace(/^(?:\[[^\]]+\]\s*[-–—:]?\s*)+/, "");
  if (perfil === PRIMEIRO_CLIENTE.perfil) {
    return (
      !PRIMEIRO_CLIENTE.excluir.some((termo) => contemTermo(texto, termo)) &&
      servicoPrimeiroCliente.test(texto) &&
      objetosPrimeiroCliente.filter((grupo) => grupo.some((termo) => contemTermo(texto, termo)))
        .length === 1
    );
  }
  for (const trecho of excluir) texto = texto.replaceAll(normalizar(trecho), " ");
  texto = texto.replace(
    /\bportal (?:de compras(?: publicas)?|nacional de contratacoes publicas)\b/g,
    " ",
  );
  return projetoWeb.test(texto) && termos.some((termo) => contemTermo(texto, termo));
}

function prazoVencido(prazo: string | null | undefined, agora: Date): boolean {
  if (!prazo) return false;
  if (/(?:Z|[+-]\d{2}:\d{2})$/i.test(prazo)) return Date.parse(prazo) < agora.getTime();
  return (
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(prazo) && prazo.slice(0, 19) < instanteLocal(agora)
  );
}

/** Valor estimado 0 no PNCP é valor sigiloso ou não divulgado, não R$ 0,00. */
function valorInformado(valor: number | null | undefined): number | null {
  return valor == null || valor === 0 ? null : valor;
}

function ePrefeituraDentroDoCorte(compra: Compra, filtros: Filtros): boolean {
  if (filtros.populacaoMaxima === undefined) return true;
  const { esferaId, poderId, razaoSocial } = compra.orgaoEntidade;
  if (esferaId !== "M") return false;

  // O PNCP também usa poder "N" para prefeituras, como no edital 262/2026 de Mata de São João.
  const nomeDaPrefeitura =
    /^(?:municipio|prefeitura(?: municipal)?) d[aeo] (.+)$/u.exec(normalizar(razaoSocial))?.[1] ===
    normalizar(compra.unidadeOrgao.municipioNome);
  if (poderId !== "E" && !(poderId === "N" && nomeDaPrefeitura)) return false;

  const habitantes = filtros.populacao?.get(compra.unidadeOrgao.codigoIbge ?? "");
  return habitantes !== undefined && habitantes <= filtros.populacaoMaxima;
}

function corresponde(compra: Compra, filtros: Filtros, agora: Date): boolean {
  if (
    compra.situacaoCompraId !== 1 ||
    (filtros.uf !== BRASIL && compra.unidadeOrgao.ufSigla !== filtros.uf) ||
    prazoVencido(compra.dataEncerramentoProposta, agora) ||
    !ePrefeituraDentroDoCorte(compra, filtros)
  )
    return false;

  const valor = valorInformado(compra.valorTotalEstimado);
  if (filtros.valorMin !== undefined && (valor === null || valor < filtros.valorMin)) return false;
  if (filtros.valorMax !== undefined && (valor === null || valor > filtros.valorMax)) return false;

  return objetoInteressa(compra.objetoCompra, filtros.objetos, filtros.excluir, filtros.perfil);
}

/**
 * A API do PNCP às vezes leva mais de 20 s por página (01/12/2026: 17 a 21 s).
 * Cada página tem 60 s e uma 2ª tentativa em tempo esgotado ou erro 5xx; se
 * falhar de novo, a rodada para e a saída anterior fica (spec do monitor).
 */
async function requisitarComRepeticao(
  requisitar: typeof fetch,
  url: URL,
  pausa: number,
): Promise<Response> {
  for (let tentativa = 1; ; tentativa++) {
    try {
      const resposta = await requisitar(url, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(60_000),
      });
      if (resposta.status < 500 || tentativa === 2) return resposta;
    } catch (erro) {
      const tempoEsgotado =
        erro instanceof Error && ["TimeoutError", "AbortError"].includes(erro.name);
      if (!tempoEsgotado || tentativa === 2) throw erro;
    }
    await new Promise((r) => setTimeout(r, pausa));
  }
}

function linkDaCompra(numero: string): string {
  const [cnpj, , sequencial] = numero.split("-");
  const [id, ano] = sequencial!.split("/");
  return `https://pncp.gov.br/app/editais/${cnpj}/${ano}/${Number(id)}`;
}

export interface ProgressoConsulta {
  modalidade: number;
  pagina: number;
  totalPaginas?: number;
  oportunidades: number;
}

export async function consultarPncp(
  filtros: Filtros,
  agora: Date,
  requisitar: typeof fetch = fetch,
  pausaEntreTentativas = 5_000,
  informarProgresso?: (progresso: ProgressoConsulta) => void,
) {
  const dia = diaLocal(agora);
  const inicio = new Date(`${dia}T00:00:00Z`);
  inicio.setUTCDate(inicio.getUTCDate() - filtros.dias + 1);
  const resultados = new Map<string, Compra>();
  for (const modalidade of filtros.modalidades) {
    let total = 1;
    for (let pagina = 1; pagina <= total; pagina++) {
      informarProgresso?.({
        modalidade,
        pagina,
        totalPaginas: pagina > 1 ? total : undefined,
        oportunidades: resultados.size,
      });
      const url = new URL(API);
      url.search = new URLSearchParams({
        dataInicial: inicio.toISOString().slice(0, 10).replaceAll("-", ""),
        dataFinal: dia.replaceAll("-", ""),
        codigoModalidadeContratacao: String(modalidade),
        pagina: String(pagina),
        tamanhoPagina: "50",
      }).toString();
      if (filtros.uf !== BRASIL) url.searchParams.set("uf", filtros.uf);
      const resposta = await requisitarComRepeticao(requisitar, url, pausaEntreTentativas);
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
      informarProgresso?.({
        modalidade,
        pagina,
        totalPaginas: total > 0 ? total : undefined,
        oportunidades: resultados.size,
      });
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
      uf: compra.unidadeOrgao.ufSigla,
      ibge: compra.unidadeOrgao.codigoIbge ?? null,
      habitantes: filtros.populacao?.get(compra.unidadeOrgao.codigoIbge ?? "") ?? null,
      valor: valorInformado(compra.valorTotalEstimado),
      publicadoEm: compra.dataPublicacaoPncp,
      prazo: compra.dataEncerramentoProposta ?? null,
      url: linkDaCompra(compra.numeroControlePNCP),
    }));
}

export type Oportunidade = Awaited<ReturnType<typeof consultarPncp>>[number];

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const inteiro = new Intl.NumberFormat("pt-BR");
const valorTexto = (valor: number | null) =>
  valor === null ? "não informado (sigiloso ou não divulgado)" : moeda.format(valor);
/** "2026-12-14T10:00:00" → "14/12/2026 às 10h00". */
export function prazoTexto(prazo: string | null): string {
  const m = prazo && /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(prazo);
  return m ? `${m[3]}/${m[2]}/${m[1]} às ${m[4]}h${m[5]}` : "não informado";
}

export function montarResumo(dia: string, filtros: Filtros, itens: Oportunidade[]): string {
  const linhas = itens.map((item) =>
    [
      `${item.municipio}${item.habitantes ? ` (${inteiro.format(item.habitantes)} hab.)` : ""} · ${item.orgao}`,
      item.objeto.replace(/\s+/g, " ").trim(),
      `Valor estimado: ${valorTexto(item.valor)} · Prazo: ${prazoTexto(item.prazo)}`,
      item.url,
    ].join("\n"),
  );

  return (
    [
      `Monitor PNCP · ${nomeRegiao(filtros.uf)} · ${dia}`,
      `${itens.length} oportunidade(s) na janela de ${filtros.dias} dia(s).`,
      ...linhas,
    ].join("\n\n") + "\n"
  );
}

/** Prazo entre agora e os próximos 3 dias (inclusive), no fuso local. */
export function prazoEmAte3Dias(prazo: string | null, agora: Date): boolean {
  if (!prazo || prazoVencido(prazo, agora)) return false;
  const limite = new Date(agora.getTime() + 3 * 24 * 60 * 60 * 1000);
  return prazo.slice(0, 19) <= instanteLocal(limite);
}

const escapar = (texto: string) =>
  texto.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

function cartao(item: Oportunidade & { novo?: boolean }): string {
  const objeto = item.objeto.replace(/\s+/g, " ").trim();
  const curto = objeto.length > 320 ? objeto.slice(0, 320).replace(/\s\S*$/, "") + "…" : objeto;
  return `<article class="cartao">
  <p class="local">${escapar(item.municipio)}${item.habitantes ? ` <span>${inteiro.format(item.habitantes)} hab.</span>` : ""}${item.novo ? ' <b class="novo">novo</b>' : ""}</p>
  <p class="orgao">${escapar(item.orgao)}</p>
  <p class="objeto">${escapar(curto)}</p>${curto !== objeto ? `\n  <details><summary>Objeto completo</summary><p>${escapar(objeto)}</p></details>` : ""}
  <dl><div><dt>Prazo</dt><dd>${prazoTexto(item.prazo)}</dd></div><div><dt>Valor estimado</dt><dd>${valorTexto(item.valor)}</dd></div></dl>
  <p><a href="${escapar(item.url)}">Abrir o edital no PNCP</a></p>
</article>`;
}

/** Resumo diário em HTML local, para abrir no navegador (sem envio por e-mail). */
export function montarHtml(
  dia: string,
  filtros: Filtros,
  itens: (Oportunidade & { novo?: boolean })[],
  agora: Date,
): string {
  const urgentes = itens
    .filter((item) => prazoEmAte3Dias(item.prazo, agora))
    .sort((a, b) => (a.prazo ?? "").localeCompare(b.prazo ?? ""));
  const novos = itens.filter((item) => item.novo).length;
  const corte =
    filtros.populacaoMaxima === undefined
      ? "todos os órgãos"
      : `prefeituras até ${inteiro.format(filtros.populacaoMaxima)} habitantes`;
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Monitor PNCP · ${nomeRegiao(filtros.uf)} · ${dia}</title>
<style>
body{margin:0;font:16px/1.5 system-ui,"Segoe UI",sans-serif;color:#192c39;background:#f5f6f7}
main{max-width:56rem;margin:0 auto;padding:1.5rem 1rem 3rem}
h1{margin:0 0 .25rem;font-size:1.6rem}h2{margin:2rem 0 .75rem;font-size:1.2rem}
.meta{margin:0;color:#4b5e6b}
.urgente{margin-top:1.25rem;padding:1rem 1.25rem;background:#fff4e0;border-left:4px solid #b35c00}
.urgente h2{margin-top:0;color:#7a3e00}
.cartao{margin:0 0 .75rem;padding:1rem 1.25rem;background:#fff;border:1px solid #d8e1e7;border-radius:4px}
.cartao p{margin:.2rem 0}.local{font-weight:700;font-size:1.05rem}.local span{font-weight:400;color:#4b5e6b}
.orgao{color:#4b5e6b;font-size:.92rem}.novo{margin-left:.4rem;padding:0 .4rem;font-size:.8rem;color:#fff;background:#146c43;border-radius:2px}
dl{display:flex;flex-wrap:wrap;gap:.25rem 2rem;margin:.6rem 0}dt{font-size:.8rem;color:#4b5e6b}dd{margin:0;font-weight:600}
a{color:#045493;font-weight:600}.vazio{color:#4b5e6b}
</style>
</head>
<body>
<main>
<h1>Monitor PNCP · ${nomeRegiao(filtros.uf)} · ${dia.split("-").reverse().join("/")}</h1>
<p class="meta">${itens.length} oportunidade(s) nos últimos ${filtros.dias} dia(s), ${novos} nova(s) desde a rodada anterior. Filtro: ${corte}; objeto com ${filtros.objetos.map(escapar).join(", ")}.</p>
<section class="urgente" aria-labelledby="t-urgente">
<h2 id="t-urgente">Prazo em até 3 dias (${urgentes.length})</h2>
${urgentes.length ? urgentes.map(cartao).join("\n") : '<p class="vazio">Nenhuma oportunidade com prazo nos próximos 3 dias.</p>'}
</section>
<h2>Todas as oportunidades (${itens.length})</h2>
${itens.length ? itens.map(cartao).join("\n") : '<p class="vazio">Nenhuma oportunidade na janela.</p>'}
<p class="meta">Fonte: API de consultas do PNCP. Coletado em ${instanteLocal(agora).replace("T", " ")} (horário de Fortaleza).</p>
</main>
</body>
</html>
`;
}
