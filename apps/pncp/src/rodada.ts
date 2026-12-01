import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  BRASIL,
  consultarPncp,
  diaLocal,
  montarHtml,
  montarResumo,
  nomeRegiao,
  PRIMEIRO_CLIENTE,
  type ProgressoConsulta,
} from "./monitor.ts";

export const UFS = [
  BRASIL,
  ..."AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" "),
];
export const perfilSchema = z.literal(PRIMEIRO_CLIENTE.perfil).optional();

export function escopoDaRodada(uf: string, perfil?: z.infer<typeof perfilSchema>) {
  return perfil ? `${uf}-${perfil}` : uf;
}

export const filtroSchema = z
  .object({
    uf: z.string().refine((uf) => UFS.includes(uf), "UF inválida"),
    dias: z.coerce.number().int().min(1).max(30),
    perfil: perfilSchema,
    modalidades: z.array(z.coerce.number().int().positive()).min(1),
    objetos: z.array(z.string().min(1)).min(1),
    excluir: z.array(z.string().min(1)),
    populacaoMaxima: z.coerce.number().int().positive().optional(),
    valorMin: z.coerce.number().finite().nonnegative().optional(),
    valorMax: z.coerce.number().finite().nonnegative().optional(),
  })
  .refine(
    ({ valorMin, valorMax }) =>
      valorMin === undefined || valorMax === undefined || valorMin <= valorMax,
    "Valor mínimo supera o máximo.",
  )
  .refine(
    ({ uf, populacaoMaxima }) => uf !== BRASIL || populacaoMaxima === undefined,
    "O corte populacional não está disponível para o Brasil todo.",
  );

export async function escrever(caminho: string, dados: string): Promise<void> {
  const temporario = `${caminho}.${randomUUID()}.tmp`;
  await writeFile(temporario, dados, "utf8");
  await rename(temporario, caminho);
}

export const PASTA_LOCAL = join(import.meta.dirname, "..", ".local");

/** População por código IBGE (rules/ibge/populacao-<uf>-2025.csv, linhas "ibge;municipio;populacao"). */
async function carregarPopulacao(uf: string): Promise<Map<string, number>> {
  const arquivo = join(
    import.meta.dirname,
    "..",
    "..",
    "..",
    "rules",
    "ibge",
    `populacao-${uf.toLowerCase()}-2025.csv`,
  );
  let texto: string;
  try {
    texto = await readFile(arquivo, "utf8");
  } catch {
    throw new Error(
      `Sem tabela de população para ${uf} (${arquivo}). Use --todos-os-orgaos para não filtrar por população.`,
    );
  }
  const mapa = new Map<string, number>();
  for (const linha of texto.split(/\r?\n/)) {
    const [ibge, , habitantes] = linha.split(";");
    if (ibge && /^\d{7}$/.test(ibge) && habitantes) mapa.set(ibge, Number(habitantes));
  }
  return mapa;
}

/** Números de controle da rodada anterior do mesmo escopo (null na primeira rodada). */
async function numerosDaRodadaAnterior(
  raiz: string,
  escopo: string,
  dia: string,
): Promise<Set<string> | null> {
  const dias = (await readdir(raiz).catch(() => [] as string[]))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < dia)
    .sort();
  for (const anterior of dias.reverse()) {
    try {
      const dados = JSON.parse(
        await readFile(join(raiz, anterior, escopo, "resultados.json"), "utf8"),
      ) as { itens: { numero: string }[] };
      return new Set(dados.itens.map((item) => item.numero));
    } catch {
      continue;
    }
  }
  return null;
}

export async function rodarConsulta(
  filtros: z.infer<typeof filtroSchema>,
  {
    raiz = PASTA_LOCAL,
    agora = new Date(),
    consultar = consultarPncp,
    informarProgresso,
  }: {
    raiz?: string;
    agora?: Date;
    consultar?: typeof consultarPncp;
    informarProgresso?: (progresso: ProgressoConsulta) => void;
  } = {},
) {
  const populacao =
    filtros.populacaoMaxima === undefined ? undefined : await carregarPopulacao(filtros.uf);
  const dia = diaLocal(agora);
  const itens = await consultar(
    { ...filtros, populacao },
    agora,
    undefined,
    undefined,
    informarProgresso,
  );
  const escopo = escopoDaRodada(filtros.uf, filtros.perfil);
  const anteriores = await numerosDaRodadaAnterior(raiz, escopo, dia);
  const marcados = itens.map((item) => ({
    ...item,
    novo: anteriores !== null && !anteriores.has(item.numero),
  }));
  const resumo = montarResumo(dia, filtros, itens);
  const assunto = `Monitor PNCP · ${nomeRegiao(filtros.uf)} · ${dia}`;
  const pasta = join(raiz, dia, escopo);
  await mkdir(pasta, { recursive: true });
  await escrever(join(pasta, "resumo.txt"), resumo);
  await escrever(join(pasta, "resumo.html"), montarHtml(dia, filtros, marcados, agora));
  await escrever(
    join(pasta, "resumo.eml"),
    `Subject: =?UTF-8?B?${Buffer.from(assunto).toString("base64")}?=\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n${resumo.replaceAll("\n", "\r\n")}`,
  );
  await escrever(
    join(pasta, "resultados.json"),
    JSON.stringify({ coletadoEm: agora.toISOString(), filtros, itens }, null, 2) + "\n",
  );
  return { itens, pasta, assunto, resumo };
}
