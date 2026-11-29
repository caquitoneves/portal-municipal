import type { ResultadoOficial } from "../pntp/resultado-oficial.ts";
import type { ResultadoComparaveis } from "../pntp/comparaveis.ts";
import type { Evidencia } from "../portal/evidencia.ts";

function formatarPercentual(valor: number): string {
  return `${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(valor)}%`;
}

function pluralCriterio(quantidade: number): string {
  return quantidade === 1 ? "critério essencial pendente" : "critérios essenciais pendentes";
}

/**
 * Resumo em 3 linhas (spec M1 secao 4.1). `criteriosPendentes` e a lista de
 * codigos do PNTP (ex.: "11.6") por tras das pendencias -- so vem das
 * verificacoes automaticas (Playwright, ainda nao implementadas neste
 * passo), por isso e opcional: sem ela, o resumo nao inventa uma lista.
 */
export function montarResumo(resultado: ResultadoOficial, criteriosPendentes?: string[]): string {
  const indiceFmt = formatarPercentual(resultado.indice2026);

  if (resultado.essenciaisPendentes === 0) {
    return `Índice ${indiceFmt}, nível ${resultado.nivel2026 ?? "não identificado"} com todos os essenciais atendidos. Quais critérios essenciais: consulte o Radar da Transparência (o CSV oficial não informa).`;
  }

  if (!resultado.faixaIndice) {
    return `Índice ${indiceFmt}, abaixo da faixa de Prata (75,00%). Quais critérios essenciais: consulte o Radar da Transparência (o CSV oficial não informa).`;
  }

  if (resultado.essenciaisPendentes === null) {
    return `Índice ${indiceFmt}, acima da faixa do ${resultado.faixaIndice.nome} (${formatarPercentual(resultado.faixaIndice.minimo)}); percentual de essenciais não informado no CSV oficial. Quais critérios essenciais: consulte o Radar da Transparência (o CSV oficial não informa).`;
  }

  const lista =
    criteriosPendentes && criteriosPendentes.length > 0
      ? ` (${criteriosPendentes.join(", ")})`
      : "";

  return (
    `Índice ${indiceFmt}, acima da faixa do ${resultado.faixaIndice.nome} ` +
    `(${formatarPercentual(resultado.faixaIndice.minimo)}); o selo não veio por ${resultado.essenciaisPendentes} ` +
    `${pluralCriterio(resultado.essenciaisPendentes)}${lista}. Quais critérios essenciais: consulte o Radar da Transparência (o CSV oficial não informa).`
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

const PESO_SEVERIDADE_CONFIRMADA: Record<"nao_atende" | "parcial", number> = {
  nao_atende: 0,
  parcial: 1,
};

const MAX_ACHADOS = 3;

function categoriaDoItem(item: string): string {
  return item.startsWith("pagina:") ? item.slice("pagina:".length) : item.split(":")[0]!;
}

/**
 * Ate 3 achados principais (spec M1 secao 4.3): so problemas CONFIRMADOS
 * (nao_atende, depois parcial). "nao_verificado" nao e um achado -- e
 * incerteza nossa, nao um problema do portal; fica em `montarNaoVerificados`,
 * numa secao separada, para o relatorio nao misturar "achamos um problema"
 * com "nao conseguimos confirmar" (CLAUDE.md regra 4).
 */
export function montarAchados(evidencias: Evidencia[]): string | null {
  const confirmadosOrdenados = evidencias
    .filter(
      (e): e is Evidencia & { resultado: "nao_atende" | "parcial" } =>
        e.resultado === "nao_atende" || e.resultado === "parcial",
    )
    .sort(
      (a, b) => PESO_SEVERIDADE_CONFIRMADA[a.resultado] - PESO_SEVERIDADE_CONFIRMADA[b.resultado],
    );
  const vistos = new Set<string>();
  const confirmados = confirmadosOrdenados
    .filter((e) => {
      const categoria = categoriaDoItem(e.item);
      if (vistos.has(categoria)) return false;
      vistos.add(categoria);
      return true;
    })
    .slice(0, MAX_ACHADOS);

  if (confirmados.length === 0) {
    return null;
  }

  return confirmados
    .map(
      (e) =>
        `- **${e.item}** (${e.resultado}): ${e.trecho} — evidência: ${e.url}, coletado em ${e.coletadoEm}.`,
    )
    .join("\n");
}

/**
 * Itens que a coleta automatica nao conseguiu confirmar (nem "atende" nem
 * problema confirmado) -- lista separada dos achados, para ficar claro que
 * e algo a conferir, nao uma falha encontrada.
 */
export function montarNaoVerificados(evidencias: Evidencia[]): string | null {
  const pendentes = evidencias.filter((e) => e.resultado === "nao_verificado");

  if (pendentes.length === 0) {
    return null;
  }

  const grupos = new Map<string, Evidencia[]>();
  for (const evidencia of pendentes) {
    const chave = `${evidencia.url}\n${evidencia.coletadoEm}\n${evidencia.trecho}`;
    const grupo = grupos.get(chave) ?? [];
    grupo.push(evidencia);
    grupos.set(chave, grupo);
  }

  return [...grupos.values()]
    .map((grupo) => {
      const itens = [...new Set(grupo.map((e) => e.item))].join(", ");
      const evidencia = grupo[0]!;
      return `- **${itens}**: ${evidencia.trecho} — evidência: ${evidencia.url}, coletado em ${evidencia.coletadoEm}.`;
    })
    .join("\n");
}

export function montarConferidoOk(evidencias: Evidencia[]): string {
  const positivos = evidencias.filter((e) => e.resultado === "atende");
  if (positivos.length === 0) return "Nenhum item positivo foi confirmado nesta coleta.";
  return positivos
    .map((e) => `- **${e.item}**: ${e.trecho} — ${e.url}, coletado em ${e.coletadoEm}.`)
    .join("\n");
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
  criteriosPendentes?: string[],
  evidencias?: Evidencia[],
  motivoFalhaColeta: string | null = null,
): string {
  const comparacao = montarComparacao(comparaveis);
  const avisoColeta = montarAvisoColeta(motivoFalhaColeta);
  const achados = evidencias ? montarAchados(evidencias) : null;
  const naoVerificados = evidencias ? montarNaoVerificados(evidencias) : null;
  const conferidoOk = evidencias ? montarConferidoOk(evidencias) : null;

  const blocos = [
    `# Diagnóstico — ${resultado.municipio}/${resultado.uf}`,
    "",
    "## Resumo",
    "",
    montarResumo(resultado, criteriosPendentes),
    "",
  ];

  if (avisoColeta !== null) {
    blocos.push("## Coleta do portal não concluída", "", avisoColeta, "");
  }

  if (comparacao !== null) {
    blocos.push("## Comparação com o território", "", comparacao, "");
  }

  if (conferidoOk !== null) {
    blocos.push("## O que foi conferido e está ok", "", conferidoOk, "");
  }

  if (achados !== null) {
    blocos.push("## Até 3 achados principais", "", achados, "");
  }

  if (naoVerificados !== null) {
    blocos.push("## Itens não verificados automaticamente", "", naoVerificados, "");
  }

  blocos.push("---", "", RODAPE.replace("{data}", dataColeta), "");

  return blocos.join("\n");
}
