import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import {
  EXCLUIR_PADRAO,
  OBJETOS_PADRAO,
  objetoInteressa,
  POPULACAO_MAXIMA_PADRAO,
  prazoEmAte3Dias,
  PRIMEIRO_CLIENTE,
  type ProgressoConsulta,
} from "./monitor.ts";
import {
  escopoDaRodada,
  filtroSchema,
  PASTA_LOCAL,
  perfilSchema,
  rodarConsulta,
  UFS,
} from "./rodada.ts";

const diaSchema = z.iso.date();
const ufSchema = z.enum(UFS);
const padrao = {
  uf: "BA",
  dias: 2,
  modalidades: [6, 8],
  objetos: OBJETOS_PADRAO,
  excluir: EXCLUIR_PADRAO,
  populacaoMaxima: POPULACAO_MAXIMA_PADRAO,
};
const itemSchema = z.object({
  numero: z.string(),
  objeto: z.string(),
  orgao: z.string(),
  municipio: z.string(),
  uf: z.string().optional(),
  habitantes: z.number().nullable().default(null),
  valor: z.number().nullable(),
  publicadoEm: z.string(),
  prazo: z.string().nullable(),
  url: z.string().regex(/^https:\/\/pncp\.gov\.br\/app\/editais\/\d{14}\/\d{4}\/\d+$/),
});
const resultadoSchema = z.object({
  coletadoEm: z.iso.datetime(),
  filtros: z.preprocess(
    (entrada) =>
      typeof entrada === "object" && entrada !== null ? { excluir: [], ...entrada } : entrada,
    filtroSchema,
  ),
  itens: z.array(itemSchema),
});
const assets = new Map([
  ["/", ["painel.html", "text/html"]],
  ["/painel.css", ["painel.css", "text/css"]],
  ["/painel.js", ["painel.js", "text/javascript"]],
] as const);

function ausente(erro: unknown) {
  return erro instanceof Error && "code" in erro && erro.code === "ENOENT";
}
async function lerRodadas(raiz: string, escopo: string) {
  const dias = (
    await readdir(raiz).catch((erro: unknown) => {
      if (ausente(erro)) return [] as string[];
      throw erro;
    })
  )
    .filter((dia) => diaSchema.safeParse(dia).success)
    .sort()
    .reverse();
  const rodadas = [];
  for (const dia of dias) {
    try {
      const raw = await readFile(join(raiz, dia, escopo, "resultados.json"), "utf8");
      const rodada = resultadoSchema.parse(JSON.parse(raw));
      rodadas.push({
        dia,
        ...rodada,
        itens: rodada.itens.filter((item) =>
          objetoInteressa(
            item.objeto,
            rodada.filtros.objetos,
            rodada.filtros.excluir,
            rodada.filtros.perfil,
          ),
        ),
      });
    } catch (erro) {
      if (!ausente(erro)) throw erro;
    }
  }
  return rodadas;
}
function json(res: ServerResponse, data: unknown, status = 200) {
  res
    .writeHead(status, { "Content-Type": "application/json; charset=utf-8" })
    .end(JSON.stringify(data));
}
async function lerFormulario(req: IncomingMessage) {
  let raw = "";
  req.setEncoding("utf8");
  for await (const chunk of req as AsyncIterable<string>) {
    raw += chunk;
    if (raw.length > 12000) return null;
  }
  return JSON.parse(raw) as unknown;
}

