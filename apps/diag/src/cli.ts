import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { z } from "zod";

const cliArgsSchema = z.object({
  url: z.string().url().optional(),
  ibge: z
    .string()
    .regex(/^\d{7}$/, "codigo IBGE deve ter 7 digitos")
    .optional(),
  lote: z.string().optional(),
  semCache: z.boolean(),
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

function main(): void {
  try {
    const args = parseCliArgs(process.argv.slice(2));
    console.log("Diagnostico Portal Municipal - argumentos recebidos:", args);
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error("Argumentos invalidos:", error.issues.map((issue) => issue.message).join("; "));
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
