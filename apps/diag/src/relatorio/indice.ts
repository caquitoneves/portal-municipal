import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { Evidencia, ResultadoVerificacao } from "../portal/evidencia.ts";
import { consolidarPorItem } from "./relatorio.ts";
import { dataCurtaBrasilia, situacaoPorExtenso } from "./rotulos.ts";

const SITUACOES: ResultadoVerificacao[] = ["atende", "nao_atende", "parcial", "nao_verificado"];

const resumoSchema = z.object({
  municipio: z.string(),
  uf: z.string(),
  ibge: z.string(),
  indice2026: z.number(),
  dataColeta: z.string(),
  pasta: z.string(),
  coletaConcluida: z.boolean(),
  contagens: z.object({
    atende: z.number(),
    nao_atende: z.number(),
    parcial: z.number(),
    nao_verificado: z.number(),
  }),
});

/** Conteúdo de `resumo.json` em cada pasta de saída; alimenta o `out/index.html`. */
export type ResumoDiagnostico = z.infer<typeof resumoSchema>;

/**
 * Quantos itens em cada situação, contando cada item uma vez, como nas seções
 * do relatório (`consolidarPorItem`). A plataforma não conta: ela vira a linha
 * "Fornecedores: ...".
 */
export function contarSituacoes(evidencias: Evidencia[]): ResumoDiagnostico["contagens"] {
  const contagens = { atende: 0, nao_atende: 0, parcial: 0, nao_verificado: 0 };
  for (const item of consolidarPorItem(evidencias.filter((e) => e.item !== "plataforma"))) {
    contagens[item.resultado]++;
  }
  return contagens;
}

function escapar(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function percentual(valor: number): string {
  return `${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(valor)}%`;
}

const ESTILO = `
  body { font-family: "Segoe UI", Arial, Helvetica, sans-serif; margin: 0; padding: 24px 16px;
         color: #1a1a1a; background: #fff; }
  main { max-width: 1100px; margin: 0 auto; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  p.nota { color: #555; margin: 0 0 16px; }
  .tabela { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: 14px; }
  th, td { border-bottom: 1px solid #ddd; padding: 8px 10px; text-align: left; }
  th { background: #f3f3f3; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; }
  a { color: #1a4f8b; }
  .aviso { color: #8a4b00; font-size: 12px; }
`;

/** `out/index.html`: um diagnóstico por linha, em ordem de cidade. */
export function montarIndiceHtml(resumos: ResumoDiagnostico[]): string {
  const ordenados = [...resumos].sort((a, b) => a.municipio.localeCompare(b.municipio, "pt-BR"));
  const linhas = ordenados.map((r) => {
    const cidade = `<a href="${escapar(r.pasta)}/relatorio.html">${escapar(r.municipio)}/${escapar(r.uf)}</a>`;
    const aviso = r.coletaConcluida ? "" : ' <span class="aviso">(coleta não concluída)</span>';
    const contagens = SITUACOES.map((s) => `<td class="num">${r.contagens[s]}</td>`).join("");
    return `<tr><td>${cidade}${aviso}</td><td class="num">${percentual(r.indice2026)}</td>${contagens}<td>${dataCurtaBrasilia(r.dataColeta)}</td></tr>`;
  });
  const total = resumos.length;

  return [
    "<!doctype html>",
    '<html lang="pt-BR">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>Diagnósticos</title>",
    `<style>${ESTILO}</style>`,
    "</head>",
    "<body><main>",
    "<h1>Diagnósticos</h1>",
    `<p class="nota">${total} diagnóstico${total === 1 ? "" : "s"}. Índice: resultado oficial do PNTP 2026. Contagens: itens conferidos automaticamente em cada situação. Nota estimada, sem promessa de nota ou selo.</p>`,
    '<div class="tabela"><table>',
    `<thead><tr><th>Cidade</th><th>Índice</th>${SITUACOES.map((s) => `<th>${situacaoPorExtenso(s)}</th>`).join("")}<th>Coleta</th></tr></thead>`,
    `<tbody>${linhas.join("\n")}</tbody>`,
    "</table></div>",
    "</main></body>",
    "</html>",
  ].join("\n");
}

/**
 * Lê `<pasta>/resumo.json` de cada pasta de `outRoot` e grava
 * `outRoot/index.html`. Pastas sem resumo (antigas) ficam de fora.
 */
export function gerarIndice(outRoot: string): string {
  const resumos: ResumoDiagnostico[] = [];
  for (const pasta of readdirSync(outRoot, { withFileTypes: true })) {
    if (!pasta.isDirectory()) continue;
    const arquivo = join(outRoot, pasta.name, "resumo.json");
    if (!existsSync(arquivo)) continue;
    const lido = resumoSchema.safeParse(JSON.parse(readFileSync(arquivo, "utf8")));
    if (lido.success) resumos.push(lido.data);
  }
  const caminho = join(outRoot, "index.html");
  writeFileSync(caminho, montarIndiceHtml(resumos), "utf8");
  return caminho;
}