export function criarPainel({ raiz = PASTA_LOCAL, consultar = rodarConsulta } = {}) {
  let consultaAtual: {
    uf: string;
    perfil?: z.infer<typeof perfilSchema>;
    situacao: "consultando" | "concluida" | "falhou";
    pagina?: ProgressoConsulta;
    total?: number;
  } | null = null;
  const ocupado = () => consultaAtual?.situacao === "consultando";
  return createServer(async (req, res) => {
    const host = "127.0.0.1:" + req.socket.localPort;
    const origem = "http://" + host;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    );
    if (req.headers.host !== host)
      return json(res, { erro: "Abra pelo endereço local do painel." }, 403);
    try {
      const url = new URL(req.url ?? "/", origem);
      if (req.method === "GET" && url.pathname === "/api/progresso") {
        return json(res, { consulta: consultaAtual });
      }
      if (req.method === "GET" && url.pathname === "/api/painel") {
        const uf = ufSchema.parse(url.searchParams.get("uf") ?? padrao.uf);
        const dia = url.searchParams.has("dia")
          ? diaSchema.parse(url.searchParams.get("dia"))
          : null;
        const perfil = perfilSchema.parse(url.searchParams.get("perfil") ?? undefined);
        const rodadas = await lerRodadas(
          raiz,
          escopoDaRodada(perfil ? PRIMEIRO_CLIENTE.uf : uf, perfil),
        );
        const atual = dia ? rodadas.find((rodada) => rodada.dia === dia) : rodadas[0];
        const anterior = atual && rodadas.find((rodada) => rodada.dia < atual.dia);
        const anteriores = new Set(anterior?.itens.map((item) => item.numero));
        return json(res, {
          ufs: UFS,
          padrao,
          primeiroCliente: PRIMEIRO_CLIENTE,
          ocupado: ocupado(),
          historico: rodadas.map((rodada) => rodada.dia),
          atual: atual
            ? {
                ...atual,
                temAnterior: !!anterior,
                itens: atual.itens.map((item) => ({
                  ...item,
                  novo: !!anterior && !anteriores.has(item.numero),
                  urgente: prazoEmAte3Dias(item.prazo, new Date()),
                })),
              }
            : null,
        });
      }
      if (req.method === "POST" && url.pathname === "/api/consultar") {
        if (req.headers.origin !== origem || req.headers["content-type"] !== "application/json")
          return json(res, { erro: "Use o formulário do painel local." }, 403);
        if (ocupado()) return json(res, { erro: "Já existe uma consulta em andamento." }, 409);
        const entrada = filtroSchema.parse(await lerFormulario(req));
        const filtros = entrada.perfil ? { ...entrada, ...PRIMEIRO_CLIENTE } : entrada;
        if (ocupado()) return json(res, { erro: "Já existe uma consulta em andamento." }, 409);
        const consulta: NonNullable<typeof consultaAtual> = {
          uf: filtros.uf,
          perfil: filtros.perfil,
          situacao: "consultando",
        };
        consultaAtual = consulta;
        try {
          const rodada = await consultar(filtros, {
            raiz,
            informarProgresso: (pagina) => (consulta.pagina = pagina),
          });
          consulta.total = rodada.itens.length;
          consulta.situacao = "concluida";
          return json(res, { ok: true });
        } catch (erro) {
          consulta.situacao = "falhou";
          console.error(erro instanceof Error ? erro.message : String(erro));
          const mensagem =
            erro instanceof Error && erro.message.startsWith("Sem tabela de população")
              ? "O filtro por população está disponível para a Bahia. Escolha todos os órgãos para consultar outra UF."
              : "A consulta não foi concluída. O último resultado salvo continua disponível.";
          return json(res, { erro: mensagem }, 502);
        }
      }
      const asset =
        req.method === "GET"
          ? assets.get(url.pathname as "/" | "/painel.css" | "/painel.js")
          : undefined;
      if (!asset) return json(res, { erro: "Endereço não encontrado." }, 404);
      const [arquivo, tipo] = asset;
      const bytes = await readFile(new URL(arquivo, import.meta.url));
      res.writeHead(200, { "Content-Type": tipo + "; charset=utf-8" }).end(bytes);
    } catch (erro) {
      const invalido = erro instanceof z.ZodError || erro instanceof SyntaxError;
      json(
        res,
        {
          erro: invalido
            ? "Confira os filtros e tente novamente."
            : "Não foi possível carregar os resultados locais.",
        },
        invalido ? 400 : 500,
      );
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = "http://127.0.0.1:4181/";
  const abrir = () => {
    if (process.platform === "win32" && process.argv.includes("--abrir"))
      execFile("rundll32.exe", ["url.dll,FileProtocolHandler", url], () => {});
  };
  const painel = criarPainel();
  painel.on("error", async (erro: NodeJS.ErrnoException) => {
    if (erro.code === "EADDRINUSE") {
      const jaAberto = await fetch(url + "api/painel", { signal: AbortSignal.timeout(2000) })
        .then(async (resposta) => resposta.ok && Array.isArray((await resposta.json()).historico))
        .catch(() => false);
      if (jaAberto) return abrir();
    }
    console.error("Não foi possível iniciar o painel: " + erro.message);
    process.exitCode = 1;
  });
  painel.listen(4181, "127.0.0.1", () => {
    console.log("Monitor PNCP: " + url);
    abrir();
  });
}
