import { parse as parseYaml } from "yaml";
import { z } from "zod";

const regraPlataformaSchema = z.object({
  nome: z.string(),
  papel: z.string().optional(),
  sinais: z.array(z.string()).min(1),
  /** Domínios aceitos como fonte, quando não é o domínio inteiro (ex.: "pm{municipio}.fornecedor.com.br"). */
  dominios_aceitos: z.array(z.string().regex(/^[a-z0-9{}-]+(\.[a-z0-9-]+)+$/)).optional(),
  vistos_em: z.array(z.string()).optional(),
  falha_observada: z.string().optional(),
});

const arquivoPlataformasSchema = z.record(z.string(), regraPlataformaSchema);

export interface RegraPlataforma {
  chave: string;
  nome: string;
  /** O que o fornecedor faz no portal (ex.: "transparência", "e-SIC"). */
  papel?: string;
  sinais: string[];
  dominiosAceitos?: string[];
}

export function carregarPlataformas(textoYaml: string): RegraPlataforma[] {
  const bruto = arquivoPlataformasSchema.parse(parseYaml(textoYaml));
  return Object.entries(bruto).map(([chave, regra]) => ({
    chave,
    nome: regra.nome,
    papel: regra.papel,
    sinais: regra.sinais,
    dominiosAceitos: regra.dominios_aceitos,
  }));
}

export interface SinalPlataforma {
  chave: string;
  nome: string;
  papel?: string;
  sinal: string;
  origem: "dominio" | "html";
  pagina: string;
}

/**
 * Acha sinais de plataforma (`rules/plataformas.yaml`) na pagina dada: um
 * sinal pode ser um dominio visto nas requisicoes de rede durante o
 * carregamento, ou um trecho literal do HTML renderizado. Retorna TODOS os
 * sinais encontrados, nao so o primeiro -- uma pagina pode usar mais de um
 * fornecedor (achado real: a homepage de Aiquara carrega algo da SAI, mas a
 * consulta de receitas e da Fator Sistemas; sao observacoes compativeis,
 * com escopos (paginas) diferentes). Lista vazia = nenhum sinal conhecido,
 * nunca chuta uma plataforma.
 */
export function identificarSinaisPlataforma(
  dominiosRequisicoes: string[],
  html: string,
  regras: RegraPlataforma[],
  pagina: string,
): SinalPlataforma[] {
  const encontrados: SinalPlataforma[] = [];

  for (const regra of regras) {
    for (const sinal of regra.sinais) {
      if (dominiosRequisicoes.some((dominio) => dominio.includes(sinal))) {
        encontrados.push({
          chave: regra.chave,
          nome: regra.nome,
          papel: regra.papel,
          sinal,
          origem: "dominio",
          pagina,
        });
        continue;
      }
      if (html.includes(sinal)) {
        encontrados.push({
          chave: regra.chave,
          nome: regra.nome,
          papel: regra.papel,
          sinal,
          origem: "html",
          pagina,
        });
      }
    }
  }

  return encontrados;
}

/**
 * Domínios dos fornecedores de `rules/plataformas.yaml` (só os sinais que
 * são nomes de domínio, não trechos de HTML como "<title>SAI -"). Uma página
 * nesses domínios pode ser a fonte de uma informação do município (Cartilha
 * PNTP 2026, p. 50, item g: a informação pode estar em outro site, desde que
 * o link leve direto às informações do órgão). Quando o fornecedor declara
 * `dominios_aceitos`, valem só eles: `{municipio}` é trocado pelo nome do
 * domínio .gov.br do portal em `fonteAceita` (o subdomínio identifica o
 * município; caso real: Pintadas, pmpintadas.transparenciaoficialba.com.br).
 */
export function dominiosFornecedores(regras: RegraPlataforma[]): string[] {
  return regras.flatMap((regra) =>
    (regra.dominiosAceitos ?? regra.sinais)
      .map((sinal) => sinal.trim().toLowerCase())
      .filter((sinal) => /^[a-z0-9{}-]+(\.[a-z0-9-]+)+$/.test(sinal)),
  );
}
