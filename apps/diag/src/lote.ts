import { z } from "zod";

/**
 * Modo lote (spec M1 secao 2): `--lote alvos.csv`. Formato, no mesmo
 * padrao do CSV oficial do PNTP:
 *
 *   ibge;url
 *   2924306;
 *   2930808;https://www.soutosoares.ba.gov.br
 *
 * - cabecalho obrigatorio, com a coluna `ibge`; `url` e opcional (vazia =
 *   URL da coluna `site` do CSV oficial, como no `--ibge` sozinho);
 * - separador `;` ou `,` (o do cabecalho vale para o arquivo todo);
 * - linhas em branco e iniciadas por `#` sao ignoradas; BOM aceito.
 */

const alvoSchema = z.object({
  ibge: z.string().regex(/^\d{7}$/, "código IBGE deve ter 7 dígitos"),
  url: z.string().url("URL inválida").optional(),
});

export type AlvoLote = z.infer<typeof alvoSchema>;

const BOM = String.fromCharCode(0xfeff);

export function parseArquivoLote(conteudo: string): AlvoLote[] {
  const linhas = conteudo
    .replace(new RegExp(`^${BOM}`), "")
    .split(/\r?\n/)
    .map((linha, indice) => ({ texto: linha.trim(), numero: indice + 1 }))
    .filter((linha) => linha.texto !== "" && !linha.texto.startsWith("#"));

  const cabecalho = linhas.shift();
  if (!cabecalho) {
    throw new Error("Arquivo de lote vazio: esperado um cabeçalho com a coluna 'ibge'.");
  }

  const separador = cabecalho.texto.includes(";") ? ";" : ",";
  const colunas = cabecalho.texto.split(separador).map((c) => c.trim().toLowerCase());
  const posIbge = colunas.indexOf("ibge");
  const posUrl = colunas.indexOf("url");
  if (posIbge === -1) {
    throw new Error(
      `Arquivo de lote sem a coluna 'ibge' no cabeçalho (linha ${cabecalho.numero}).`,
    );
  }

  const alvos: AlvoLote[] = [];
  const vistos = new Set<string>();
  for (const linha of linhas) {
    const campos = linha.texto.split(separador).map((c) => c.trim());
    const url = posUrl === -1 ? "" : (campos[posUrl] ?? "");
    const resultado = alvoSchema.safeParse({
      ibge: campos[posIbge] ?? "",
      url: url === "" ? undefined : url,
    });
    if (!resultado.success) {
      const motivos = resultado.error.issues.map((issue) => issue.message).join("; ");
      throw new Error(`Arquivo de lote, linha ${linha.numero}: ${motivos}.`);
    }
    if (vistos.has(resultado.data.ibge)) {
      throw new Error(
        `Arquivo de lote, linha ${linha.numero}: código IBGE ${resultado.data.ibge} repetido.`,
      );
    }
    vistos.add(resultado.data.ibge);
    alvos.push(resultado.data);
  }

  if (alvos.length === 0) {
    throw new Error("Arquivo de lote sem nenhuma prefeitura depois do cabeçalho.");
  }
  return alvos;
}

export type SituacaoLote =
  | { ibge: string; situacao: "concluido"; municipio: string; outDir: string }
  | {
      ibge: string;
      situacao: "coleta_incompleta";
      municipio: string;
      outDir: string;
      motivo: string;
    }
  | { ibge: string; situacao: "erro"; motivo: string };

export interface ExecucaoUnica {
  municipio: string;
  outDir: string;
  motivoFalhaColeta: string | null;
}

/**
 * Roda os alvos um por vez (nunca em paralelo: a regra de uma requisição por
 * vez por domínio vale também entre prefeituras do mesmo fornecedor). Um
 * erro numa prefeitura não interrompe as demais; fica registrado no resumo.
 */
export async function executarLote(
  alvos: AlvoLote[],
  executar: (alvo: AlvoLote) => Promise<ExecucaoUnica>,
  log: (mensagem: string) => void = console.log,
): Promise<SituacaoLote[]> {
  const situacoes: SituacaoLote[] = [];

  for (const [indice, alvo] of alvos.entries()) {
    log(`\n[${indice + 1}/${alvos.length}] IBGE ${alvo.ibge}`);
    try {
      const execucao = await executar(alvo);
      situacoes.push(
        execucao.motivoFalhaColeta === null
          ? {
              ibge: alvo.ibge,
              situacao: "concluido",
              municipio: execucao.municipio,
              outDir: execucao.outDir,
            }
          : {
              ibge: alvo.ibge,
              situacao: "coleta_incompleta",
              municipio: execucao.municipio,
              outDir: execucao.outDir,
              motivo: execucao.motivoFalhaColeta,
            },
      );
    } catch (erro) {
      const motivo = erro instanceof Error ? erro.message : String(erro);
      log(`Erro em IBGE ${alvo.ibge}: ${motivo}`);
      situacoes.push({ ibge: alvo.ibge, situacao: "erro", motivo });
    }
  }

  return situacoes;
}

export function montarResumoLote(situacoes: SituacaoLote[]): string {
  const linhas = situacoes.map((s) => {
    switch (s.situacao) {
      case "concluido":
        return `- ${s.municipio} (${s.ibge}): concluído — ${s.outDir}`;
      case "coleta_incompleta":
        return `- ${s.municipio} (${s.ibge}): relatório gerado, coleta do portal não concluída (${s.motivo}) — ${s.outDir}`;
      case "erro":
        return `- IBGE ${s.ibge}: erro, relatório não gerado (${s.motivo})`;
    }
  });
  const concluidos = situacoes.filter((s) => s.situacao === "concluido").length;
  return [`Lote: ${concluidos} de ${situacoes.length} prefeitura(s) concluída(s).`, ...linhas].join(
    "\n",
  );
}
