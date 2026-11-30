import { execFile } from "node:child_process";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { parseArgs, promisify } from "node:util";
import { z } from "zod";
import { consultarPncp, diaLocal, montarResumo } from "./monitor.ts";

const executar = promisify(execFile);
const UFS =
  "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
const filtroSchema = z
  .object({
    uf: z.string().refine((uf) => UFS.includes(uf), "UF inválida"),
    dias: z.coerce.number().int().min(1).max(30),
    modalidades: z.array(z.coerce.number().int().positive()).min(1),
    objetos: z.array(z.string().min(1)).min(1),
    valorMin: z.coerce.number().finite().nonnegative().optional(),
    valorMax: z.coerce.number().finite().nonnegative().optional(),
  })
  .refine(
    ({ valorMin, valorMax }) =>
      valorMin === undefined || valorMax === undefined || valorMin <= valorMax,
    "Valor mínimo supera o máximo.",
  );

const emailSchema = z.object({ de: z.email(), para: z.email() });

async function escrever(caminho: string, dados: string): Promise<void> {
  const temporario = `${caminho}.${randomUUID()}.tmp`;
  await writeFile(temporario, dados, "utf8");
  await rename(temporario, caminho);
}

async function enviar(
  pasta: string,
  assunto: string,
  resumo: string,
  email: z.infer<typeof emailSchema>,
): Promise<void> {
  const recibo = join(pasta, "email-enviado.json");
  try {
    await readFile(recibo, "utf8");
    console.log("O resumo deste dia já foi enviado.");
    return;
  } catch (erro) {
    if (!(erro instanceof Error && "code" in erro && erro.code === "ENOENT")) throw erro;
  }

  const payload = JSON.stringify({
    FromEmailAddress: email.de,
    Destination: { ToAddresses: [email.para] },
    Content: {
      Simple: {
        Subject: { Data: assunto, Charset: "UTF-8" },
        Body: { Text: { Data: resumo, Charset: "UTF-8" } },
      },
    },
  });
  const arquivo = join(pasta, `email-${randomUUID()}.tmp`);
  await writeFile(arquivo, payload, { encoding: "utf8", flag: "wx" });
  let stdout: string;
  try {
    ({ stdout } = await executar(
      "aws",
      [
        "sesv2",
        "send-email",
        "--cli-input-json",
        `file://${arquivo}`,
        "--output",
        "json",
        "--no-cli-pager",
      ],
      { timeout: 30_000 },
    ));
  } finally {
    await rm(arquivo, { force: true });
  }
  const resultado = z.object({ MessageId: z.string().min(1) }).parse(JSON.parse(stdout));
  await escrever(recibo, JSON.stringify(resultado, null, 2) + "\n");
  console.log("Resumo enviado pelo SES.");
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: process.argv.slice(process.argv[2] === "--" ? 3 : 2),
    options: {
      uf: { type: "string", default: "BA" },
      dias: { type: "string", default: "2" },
      modalidades: { type: "string", default: "6,8" },
      objeto: {
        type: "string",
        default:
          "portal da transparência,site institucional,diário oficial,portal institucional,portal municipal,site oficial",
      },
      "valor-min": { type: "string" },
      "valor-max": { type: "string" },
      enviar: { type: "boolean" },
    },
  });
  const filtros = filtroSchema.parse({
    uf: values.uf.toUpperCase(),
    dias: values.dias,
    modalidades: [...new Set(values.modalidades.split(",").map((valor) => valor.trim()))],
    objetos: values.objeto
      .split(",")
      .map((valor) => valor.trim())
      .filter(Boolean),
    valorMin: values["valor-min"],
    valorMax: values["valor-max"],
  });
  const email = values.enviar
    ? emailSchema.parse({
        de: process.env.PNCP_EMAIL_DE,
        para: process.env.PNCP_EMAIL_PARA,
      })
    : undefined;
  const agora = new Date();
  const dia = diaLocal(agora);
  const itens = await consultarPncp(filtros, agora);
  const resumo = montarResumo(dia, filtros, itens);
  const assunto = `Monitor PNCP · ${filtros.uf} · ${dia}`;
  const pasta = join(import.meta.dirname, "..", ".local", dia, filtros.uf);
  await mkdir(pasta, { recursive: true });
  await escrever(
    join(pasta, "resultados.json"),
    JSON.stringify({ coletadoEm: agora.toISOString(), filtros, itens }, null, 2) + "\n",
  );
  await escrever(join(pasta, "resumo.txt"), resumo);
  await escrever(
    join(pasta, "resumo.eml"),
    `Subject: =?UTF-8?B?${Buffer.from(assunto).toString("base64")}?=\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n${resumo.replaceAll("\n", "\r\n")}`,
  );
  console.log(`${itens.length} oportunidade(s). Resumo salvo em ${pasta}.`);
  if (email) await enviar(pasta, assunto, resumo, email);
}

main().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : String(erro));
  process.exitCode = 1;
});
