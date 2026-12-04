import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { hash } from "@node-rs/argon2";
import { DESTAQUE_PADRAO, appearanceSchema, type Appearance } from "@portal/contracts";
import { eq } from "drizzle-orm";
import type pg from "pg";
import { appendAudit } from "../src/modules/audit/index.ts";
import type { AdminContext } from "../src/platform/auth/admin-access.ts";
import { orgAppearance } from "../src/platform/db/schema/appearance.ts";
import { siteAssets } from "../src/platform/db/schema/site.ts";
import type { createDatabaseAccess } from "../src/platform/db/with-org.ts";

/**
 * Identidade da Prefeitura Municipal de Demonstração (fictícia), como a Mencer
 * cadastraria na implantação: marca num só arquivo (PNG transparente, desenhada
 * para o projeto), azul como cor principal e coral como destaque. Os links da
 * barra usam o domínio reservado .example: são claramente fictícios.
 */
const busca = (termo: string) => "/busca?q=" + encodeURIComponent(termo);
const exemplo = (sub: string) => "https://" + sub + ".demonstracao.example/";

export function aparenciaDemonstracao(marca: string, marcaEscura: string): Appearance {
  return appearanceSchema.parse({
    corPrincipal: "#2a6fb0",
    corDestaque: DESTAQUE_PADRAO,
    marca: { assetId: marca },
    marcaEscura: { assetId: marcaEscura },
    capa: "tons",
    atalhos: [
      { rotulo: "2ª via do IPTU", href: busca("IPTU"), icone: "receipt" },
      { rotulo: "Agendar consulta", href: busca("consulta"), icone: "calendar-check" },
      { rotulo: "Nota fiscal eletrônica", href: busca("nota fiscal"), icone: "file-text" },
      { rotulo: "Matrícula escolar", href: busca("matrícula"), icone: "graduation-cap" },
      { rotulo: "Certidão negativa", href: busca("certidão"), icone: "certificate" },
      { rotulo: "Ouvidoria", href: busca("ouvidoria"), icone: "chat-circle-text" },
    ],
    temas: [
      ["Saúde", "heartbeat", ["Consultas", "Vacinas", "Remédios", "Postos de saúde"]],
      ["Educação", "graduation-cap", ["Matrícula", "Transporte escolar", "Merenda", "Calendário"]],
      [
        "Impostos e taxas",
        "receipt",
        ["IPTU", "Taxa de lixo", "Certidão negativa", "Parcelamento"],
      ],
      [
        "Obras e imóveis",
        "house-line",
        ["Alvará de construção", "Habite-se", "Numeração", "Iluminação"],
      ],
      ["Assistência social", "hand-heart", ["CRAS", "Cadastro Único", "Benefícios", "Idosos"]],
      ["Meio ambiente", "leaf", ["Coleta de lixo", "Entulho", "Poda", "Licença ambiental"]],
      ["Transporte", "bus", ["Horários de ônibus", "Estacionamento", "Táxi", "Sinalização"]],
      [
        "Certidões e documentos",
        "files",
        ["Protocolo", "Certidões", "Segunda via", "Requerimentos"],
      ],
      ["Ouvidoria", "chat-circle-text", ["Reclamação", "Sugestão", "Elogio", "Denúncia"]],
    ]
      .map(([nome, icone, palavras]) => ({
        nome,
        icone,
        palavras,
        publico: "cidadao",
        href: busca(nome as string),
      }))
      .concat(
        [
          ["Abrir empresa", "storefront", ["Inscrição municipal", "Viabilidade", "MEI", "Baixa"]],
          [
            "Alvarás e licenças",
            "certificate",
            ["Funcionamento", "Sanitário", "Ambiental", "Eventos"],
          ],
          ["Nota fiscal", "file-text", ["Emissão", "Cancelamento", "Credenciamento", "Dúvidas"]],
          ["Impostos da empresa", "receipt", ["ISS", "Taxas", "Parcelamento", "Certidão"]],
          ["Licitações", "gavel", ["Editais", "Pregões", "Fornecedores", "Contratos"]],
          ["Trabalho e emprego", "briefcase", ["Vagas", "Qualificação", "Feiras", "Artesanato"]],
        ].map(([nome, icone, palavras]) => ({
          nome,
          icone,
          palavras,
          publico: "empresa",
          href: busca(nome as string),
        })),
      ),
    campanhas: [],
    perfil: {
      endereco: "Praça Central, 100, Centro (endereço fictício)",
      horario: "Segunda a sexta, das 8h às 14h",
      telefone: "(00) 0000-0000",
      email: "atendimento@demonstracao.example",
    },
    links: {
      // D1: a transparência da demonstração é do próprio portal.
      transparencia: "/transparencia",
      "acesso-informacao": exemplo("acesso"),
      "diario-oficial": exemplo("diario"),
      legislacao: exemplo("leis"),
      ouvidoria: exemplo("ouvidoria"),
      esic: exemplo("esic"),
    },
  });
}

