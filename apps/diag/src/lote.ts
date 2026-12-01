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

export interface ContagensCidade {
  atende: number;
  nao_atende: number;
  parcial: number;
  nao_verificado: number;
}

/** O que o diagnóstico de uma prefeitura devolve ao lote. */
export interface ExecucaoUnica {
  municipio: string;
  outDir: string;
  motivoFalhaColeta: string | null;
  contagens?: ContagensCidade;
  segundos?: number;
  /** Itens essenciais pendentes pelo CSV oficial de 2026 (de 38); `null` sem dado. */
  essenciaisPendentes?: number | null;
}

/**
 * Portal bloqueado: a coleta terminou, mas quase nada pôde ser lido. Caso de
 * Lagoa Real (30/11/2026): "concluído" com 19 de 19 critérios não verificados,
 * porque o portal recusa navegador automatizado. Limiar: nenhum critério lido
 * ou 90% ou mais sem verificação.
 */
export const LIMIAR_PORTAL_BLOQUEADO = 0.9;

export function portalBloqueado(contagens: ContagensCidade | undefined): boolean {
  if (!contagens) return false;
  const lidos = contagens.atende + contagens.nao_atende + contagens.parcial;
  const total = lidos + contagens.nao_verificado;
  return total > 0 && (lidos === 0 || contagens.nao_verificado / total >= LIMIAR_PORTAL_BLOQUEADO);
}

type Situacao = "concluido" | "coleta_incompleta" | "portal_bloqueado";

export type SituacaoLote =
  | ({
      ibge: string;
      situacao: Situacao;
      municipio: string;
      outDir: string;
      /** Motivo da coleta incompleta ou do bloqueio. */
      motivo?: string;
      tentativas: number;
    } & Omit<ExecucaoUnica, "municipio" | "outDir" | "motivoFalhaColeta">)
  | { ibge: string; situacao: "erro"; motivo: string; tentativas: number };

function classificar(alvo: AlvoLote, execucao: ExecucaoUnica, tentativas: number): SituacaoLote {
  const base = {
    ibge: alvo.ibge,
    municipio: execucao.municipio,
    outDir: execucao.outDir,
    tentativas,
    contagens: execucao.contagens,
    segundos: execucao.segundos,
    essenciaisPendentes: execucao.essenciaisPendentes,
  };
  if (execucao.motivoFalhaColeta !== null)
    return { ...base, situacao: "coleta_incompleta", motivo: execucao.motivoFalhaColeta };
  if (portalBloqueado(execucao.contagens))
    return {
      ...base,
      situacao: "portal_bloqueado",
      motivo: "o portal não deixou ler os critérios (quase tudo ficou não verificado)",
    };
  return { ...base, situacao: "concluido" };
}

async function rodar(
  alvo: AlvoLote,
  executar: (alvo: AlvoLote) => Promise<ExecucaoUnica>,
  tentativas: number,
  log: (mensagem: string) => void,
): Promise<SituacaoLote> {
  try {
    return classificar(alvo, await executar(alvo), tentativas);
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : String(erro);
    log(`Erro em IBGE ${alvo.ibge}: ${motivo}`);
    return { ibge: alvo.ibge, situacao: "erro", motivo, tentativas };
  }
}

/**
 * Roda os alvos um por vez (nunca em paralelo: a regra de uma requisição por
 * vez por domínio vale também entre prefeituras do mesmo fornecedor). Um
 * erro numa prefeitura não interrompe as demais; fica registrado no resumo.
 * No fim, as cidades com coleta incompleta ou portal bloqueado rodam mais uma
 * vez (falhas de rede passageiras), para o lote dispensar acompanhamento.
 */
export async function executarLote(
  alvos: AlvoLote[],
  executar: (alvo: AlvoLote) => Promise<ExecucaoUnica>,
  log: (mensagem: string) => void = console.log,
): Promise<SituacaoLote[]> {
  const situacoes: SituacaoLote[] = [];
  for (const [indice, alvo] of alvos.entries()) {
    log(`\n[${indice + 1}/${alvos.length}] IBGE ${alvo.ibge}`);
    situacoes.push(await rodar(alvo, executar, 1, log));
  }

  const repetir = situacoes
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.situacao === "coleta_incompleta" || s.situacao === "portal_bloqueado");
  for (const [n, { s, i }] of repetir.entries()) {
    log(`\n[2ª tentativa ${n + 1}/${repetir.length}] IBGE ${s.ibge}`);
    situacoes[i] = await rodar(alvos[i]!, executar, 2, log);
  }
  return situacoes;
}

