import type {
  TransparencyActor,
  TransparencyLoadPreview,
  TransparencyLoadStatus,
  TransparencyScope,
} from "@portal/contracts";

/** Limite do corpo da API (1 MiB), com folga para o JSON em volta do base64. */
export const LIMITE_BASE64 = 960_000;

/** Bytes → base64 em blocos, sem estourar a pilha em arquivos maiores. */
export function paraBase64(bytes: Uint8Array): string {
  let binario = "";
  for (let inicio = 0; inicio < bytes.length; inicio += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(inicio, inicio + 0x8000));
  }
  return btoa(binario);
}

/**
 * Lê só o cabeçalho de um arquivo SIGA para sugerir as unidades gestoras.
 * A validação de verdade é da API; aqui é só conveniência para o servidor.
 */
export function lerCabecalho(bytes: Uint8Array): { tabela: string; unidade: string } | null {
  const fim = bytes.indexOf(10);
  const linha = new TextDecoder("latin1").decode(bytes.subarray(0, fim < 0 ? 200 : fim));
  const cabecalho = linha.replace(/\r$/, "");
  if (cabecalho.length !== 162 || cabecalho[0] !== "0") return null;
  const tabela = cabecalho.slice(1, 16).trim();
  const unidade = cabecalho.slice(48, 52).trim();
  return tabela && /^\d{1,4}$/.test(unidade) ? { tabela, unidade } : null;
}

/** "2025-12" (campo de mês) ⇄ "202512" (competência SIGA). */
export function mesParaCompetencia(mes: string): string | null {
  const encontrado = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mes);
  return encontrado ? encontrado[1]! + encontrado[2]! : null;
}
export function competenciaLegivel(periodo: string): string {
  const nomes = [
    "jan",
    "fev",
    "mar",
    "abr",
    "mai",
    "jun",
    "jul",
    "ago",
    "set",
    "out",
    "nov",
    "dez",
  ];
  return nomes[Number(periodo.slice(4)) - 1] + "/" + periodo.slice(0, 4);
}

/** "1 empenho", "2 empenhos". */
export function contagem(quantidade: number, singular: string, plural: string): string {
  return quantidade + " " + (quantidade === 1 ? singular : plural);
}

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
/** Valores da API vêm em centavos inteiros. */
export function reais(centavos: number): string {
  return moeda.format(centavos / 100);
}

export const rotuloMudanca: Record<TransparencyLoadPreview["scopes"][number]["change"], string> = {
  new: "Nova no site",
  revision: "Substitui a publicada",
  unchanged: "Sem mudança",
};

export const rotuloSituacao: Record<TransparencyLoadStatus, string> = {
  staged: "Aguardando publicação",
  published: "Publicada",
  rejected: "Superada: reenviar",
};

/** "Você", o e-mail da pessoa da equipe ou, sem vínculo atual, "Pessoa da equipe". */
export function pessoa(ator: TransparencyActor): string {
  return ator.you ? "Você" : (ator.email ?? "Pessoa da equipe");
}

/** "dez/2025 e jan/2026 (unidade 9001)" para a listagem. */
export function competencias(escopos: readonly TransparencyScope[]): string {
  const porUnidade = new Map<string, string[]>();
  for (const escopo of escopos) {
    porUnidade.set(escopo.managementUnit, [
      ...(porUnidade.get(escopo.managementUnit) ?? []),
      competenciaLegivel(escopo.period),
    ]);
  }
  return [...porUnidade]
    .map(([unidade, meses]) => {
      const lista =
        meses.length > 1 ? meses.slice(0, -1).join(", ") + " e " + meses.at(-1) : meses[0];
      return `${lista} (unidade ${unidade})`;
    })
    .join("; ");
}

export interface LinhaEscopo {
  chave: number;
  unidade: string;
  mes: string;
}

/** Converte as linhas do formulário; devolve o erro legível da primeira linha inválida. */
export function escoposDeclarados(
  linhas: readonly LinhaEscopo[],
): { escopos: TransparencyScope[] } | { erro: string } {
  const escopos: TransparencyScope[] = [];
  for (const [indice, linha] of linhas.entries()) {
    const periodo = mesParaCompetencia(linha.mes);
    if (!/^\d{1,4}$/.test(linha.unidade.trim()) || !periodo) {
      return {
        erro: `Linha ${indice + 1}: informe a unidade gestora (até 4 dígitos) e a competência.`,
      };
    }
    escopos.push({ managementUnit: linha.unidade.trim(), period: periodo });
  }
  const chaves = escopos.map((e) => e.managementUnit + ":" + e.period);
  if (new Set(chaves).size !== chaves.length) {
    return { erro: "A mesma unidade e competência aparece mais de uma vez." };
  }
  if (!escopos.length) return { erro: "Declare ao menos uma unidade e competência." };
  return { escopos };
}

export const podeCarregar = (papel: string) =>
  ["admin", "editor", "implantacao", "transparencia"].includes(papel);
export const podePublicar = (papel: string) =>
  ["admin", "publicador", "implantacao"].includes(papel);