/** Grava a aparência publicada da demonstração uma vez (não sobrescreve a que já existe). */
export async function seedAparencia(
  access: Awaited<ReturnType<typeof createDatabaseAccess>>,
  context: AdminContext,
  storageDir: string,
) {
  const pasta = new URL("./demo/", import.meta.url);
  const arquivos = await Promise.all(
    ["marca-demonstracao.png", "marca-demonstracao-negativa.png"].map((f) =>
      readFile(new URL(f, pasta)),
    ),
  );
  return access.withOrg(context.orgId, async (tx) => {
    const [existente] = await tx.select().from(orgAppearance).limit(1);
    // Aparência anterior à V8 (sem marca) é trocada pela identidade da demonstração.
    if (existente?.published?.marca) return false;
    const ids: string[] = [];
    for (const bytes of arquivos) {
      const [asset] = await tx
        .insert(siteAssets)
        .values({ orgId: context.orgId, mediaType: "image/png", size: bytes.length })
        .returning({ id: siteAssets.id });
      const folder = join(storageDir, context.orgId);
      await mkdir(folder, { recursive: true });
      await writeFile(join(folder, asset!.id), bytes, { flag: "wx" });
      ids.push(asset!.id);
    }
    const aparencia = aparenciaDemonstracao(ids[0]!, ids[1]!);
    const revisao = (existente?.revision ?? 0) + 1;
    await tx
      .insert(orgAppearance)
      .values({
        orgId: context.orgId,
        draft: aparencia,
        published: aparencia,
        revision: revisao,
        publishedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: orgAppearance.orgId,
        set: { draft: aparencia, published: aparencia, revision: revisao, publishedAt: new Date() },
      });
    await appendAudit(tx, context, {
      objectId: context.orgId,
      action: "appearance.publish",
      before: null,
      after: null,
    });
    const [ok] = await tx
      .select()
      .from(orgAppearance)
      .where(eq(orgAppearance.orgId, context.orgId));
    return !!ok;
  });
}

export const pastaMidia = (dir?: string) =>
  dir ?? fileURLToPath(new URL("../.local/media/", import.meta.url));

/**
 * Contas de demonstração por papel, para mostrar o fluxo completo: a editora
 * envia, o publicador publica, a implantação (Mencer) cuida da identidade.
 * Senhas aleatórias em apps/api/.local/m2a-demo-papeis.txt (fora do Git).
 */
export const papeisDemo = [
  { papel: "editor", email: "editora-demo@portal.example", nome: "Editora" },
  { papel: "publicador", email: "publicador-demo@portal.example", nome: "Publicador" },
  { papel: "implantacao", email: "implantacao-demo@portal.example", nome: "Implantação Mencer" },
  { papel: "sic", email: "sic-demo@portal.example", nome: "SIC" },
  { papel: "ouvidor", email: "ouvidor-demo@portal.example", nome: "Ouvidoria" },
  {
    papel: "diario_responsavel",
    email: "diario-demo@portal.example",
    nome: "Responsável do Diário",
  },
  { papel: "sic", email: "sic-recurso-demo@portal.example", nome: "SIC – recursos" },
  { papel: "protocolo", email: "protocolo-demo@portal.example", nome: "Protocolo" },
] as const;

export async function seedPapeis(owner: pg.Client, orgIds: string[]) {
  const ids: Record<string, string> = {};
  const dir = new URL("../.local/", import.meta.url);
  const arquivo = new URL("m2a-demo-papeis.txt", dir);
  await mkdir(dir, { recursive: true });
  let linhas: string[] = [];
  try {
    linhas = (await readFile(arquivo, "utf8")).trim().split(/\r?\n/);
  } catch (erro) {
    if ((erro as NodeJS.ErrnoException).code !== "ENOENT") throw erro;
  }
  const senhas = new Map(linhas.map((l) => l.split(" ")).map(([, e, s]) => [e!, s!]));
  const nomes = [
    "Helena Costa",
    "Rafael Almeida",
    "Luiza Rocha",
    "Júlia Santos",
    "Pedro Lima",
    "Camila Melo",
    "Ana Ribeiro",
    "Bruno Souza",
  ];
  for (const [index, { papel, email }] of papeisDemo.entries()) {
    let senha = senhas.get(email);
    if (!senha) {
      senha = randomBytes(24).toString("hex");
      senhas.set(email, senha);
      linhas.push(papel + " " + email + " " + senha);
    }
    const usuario = (
      await owner.query<{ id: string }>(
        "insert into portal.users (email, password_hash, display_name) values ($1,$2,$3) on conflict (email) do update set password_hash = excluded.password_hash, display_name = coalesce(portal.users.display_name, excluded.display_name) returning id",
        [email, await hash(senha), nomes[index] ?? "Conta de demonstração"],
      )
    ).rows[0]!;
    ids[papel] = usuario.id;
    for (const orgId of orgIds)
      await owner.query(
        "insert into portal.memberships (user_id,org_id,role) values ($1,$2,$3) on conflict do nothing",
        [usuario.id, orgId, papel],
      );
  }
  await writeFile(arquivo, linhas.join("\n") + "\n", { mode: 0o600 });
  return ids;
}