/** Só vira e-mail quem tem algo certo a dizer: achado no portal ou essencial pendente no CSV. */
export function candidatoEmail(s: SituacaoLote): { candidato: boolean; motivo: string } {
  if (s.situacao === "erro") return { candidato: false, motivo: "relatório não gerado" };
  if (s.situacao === "portal_bloqueado")
    return { candidato: false, motivo: "portal bloqueado: nunca entra como candidato" };
  if (s.situacao === "coleta_incompleta")
    return { candidato: false, motivo: "coleta não concluída: rodar de novo antes" };
  const achados = (s.contagens?.nao_atende ?? 0) + (s.contagens?.parcial ?? 0);
  const pendentes = s.essenciaisPendentes ?? 0;
  if (achados > 0 && pendentes > 0)
    return {
      candidato: true,
      motivo: `${achados} achado(s) no portal e essenciais pendentes no Radar`,
    };
  if (achados > 0) return { candidato: true, motivo: `${achados} achado(s) no portal` };
  if (pendentes > 0)
    return { candidato: true, motivo: "sem achado no portal; essenciais pendentes no Radar" };
  return { candidato: false, motivo: "sem achado no portal e sem essencial pendente no CSV" };
}

const ROTULO: Record<SituacaoLote["situacao"], string> = {
  concluido: "concluído",
  coleta_incompleta: "coleta do portal não concluída",
  portal_bloqueado: "portal bloqueado",
  erro: "erro, relatório não gerado",
};

export function montarResumoLote(situacoes: SituacaoLote[]): string {
  const linhas = situacoes.map((s) => {
    const tentativa = s.tentativas > 1 ? " (2ª tentativa)" : "";
    switch (s.situacao) {
      case "concluido":
        return `- ${s.municipio} (${s.ibge}): concluído${tentativa} — ${s.outDir}`;
      case "coleta_incompleta":
        return `- ${s.municipio} (${s.ibge}): relatório gerado, coleta do portal não concluída (${s.motivo})${tentativa} — ${s.outDir}`;
      case "portal_bloqueado":
        return `- ${s.municipio} (${s.ibge}): portal bloqueado, ${s.motivo}${tentativa} — ${s.outDir}`;
      case "erro":
        return `- IBGE ${s.ibge}: erro, relatório não gerado (${s.motivo})`;
    }
  });
  const concluidos = situacoes.filter((s) => s.situacao === "concluido").length;
  const candidatos = situacoes.filter((s) => candidatoEmail(s).candidato).length;
  return [
    `Lote: ${concluidos} de ${situacoes.length} prefeitura(s) concluída(s); ${candidatos} candidata(s) a e-mail.`,
    ...linhas,
  ].join("\n");
}

/**
 * Resumo do lote em CSV (separador ";", abre no Excel), uma linha por cidade.
 * "essenciais_pendentes_csv_2026": quantos dos 38 itens essenciais faltaram
 * pelo CSV oficial; o CSV não diz quais, e o diagnóstico não adivinha.
 */
export function montarCsvLote(situacoes: SituacaoLote[]): string {
  const cabecalho = [
    "municipio",
    "ibge",
    "situacao",
    "tentativas",
    "tempo_s",
    "nao_atende",
    "parcial",
    "atende",
    "nao_verificado",
    "pct_nao_verificado",
    "essenciais_pendentes_csv_2026",
    "candidato_email",
    "motivo",
    "pasta",
  ];
  const linhas = situacoes.map((s) => {
    const c = s.situacao === "erro" ? undefined : s.contagens;
    const total = c ? c.atende + c.nao_atende + c.parcial + c.nao_verificado : 0;
    const pendentes = s.situacao === "erro" ? undefined : s.essenciaisPendentes;
    const email = candidatoEmail(s);
    return [
      s.situacao === "erro" ? "" : s.municipio,
      s.ibge,
      ROTULO[s.situacao],
      s.tentativas,
      s.situacao === "erro" ? "" : (s.segundos ?? ""),
      c?.nao_atende ?? "",
      c?.parcial ?? "",
      c?.atende ?? "",
      c?.nao_verificado ?? "",
      total ? `${Math.round((100 * c!.nao_verificado) / total)}%` : "",
      pendentes === undefined || pendentes === null
        ? "sem dado"
        : `${pendentes} de 38 itens (o CSV não diz quais)`,
      email.candidato ? "sim" : "não",
      email.motivo,
      s.situacao === "erro" ? "" : s.outDir,
    ]
      .map((v) => String(v).replaceAll(";", ","))
      .join(";");
  });
  return [cabecalho.join(";"), ...linhas].join("\n") + "\n";
}
