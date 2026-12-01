import { ESSENCIAIS_TOTAL_2026, type ResultadoOficial } from "../pntp/resultado-oficial.ts";
import {
  dataBrasilia,
  dataCurtaBrasilia,
  linhaFornecedores,
  nomeDoItem,
  situacaoPorExtenso,
} from "./rotulos.ts";
import type { ResultadoComparaveis } from "../pntp/comparaveis.ts";
import type { Evidencia, ResultadoVerificacao } from "../portal/evidencia.ts";

function formatarPercentual(valor: number): string {
  return `${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(valor)}%`;
}

function pluralItensEssenciais(quantidade: number): string {
  return quantidade === 1
    ? "item de verificação essencial pendente"
    : "itens de verificação essenciais pendentes";
}

const QUAIS_ITENS = "Quais itens: consulte o Radar da Transparência (o CSV oficial não informa).";

/**
 * Resumo em 3 linhas (spec M1 seção 4.1). Os essenciais pendentes são
 * itens de verificação (de 38), não critérios (Cartilha PNTP 2026, p. 39-40).
 * O CSV oficial não diz quais itens ficaram pendentes, então o resumo nunca
 * lista nenhum (Plano Norte: nada especulativo no relatório).
 */
export function montarResumo(resultado: ResultadoOficial): string {
  const indiceFmt = formatarPercentual(resultado.indice2026);

  if (resultado.essenciaisPendentes === 0) {
    return `Índice ${indiceFmt}, nível ${resultado.nivel2026 ?? "não identificado"} com todos os itens de verificação essenciais atendidos.`;
  }

  if (!resultado.faixaIndice) {
    return `Índice ${indiceFmt}, abaixo da faixa de Prata (75,00%). ${QUAIS_ITENS}`;
  }

  if (resultado.essenciaisPendentes === null) {
    return `Índice ${indiceFmt}, acima da faixa do ${resultado.faixaIndice.nome} (${formatarPercentual(resultado.faixaIndice.minimo)}); percentual de essenciais não informado no CSV oficial. ${QUAIS_ITENS}`;
  }

  return (
    `Índice ${indiceFmt}, acima da faixa do ${resultado.faixaIndice.nome} ` +
    `(${formatarPercentual(resultado.faixaIndice.minimo)}); o selo não veio por ${resultado.essenciaisPendentes} ` +
    `${pluralItensEssenciais(resultado.essenciaisPendentes)} (de ${ESSENCIAIS_TOTAL_2026}). ${QUAIS_ITENS}`
  );
}

/**
 * Comparacao com o territorio. Retorna `null` quando a secao deve ser
 * omitida (spec M1 secao 4.2: "so mostrar se os vizinhos estiverem
 * melhores"); quando os comparaveis nao estao disponiveis, isso e informado
 * explicitamente em vez de omitir a secao.
 */
export function montarComparacao(comparaveis: ResultadoComparaveis): string | null {
  if (!comparaveis.disponivel) {
    return "Comparáveis não disponíveis.";
  }

  if (comparaveis.melhoresQueAlvo.length === 0 && comparaveis.seloComIndiceMenor.length === 0) {
    return null;
  }

  const linhas = [`Território de Identidade: ${comparaveis.territorio}.`];

  if (comparaveis.mediaIndice !== null) {
    linhas.push(`Média do território: ${formatarPercentual(comparaveis.mediaIndice)}.`);
  }

  for (const c of comparaveis.seloComIndiceMenor) {
    linhas.push(
      `${c.municipio} ganhou selo ${c.nivel2026} com índice menor (${formatarPercentual(c.indice2026)}).`,
    );
  }

  for (const c of comparaveis.melhoresQueAlvo) {
    linhas.push(
      `${c.municipio}: índice ${formatarPercentual(c.indice2026)}${c.nivel2026 ? ` (${c.nivel2026})` : ""}.`,
    );
  }

  return linhas.join("\n");
}

/**
 * Prioridade para escolher a seção de um item: problema confirmado > prova >
 * incerteza. Um "não verificado" (falha de coleta num link extra) não desfaz
 * uma prova (caso real: e-SIC de Ibitiara confirmado e outro link do e-SIC sem
 * resposta); um problema confirmado, sim, vence o "ok".
 */
const GRAVIDADE: Record<ResultadoVerificacao, number> = {
  nao_atende: 0,
  parcial: 1,
  atende: 2,
  nao_verificado: 3,
};

export interface ItemConsolidado {
  item: string;
  /** O resultado mais prioritário entre as evidências do item; decide a seção. */
  resultado: ResultadoVerificacao;
  /** Só as evidências com esse resultado. */
  evidencias: Evidencia[];
}

/**
 * Cada item vai para uma única seção do relatório, a do resultado mais
 * prioritário (não atende > parcial > atende > não verificado; ver
 * `GRAVIDADE`), e sai numa única linha
 * com as evidências desse resultado. Achados reais: `pagina:ouvidoria` saiu
 * duas vezes em Souto Soares; um RREO com um bimestre completo e outro sem
 * anexo não pode aparecer ao mesmo tempo em "ok" e em "achados".
 */
