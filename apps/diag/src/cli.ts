import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { REPO_ROOT } from "./util/repo-root.ts";
import { normalizarUrlPortal } from "./util/url.ts";
import {
  construirResultadoOficial,
  encontrarPrefeitura,
  parseResultadosPntp,
  type ResultadoOficial,
} from "./pntp/resultado-oficial.ts";
import {
  carregarTerritorios,
  obterComparaveis,
  type ResultadoComparaveis,
} from "./pntp/comparaveis.ts";
import { coletarAchados } from "./portal/coletar-achados.ts";
import type { Evidencia } from "./portal/evidencia.ts";
import { montarRelatorio } from "./relatorio/relatorio.ts";
import { gerarPdfRelatorio, montarHtmlRelatorio } from "./relatorio/pdf.ts";
import { contarSituacoes, gerarIndice, type ResumoDiagnostico } from "./relatorio/indice.ts";
import {
  executarLote,
  montarCsvLote,
  montarResumoLote,
  parseArquivoLote,
  type ContagensCidade,
} from "./lote.ts";
import { manterAcordado } from "./util/manter-acordado.ts";
import { capturarAchados } from "./relatorio/capturas.ts";
import { criarColetor } from "./rede/coletar.ts";

const cliArgsSchema = z
  .object({
    url: z.string().url().optional(),
    ibge: z
      .string()
      .regex(/^\d{7}$/, "codigo IBGE deve ter 7 digitos")
      .optional(),
    lote: z.string().optional(),
    semCache: z.boolean(),
  })
  .superRefine((valores, ctx) => {
    if (!valores.lote && !valores.ibge) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "e necessario --ibge (para uma prefeitura) ou --lote (para varias)",
        path: ["ibge"],
      });
    }
  });

export type CliArgs = z.infer<typeof cliArgsSchema>;

export function parseCliArgs(argv: string[]): CliArgs {
  // `pnpm --filter diag dev -- --ibge X` repassa o `--` ao script; sem
  // descartá-lo, o parseArgs trataria tudo depois dele como posicional.
  const args = argv[0] === "--" ? argv.slice(1) : argv;
  const { values, positionals } = parseArgs({
    args,
    options: {
      ibge: { type: "string" },
      lote: { type: "string" },
      "sem-cache": { type: "boolean", default: false },
    },
    allowPositionals: true,
  });

  return cliArgsSchema.parse({
    url: positionals[0],
    ibge: values.ibge,
    lote: values.lote,
    semCache: values["sem-cache"],
  });
}

export interface Diagnostico {
  resultado: ResultadoOficial;
  comparaveis: ResultadoComparaveis;
  urlPortal: string;
  relatorioMarkdown: string;
  outDir: string;
}

