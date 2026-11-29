import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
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
import { montarRelatorio } from "./relatorio/relatorio.ts";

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
  const { values, positionals } = parseArgs({
    args: argv,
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
  const outDir = join(REPO_ROOT, "out", `${args.ibge}-${dataColeta}`);

  return { resultado, comparaveis, urlPortal, relatorioMarkdown, outDir };
}

function main(): void {
  try {
    const args = parseCliArgs(process.argv.slice(2));

    if (args.lote) {
      console.error("Modo --lote ainda nao implementado (chega no passo 6).");
      process.exitCode = 1;
      return;
    }

    const diagnostico = gerarDiagnostico(args);

    mkdirSync(diagnostico.outDir, { recursive: true });
    writeFileSync(join(diagnostico.outDir, "relatorio.md"), diagnostico.relatorioMarkdown, "utf8");

    console.log(`Portal: ${diagnostico.urlPortal}`);
    console.log(`Relatorio: ${join(diagnostico.outDir, "relatorio.md")}`);
    console.log("");
    console.log(diagnostico.relatorioMarkdown);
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
  main();
}