export function consolidarPorItem(evidencias: Evidencia[]): ItemConsolidado[] {
  const porItem = new Map<string, Evidencia[]>();
  for (const evidencia of evidencias) {
    porItem.set(evidencia.item, [...(porItem.get(evidencia.item) ?? []), evidencia]);
  }
  return [...porItem.entries()].map(([item, lista]) => {
    const resultado = lista.reduce<ResultadoVerificacao>(
      (pior, e) => (GRAVIDADE[e.resultado] < GRAVIDADE[pior] ? e.resultado : pior),
      lista[0]!.resultado,
    );
    return { item, resultado, evidencias: lista.filter((e) => e.resultado === resultado) };
  });
}

function provas(evidencias: Evidencia[], rotulo: string): string {
  return evidencias
    .map((e) => {
      const captura = e.captura
        ? `; captura: ${e.captura}`
        : e.semCaptura
          ? `; sem captura (${e.semCaptura})`
          : "";
      return `${e.trecho} — ${rotulo}${e.url}, coletado em ${dataBrasilia(e.coletadoEm)}${captura}`;
    })
    .join("; ");
}

/**
 * A plataforma vira a linha "Fornecedores: ..." (ver `montarRelatorio`), não
 * um item das seções.
 */
function itensDasSecoes(evidencias: Evidencia[]): Evidencia[] {
  return evidencias.filter((e) => e.item !== "plataforma");
}

const MAX_ACHADOS = 3;

function categoriaDoItem(item: string): string {
  return item.startsWith("pagina:") ? item.slice("pagina:".length) : item.split(":")[0]!;
}

/**
 * Até 3 achados principais (spec M1 seção 4.3): só problemas CONFIRMADOS
 * (nao_atende, depois parcial). "nao_verificado" não é um achado -- é
 * incerteza nossa, não um problema do portal; fica em `montarNaoVerificados`,
 * numa seção separada, para o relatório não misturar "achamos um problema"
 * com "não conseguimos confirmar" (CLAUDE.md regra 4).
 */
function selecionarAchados(evidencias: Evidencia[]) {
  const vistos = new Set<string>();
  // O mesmo link quebrado sai uma vez só: um achado cujos destinos já estão
  // todos num achado escolhido antes não ocupa outra vaga. Erro real do
  // segundo lote (Baianópolis, 30/11/2026): o link "Receitas" saiu no achado
  // do menu e de novo como achado próprio; "Escuta Pública" gerou LDO e LOA.
  const destinosVistos = new Set<string>();
  return consolidarPorItem(itensDasSecoes(evidencias))
    .filter((i) => i.resultado === "nao_atende" || i.resultado === "parcial")
    .sort((a, b) => GRAVIDADE[a.resultado] - GRAVIDADE[b.resultado])
    .filter((i) => {
      const categoria = categoriaDoItem(i.item);
      if (vistos.has(categoria)) return false;
      const destinos = i.evidencias.flatMap((e) => (e.atalhos ?? []).map((a) => a.destino));
      if (destinos.length > 0 && destinos.every((d) => destinosVistos.has(d))) return false;
      vistos.add(categoria);
      for (const destino of destinos) destinosVistos.add(destino);
      return true;
    })
    .slice(0, MAX_ACHADOS);
}

function formatarAchado(i: ReturnType<typeof selecionarAchados>[number]) {
  return `- **${nomeDoItem(i.item)}** (${situacaoPorExtenso(i.resultado)}): ${provas(i.evidencias, "evidência: ")}.`;
}

export function montarAchados(evidencias: Evidencia[]): string | null {
  return selecionarAchados(evidencias).map(formatarAchado).join("\n") || null;
}

/**
 * Itens que a coleta automática não conseguiu confirmar (nem "atende" nem
 * problema confirmado) -- lista separada dos achados, para ficar claro que
 * é algo a conferir, não uma falha encontrada. Itens com exatamente a mesma
 * prova (ex.: a homepage não respondeu) saem juntos numa linha.
 */
export function montarNaoVerificados(evidencias: Evidencia[]): string | null {
  const pendentes = consolidarPorItem(itensDasSecoes(evidencias)).filter(
    (i) => i.resultado === "nao_verificado",
  );

  if (pendentes.length === 0) {
    return null;
  }

  const grupos = new Map<string, string[]>();
  for (const { item, evidencias: lista } of pendentes) {
    const prova = provas(lista, "evidência: ");
    grupos.set(prova, [...(grupos.get(prova) ?? []), nomeDoItem(item)]);
  }

  return [...grupos.entries()]
    .map(([prova, itens]) => `- **${itens.join("; ")}** (não verificado): ${prova}.`)
    .join("\n");
}

export function montarConferidoOk(evidencias: Evidencia[]): string {
  const positivos = consolidarPorItem(itensDasSecoes(evidencias)).filter(
    (i) => i.resultado === "atende",
  );
  if (positivos.length === 0) return "Nenhum item positivo foi confirmado nesta coleta.";
  const conferidos = new Set(evidencias.map((e) => e.item));
  return positivos
    .map(
      (i) =>
        `- **${nomeDoItem(i.item)}** (${situacaoDoOk(i.item, conferidos)}): ${provas(i.evidencias, "")}.`,
    )
    .join("\n");
}

