import { parse as parseYaml } from "yaml";
import { z } from "zod";

const regraPlataformaSchema = z.object({
  nome: z.string(),
  sinais: z.array(z.string()).min(1),
  vistos_em: z.array(z.string()).optional(),
  falha_observada: z.string().optional(),
});

const arquivoPlataformasSchema = z.record(z.string(), regraPlataformaSchema);

export interface RegraPlataforma {
  chave: string;
  nome: string;
  sinais: string[];
}

export function carregarPlataformas(textoYaml: string): RegraPlataforma[] {
  const bruto = arquivoPlataformasSchema.parse(parseYaml(textoYaml));
  return Object.entries(bruto).map(([chave, regra]) => ({
    chave,
    nome: regra.nome,
    sinais: regra.sinais,
  }));
}

/**
 * Identifica a plataforma do portal por sinais em `rules/plataformas.yaml`:
 * um sinal pode ser um dominio visto nas requisicoes de rede durante o
 * carregamento da pagina, ou um trecho literal do HTML renderizado.
 * Retorna `null` quando nenhum sinal bate -- nunca chuta uma plataforma.
 */
export function identificarPlataforma(
  dominiosRequisicoes: string[],
  html: string,
  regras: RegraPlataforma[],
): RegraPlataforma | null {
  for (const regra of regras) {
    const bateu = regra.sinais.some(
      (sinal) =>
        dominiosRequisicoes.some((dominio) => dominio.includes(sinal)) || html.includes(sinal),
    );
    if (bateu) {
      return regra;
    }
  }
  return null;
}