function dataColetaAtual(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

function slugMunicipio(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Le os `rules/territorios/<uf>.json`; se ainda nao existir para a UF, comparaveis ficam indisponiveis. */
function carregarTerritoriosDaUf(uf: string) {
  try {
    const caminho = join(REPO_ROOT, "rules/territorios", `${uf.toLowerCase()}.json`);
    return carregarTerritorios(readFileSync(caminho, "utf8"));
  } catch (erro) {
    if (erro instanceof Error && "code" in erro && erro.code === "ENOENT") {
      return [];
    }
    throw erro;
  }
}

/**
 * Monta o diagnostico a partir dos dados oficiais do PNTP (sem rede: nenhuma
 * verificacao no portal ainda, isso vem nos proximos passos). Nao grava nada
 * em disco -- quem chama decide o que fazer com o resultado.
 */
export function gerarDiagnostico(args: Pick<CliArgs, "ibge" | "url">): Diagnostico {
  if (!args.ibge) {
    throw new Error("gerarDiagnostico precisa de --ibge");
  }

  const linhas = parseResultadosPntp(
    readFileSync(join(REPO_ROOT, "rules/pntp/resultados/2026.csv"), "utf8"),
  );
  const linha = encontrarPrefeitura(linhas, args.ibge);
  const resultado = construirResultadoOficial(linha);

  const urlPortal = args.url ? normalizarUrlPortal(args.url) : resultado.siteOficial;

  const territorios = carregarTerritoriosDaUf(resultado.uf);
  const comparaveis = obterComparaveis(linhas, territorios, args.ibge, resultado.indice2026);

  const dataColeta = dataColetaAtual();
  const relatorioMarkdown = montarRelatorio(resultado, comparaveis, dataColeta);
  const outDir = join(
    REPO_ROOT,
    "out",
    `${slugMunicipio(resultado.municipio)}-${args.ibge}-${dataColeta}`,
  );

  return { resultado, comparaveis, urlPortal, relatorioMarkdown, outDir };
}

/**
 * Tempo máximo de coleta por cidade (pedido do fundador, 29/11/2026; spec M1
 * §5: menos de 10 minutos por prefeitura). Estourou: a coleta é interrompida e
 * o relatório sai com "coleta do portal não concluída", sem acusação nenhuma.
 */
const TEMPO_MAXIMO_POR_CIDADE_MS = 10 * 60 * 1000;

/**
 * Capturas de tela dos achados "não atende" e "parcial" em `<outDir>/capturas/`
 * (passo 6.4). Só apresentação: uma falha aqui (ex.: o navegador não abriu)
 * não muda nenhum resultado nem derruba o diagnóstico.
 */
async function capturarTelasDosAchados(
  evidencias: Evidencia[],
  outDir: string,
  log: (mensagem: string) => void,
): Promise<Evidencia[]> {
  const temAchado = evidencias.some(
    (e) => e.resultado === "nao_atende" || e.resultado === "parcial",
  );
  if (!temAchado) return evidencias;

  rmSync(join(outDir, "capturas"), { recursive: true, force: true });
  try {
    const coletor = await criarColetor(join(REPO_ROOT, ".cache"));
    try {
      const comCapturas = await capturarAchados(evidencias, outDir, (url, destino) =>
        coletor.capturarTela(url, destino),
      );
      const total = new Set(comCapturas.map((e) => e.captura).filter(Boolean)).size;
      log(`Capturas: ${total} em ${join(outDir, "capturas")}`);
      return comCapturas;
    } finally {
      await coletor.encerrar();
    }
  } catch (erro) {
    console.error(
      `Capturas de tela não geradas: ${erro instanceof Error ? erro.message : String(erro)}`,
    );
    return evidencias;
  }
}

export interface ResultadoExecucao {
  municipio: string;
  outDir: string;
  relatorioMarkdown: string;
  /** `null` quando a coleta no portal terminou; senão, o motivo da falha. */
  motivoFalhaColeta: string | null;
  contagens: ContagensCidade;
  segundos: number;
  essenciaisPendentes: number | null;
}

/**
 * Diagnóstico completo de uma prefeitura: resultado oficial, coleta no
 * portal e gravação de `relatorio.md`, `evidencias.json` e `relatorio.pdf`
 * em `out/`. O Markdown e as evidências são gravados antes do PDF, para
 * que uma falha na impressão não apague o que já foi coletado.
 */
export async function executarDiagnostico(
  args: { ibge: string; url?: string; semCache: boolean },
  log: (mensagem: string) => void = console.log,
): Promise<ResultadoExecucao> {
  const diagnostico = gerarDiagnostico(args);

  log(`Portal: ${diagnostico.urlPortal}`);
  log("Coletando evidências no portal (Playwright)...");

  let evidencias: Evidencia[] = [];
  let motivoFalhaColeta: string | null;
  const inicio = Date.now();
  try {
    const coleta = await coletarAchados(diagnostico.urlPortal, {
      semCache: args.semCache,
      sinal: AbortSignal.timeout(TEMPO_MAXIMO_POR_CIDADE_MS),
      limiteDescricao: "10 minutos",
    });
    evidencias = coleta.evidencias;
    motivoFalhaColeta = coleta.motivoColetaIncompleta ?? null;
  } catch (erro) {
    motivoFalhaColeta = erro instanceof Error ? erro.message : String(erro);
    console.error(`Não foi possível coletar evidências no portal: ${motivoFalhaColeta}`);
  }
  const segundos = Math.round((Date.now() - inicio) / 1000);
  log(`Coleta: ${segundos} s.`);

  evidencias = await capturarTelasDosAchados(evidencias, diagnostico.outDir, log);

  const relatorioFinal = montarRelatorio(
    diagnostico.resultado,
    diagnostico.comparaveis,
    dataColetaAtual(),
    evidencias,
    motivoFalhaColeta,
  );

  mkdirSync(diagnostico.outDir, { recursive: true });
  writeFileSync(join(diagnostico.outDir, "relatorio.md"), relatorioFinal, "utf8");
  writeFileSync(
    join(diagnostico.outDir, "evidencias.json"),
    JSON.stringify(evidencias, null, 2),
    "utf8",
  );
  writeFileSync(
    join(diagnostico.outDir, "relatorio.html"),
    montarHtmlRelatorio(relatorioFinal),
    "utf8",
  );
  const resumo: ResumoDiagnostico = {
    municipio: diagnostico.resultado.municipio,
    uf: diagnostico.resultado.uf,
    ibge: diagnostico.resultado.ibge,
    indice2026: diagnostico.resultado.indice2026,
    dataColeta: dataColetaAtual(),
    pasta: basename(diagnostico.outDir),
    coletaConcluida: motivoFalhaColeta === null,
    contagens: contarSituacoes(evidencias),
  };
  writeFileSync(join(diagnostico.outDir, "resumo.json"), JSON.stringify(resumo, null, 2), "utf8");
  log(`Relatório: ${join(diagnostico.outDir, "relatorio.html")}`);
  log(`Evidências: ${join(diagnostico.outDir, "evidencias.json")}`);

  writeFileSync(join(diagnostico.outDir, "relatorio.pdf"), await gerarPdfRelatorio(relatorioFinal));
  log(`PDF: ${join(diagnostico.outDir, "relatorio.pdf")}`);
  log(`Índice: ${gerarIndice(dirname(diagnostico.outDir))}`);

  return {
    municipio: `${diagnostico.resultado.municipio}/${diagnostico.resultado.uf}`,
    outDir: diagnostico.outDir,
    relatorioMarkdown: relatorioFinal,
    motivoFalhaColeta,
    contagens: resumo.contagens,
    segundos,
    essenciaisPendentes: diagnostico.resultado.essenciaisPendentes,
  };
}

async function main(): Promise<void> {
  try {
    const args = parseCliArgs(process.argv.slice(2));

    if (args.lote) {
      // `pnpm --filter diag` roda com cwd em apps/diag; INIT_CWD é a pasta
      // onde o comando foi digitado, de onde o caminho relativo faz sentido.
      const caminho = resolve(process.env.INIT_CWD ?? process.cwd(), args.lote);
      const alvos = parseArquivoLote(readFileSync(caminho, "utf8"));
      console.log(`Lote: ${alvos.length} prefeitura(s) de ${caminho}`);
      const liberar = manterAcordado();
      let situacoes;
      try {
        situacoes = await executarLote(alvos, (alvo) =>
          executarDiagnostico({ ...alvo, semCache: args.semCache }),
        );
      } finally {
        liberar();
      }
      const carimbo = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
      const arquivoResumo = join(REPO_ROOT, "out", `resumo-lote-${carimbo}.csv`);
      mkdirSync(dirname(arquivoResumo), { recursive: true });
      writeFileSync(arquivoResumo, "﻿" + montarCsvLote(situacoes), "utf8");
      console.log("");
      console.log(montarResumoLote(situacoes));
      console.log(`Resumo do lote: ${arquivoResumo}`);
      if (situacoes.some((s) => s.situacao !== "concluido")) {
        process.exitCode = 1;
      }
      return;
    }

    const execucao = await executarDiagnostico({ ...args, ibge: args.ibge! });
    console.log("");
    console.log(execucao.relatorioMarkdown);
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error("Argumentos invalidos:", error.issues.map((issue) => issue.message).join("; "));
      process.exitCode = 1;
      return;
    }
    if (error instanceof Error) {
      console.error(error.message);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((erro: unknown) => {
    console.error(erro instanceof Error ? erro.message : String(erro));
    process.exitCode = 1;
  });
}