/** Categorias cuja "página da seção" não é o critério inteiro (3.1, 4.1, 11.5, 11.6). */
const PAGINAS_DE_CRITERIO_COM_DADOS = ["receitas", "despesas", "rgf", "rreo"];

/**
 * Pedido do fundador (29/11/2026): achar a página de despesas não é atender o
 * 4.1 (achado real: o Radar reprovou o 4.1 de Souto Soares na série
 * histórica). Para essas páginas, "página encontrada" e, se a atualidade e a
 * série histórica da categoria não estiverem no relatório, o aviso de que não
 * foram conferidas.
 */
function situacaoDoOk(item: string, conferidos: Set<string>): string {
  const categoria = item.startsWith("pagina:") ? item.slice("pagina:".length) : null;
  if (!categoria || !PAGINAS_DE_CRITERIO_COM_DADOS.includes(categoria)) return "atende";
  const conferiuDados =
    conferidos.has(`${categoria}:atualidade`) && conferidos.has(`${categoria}:serie_historica`);
  return conferiuDados
    ? "página encontrada"
    : "página encontrada; atualidade e série histórica não conferidas";
}

/** A linha "Fornecedores: ..." sai da evidência de plataforma; sem ela, nada. */
export function montarFornecedores(evidencias: Evidencia[]): string | null {
  const plataforma = evidencias.find((e) => e.item === "plataforma");
  if (!plataforma) return null;
  // Evidência gravada antes do campo `fornecedores` existir: usa o texto dela,
  // em vez de dizer "nenhum fornecedor" contra um "atende".
  if (!plataforma.fornecedores && plataforma.resultado === "atende") {
    return `Fornecedores: ${plataforma.trecho}.`;
  }
  return linhaFornecedores(plataforma.fornecedores ?? []);
}

const RODAPE =
  "Conferência automática em {data}. Não é a avaliação oficial do Tribunal de Contas " +
  "nem do PNTP. Nota estimada, sem promessa de nota ou selo.";

/**
 * Quando a coleta no portal falha por completo (excecao em `coletarAchados`:
 * timeout, crash, etc.), `evidencias` fica vazio -- e um relatorio so com
 * resumo/comparacao do PNTP parece "tudo limpo", quando na verdade nada foi
 * verificado. Essa secao deixa isso explicito, com o motivo, em vez de
 * silenciar a falha (achado real: um relatorio assim foi confundido com
 * "portal sem problemas").
 */
export function montarAvisoColeta(motivoFalha: string | null): string | null {
  if (motivoFalha === null) {
    return null;
  }
  return (
    `A coleta automática no portal não foi concluída (${motivoFalha}). ` +
    "O relatório conserva as evidências disponíveis; URLs sem resposta ou sem captura permanecem não verificadas."
  );
}

export function montarRelatorio(
  resultado: ResultadoOficial,
  comparaveis: ResultadoComparaveis,
  dataColeta: string,
  evidencias?: Evidencia[],
  motivoFalhaColeta: string | null = null,
): string {
  const comparacao = montarComparacao(comparaveis);
  const avisoColeta = montarAvisoColeta(motivoFalhaColeta);
  const achados = evidencias ? selecionarAchados(evidencias) : [];
  const naoVerificados = evidencias ? montarNaoVerificados(evidencias) : null;
  const conferidoOk = evidencias ? montarConferidoOk(evidencias) : null;

  const fornecedores = evidencias ? montarFornecedores(evidencias) : null;

  const blocos = [
    `# Diagnóstico — ${resultado.municipio}/${resultado.uf}`,
    "",
    "## Resumo",
    "",
    montarResumo(resultado),
    "",
  ];

  if (fornecedores !== null) {
    blocos.push(fornecedores, "");
  }

  if (avisoColeta !== null) {
    blocos.push("## Coleta do portal não concluída", "", avisoColeta, "");
  }

  if (comparacao !== null) {
    blocos.push("## Comparação com o território", "", comparacao, "");
  }

  if (conferidoOk !== null) {
    blocos.push("## O que foi conferido e está ok", "", conferidoOk, "");
  }

  if (achados.length) {
    blocos.push("## Até 3 achados principais", "");
    const grupos = [
      { resultado: "nao_atende", titulo: "### Não atende com evidência" },
      { resultado: "parcial", titulo: "### Parcial com evidência" },
    ];
    for (const { resultado, titulo } of grupos) {
      const linhas = achados.filter((item) => item.resultado === resultado).map(formatarAchado);
      if (linhas.length) blocos.push(titulo, "", linhas.join("\n"), "");
    }
  }

  if (naoVerificados !== null) {
    blocos.push("## Itens não verificados automaticamente", "", naoVerificados, "");
  }

  blocos.push("---", "", RODAPE.replace("{data}", dataCurtaBrasilia(dataColeta)), "");

  return blocos.join("\n");
}
