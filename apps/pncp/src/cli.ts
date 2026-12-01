import { execFile } from "node:child_process";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { parseArgs, promisify } from "node:util";
import { z } from "zod";
import { BRASIL, EXCLUIR_PADRAO, OBJETOS_PADRAO, POPULACAO_MAXIMA_PADRAO } from "./monitor.ts";

import { escrever, filtroSchema, rodarConsulta } from "./rodada.ts";

const executar = promisify(execFile);
const emailSchema = z.object({ de: z.email(), para: z.email() });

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
      objeto: { type: "string", default: OBJETOS_PADRAO.join(",") },
      excluir: { type: "string", default: EXCLUIR_PADRAO.join(",") },
      "populacao-max": { type: "string", default: String(POPULACAO_MAXIMA_PADRAO) },
      "todos-os-orgaos": { type: "boolean" },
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
    excluir: values.excluir
      .split(",")
      .map((valor) => valor.trim())
      .filter(Boolean),
    valorMin: values["valor-min"],
    valorMax: values["valor-max"],
    populacaoMaxima:
      values["todos-os-orgaos"] || values.uf.toUpperCase() === BRASIL
        ? undefined
        : values["populacao-max"],
  });
  const email = values.enviar
    ? emailSchema.parse({
        de: process.env.PNCP_EMAIL_DE,
        para: process.env.PNCP_EMAIL_PARA,
      })
    : undefined;
  const { itens, pasta, assunto, resumo } = await rodarConsulta(filtros);
  console.log(`${itens.length} oportunidade(s). Resumo salvo em ${pasta}.`);
  console.log(`Abra no navegador: ${join(pasta, "resumo.html")}`);
  if (email) await enviar(pasta, assunto, resumo, email);
}

main().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : String(erro));
  process.exitCode = 1;
});
