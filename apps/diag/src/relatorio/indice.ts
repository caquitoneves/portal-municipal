import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { Evidencia, ResultadoVerificacao } from "../portal/evidencia.ts";
import { ESTILO_MENCER } from "./estilo.ts";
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

const ESTILO = `${ESTILO_MENCER}
  body { margin: 0; background: var(--fundo); }
  main { width: min(1160px, calc(100% - 48px)); margin: 48px auto; }
  .cabecalho { padding: clamp(26px, 5vw, 56px); color: #fff; border-radius: 20px;
               background: linear-gradient(120deg, var(--marinho), #135c58); }
  .marca { color: #abdfd5; margin: 0 0 14px; }
  h1 { font-size: clamp(2rem, 5vw, 3.2rem); letter-spacing: -.04em; line-height: 1.1; margin: 0; }
  .cabecalho .nota { margin: 12px 0 0; color: #e0f3ef; }
  .painel { margin-top: 24px; background: var(--papel); border: 1px solid var(--linha);
            border-radius: 16px; box-shadow: 0 8px 24px #112e390b; }
  .busca { padding: 16px; border-bottom: 1px solid var(--linha); }
  .busca label { display: block; font-weight: 700; margin-bottom: 6px; }
  .busca input { width: min(100%, 24rem); padding: 10px 12px; border-radius: 8px;
                 border: 1px solid #73878b; color: var(--tinta); font: inherit; }
  .busca input:focus-visible { outline: 2px solid var(--verde); outline-offset: 2px; }
  .tabela { overflow-x: auto; border-radius: 16px 16px 0 0; }
  table { border-collapse: collapse; width: 100%; min-width: 720px; font-size: .9rem; }
  th, td { padding: 15px 16px; text-align: left; border-bottom: 1px solid var(--linha); }
  th { background: #f4f8f7; color: var(--suave); font-weight: 650; }
  th:nth-child(n+2):nth-child(-n+6), td.num { text-align: center; }
  td.num { font-variant-numeric: tabular-nums; }
  td.indice { font-weight: 750; color: var(--marinho); }
  tbody tr:hover, tbody tr:focus-within { background: #f4f9f8; }
  td:first-child a { font-weight: 700; }
  .situacao { display: inline-block; min-width: 2rem; padding: 4px 8px; border-radius: 999px;
              background: #edf1f2; color: #3d515a; font-weight: 700; }
  .atende { background: #e1f2ea; color: #1b6048; }
  .nao_atende { background: #fbeae6; color: #8b3529; }
  .parcial { background: #fff0d8; color: #714a09; }
  .aviso { display: block; color: #714a09; font-size: .8rem; margin-top: 4px; }
  .legenda { color: var(--suave); font-size: .85rem; line-height: 1.55; padding: 14px 16px; margin: 0; }
  .vazio:empty { padding: 0; }
  .vazio { color: var(--suave); padding: 20px; margin: 0; }
  @media (max-width: 600px) {
    main { width: calc(100% - 24px); margin: 16px auto; }
    .painel { margin-top: 16px; }
  }
`;

const BUSCA = `
  const busca = document.querySelector("#busca");
  const campo = busca.querySelector("input");
  const linhas = Array.from(document.querySelectorAll("tbody tr"));
  const vazio = document.querySelector("#busca-vazia");
  const normalizar = (texto) =>
    texto.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().replaceAll("/", " ").trim();

  campo.addEventListener("input", () => {
    const termos = normalizar(campo.value).split(/\\s+/);
    let encontrados = 0;
    for (const linha of linhas) {
      const cidade = normalizar(linha.querySelector("a").textContent);
      linha.hidden = !termos.every((termo) => cidade.includes(termo));
      if (!linha.hidden) encontrados++;
    }
    vazio.textContent = encontrados === 0 ? "Nenhum município encontrado." : "";
  });

  busca.hidden = false;
`;

/** `out/index.html`: um diagnóstico por linha, em ordem de cidade. */
export function montarIndiceHtml(resumos: ResumoDiagnostico[]): string {
  const ordenados = [...resumos].sort((a, b) => a.municipio.localeCompare(b.municipio, "pt-BR"));
  const linhas = ordenados.map((r) => {
    const cidade = `<a href="${escapar(r.pasta)}/relatorio.html">${escapar(r.municipio)}/${escapar(r.uf)}</a>`;
    const aviso = r.coletaConcluida ? "" : ' <span class="aviso">(coleta não concluída)</span>';
    const contagens = SITUACOES.map(
      (s) => `<td class="num"><span class="situacao ${s}">${r.contagens[s]}</span></td>`,
    ).join("");
    return `<tr><td>${cidade}${aviso}</td><td class="num indice">${percentual(r.indice2026)}</td>${contagens}<td>${dataCurtaBrasilia(r.dataColeta)}</td></tr>`;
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
    '<header class="cabecalho">',
    '<p class="marca">Mencer · Portal Municipal</p>',
    '<h1 id="titulo">Diagnósticos municipais</h1>',
    `<p class="nota">${total} diagnóstico${total === 1 ? "" : "s"}</p>`,
    "</header>",
    '<section class="painel" aria-labelledby="titulo">',
    total
      ? '<div id="busca" class="busca" hidden><label for="municipio">Buscar município</label><input id="municipio" type="search" placeholder="Ex.: Piatã" autocomplete="off"></div>'
      : "",
    '<div class="tabela" role="region" aria-label="Resultados dos diagnósticos" tabindex="0"><table>',
    `<thead><tr><th>Cidade</th><th>Índice</th>${SITUACOES.map((s) => `<th>${situacaoPorExtenso(s)}</th>`).join("")}<th>Coleta</th></tr></thead>`,
    `<tbody>${linhas.join("\n")}</tbody>`,
    "</table></div>",
    total ? '<p id="busca-vazia" class="vazio" role="status"></p>' : "",
    total ? "" : '<p class="vazio">Nenhum diagnóstico disponível.</p>',
    '<p class="legenda">O índice é o resultado oficial do PNTP 2026. As contagens mostram as situações dos itens conferidos automaticamente. Nota estimada, sem promessa de nota ou selo.</p>',
    "</section>",
    "</main>",
    total ? `<script>${BUSCA}</script>` : "",
    "</body>",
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
