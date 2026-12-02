import { z } from "zod";
import { siteLinkSchema } from "./site.ts";

/**
 * Aparência do órgão (V8, aprovada em 30/11/2026). Um só desenho para todos os
 * órgãos. A identidade (cores oficiais, marca e brasão) é cadastrada pela
 * Mencer na implantação e fica travada para a prefeitura; a prefeitura troca a
 * capa, os serviços em destaque, os temas, as campanhas e os contatos.
 */
export const capaSchema = z.enum(["tons", "foto", "ilustracao"]);
export const publicoSchema = z.enum(["cidadao", "empresa"]);

/** Ícones da lista fixa (Phosphor duotone, MIT), escolhidos no painel. */
export const iconesServico = [
  "heartbeat",
  "graduation-cap",
  "receipt",
  "house-line",
  "hand-heart",
  "briefcase",
  "leaf",
  "bus",
  "files",
  "calendar-check",
  "file-text",
  "certificate",
  "chat-circle-text",
  "megaphone",
  "storefront",
  "gavel",
] as const;
export const iconeSchema = z.enum(iconesServico);
export type Icone = z.infer<typeof iconeSchema>;

/** Módulos do PNTP que aparecem na barra superior, na ordem da barra. */
export const modulosBarra = [
  { modulo: "transparencia", rotulo: "Transparência" },
  { modulo: "acesso-informacao", rotulo: "Acesso à Informação" },
  { modulo: "diario-oficial", rotulo: "Diário Oficial" },
  { modulo: "licitacoes-e-contratos", rotulo: "Licitações e contratos" },
  { modulo: "legislacao", rotulo: "Legislação" },
  { modulo: "ouvidoria", rotulo: "Ouvidoria" },
  { modulo: "protocolo", rotulo: "Protocolo" },
  { modulo: "esic", rotulo: "e-SIC" },
] as const;
export type ModuloBarra = (typeof modulosBarra)[number]["modulo"];

/** Link da aparência: interno começa com "/", externo só com https (pedido do fundador, 30/11/2026). */
export const linkAparenciaSchema = siteLinkSchema.refine(
  (valor) => (valor.startsWith("/") && !valor.startsWith("//")) || valor.startsWith("https://"),
  "Use um endereço do próprio site, começando com /, ou um endereço https://.",
);

const corSchema = z.string().regex(/^#[0-9a-f]{6}$/i, "Use uma cor no formato #RRGGBB.");
const curto = z.string().trim().min(1).max(60);
const texto = z.string().trim().min(1).max(200);

export const atalhoSchema = z.strictObject({
  rotulo: z.string().trim().min(1).max(40),
  href: linkAparenciaSchema,
  icone: iconeSchema,
});
export const temaDaVidaSchema = z.strictObject({
  nome: z.string().trim().min(1).max(40),
  icone: iconeSchema,
  publico: publicoSchema,
  palavras: z.array(z.string().trim().min(1).max(40)).min(4).max(6),
  href: linkAparenciaSchema,
});
export const campanhaSchema = z.strictObject({
  titulo: z.string().trim().min(1).max(60),
  href: linkAparenciaSchema,
  foto: z.strictObject({ assetId: z.uuid() }).optional(),
});
const imagem = z.strictObject({ assetId: z.uuid() });

export const appearanceSchema = z.strictObject({
  corPrincipal: corSchema,
  corDestaque: corSchema,
  /** Marca oficial num só arquivo (brasão e nome), para fundo claro e escuro. */
  marca: imagem.optional(),
  marcaEscura: imagem.optional(),
  /** Só o brasão, para o órgão sem marca: aparece com o nome em texto. */
  brasao: imagem.optional(),
  capa: capaSchema,
  fotoCapa: imagem.optional(),
  atalhos: z.array(atalhoSchema).min(3).max(6),
  temas: z
    .array(temaDaVidaSchema)
    .min(6)
    .max(15)
    .refine((temas) => {
      const cidadao = temas.filter((t) => t.publico === "cidadao").length;
      return cidadao >= 6 && cidadao <= 9 && temas.length - cidadao <= 6;
    }, "Use de 6 a 9 temas para o cidadão e até 6 para a empresa."),
  campanhas: z.array(campanhaSchema).max(4),
  perfil: z.strictObject({
    endereco: texto.optional(),
    horario: curto.optional(),
    telefone: curto.optional(),
    email: z.email().max(254).optional(),
  }),
  links: z.partialRecord(z.enum(modulosBarra.map((m) => m.modulo)), linkAparenciaSchema),
});
export type Appearance = z.infer<typeof appearanceSchema>;
export const appearanceSaveSchema = z.strictObject({
  revision: z.int().nonnegative(),
  appearance: appearanceSchema,
});
export const appearancePublishSchema = z.strictObject({ revision: z.int().positive() });
export const adminAppearanceSchema = z.object({
  draft: appearanceSchema,
  published: appearanceSchema.nullable(),
  revision: z.int().nonnegative(),
  publishedAt: z.iso.datetime().nullable(),
});
export type AdminAppearance = z.infer<typeof adminAppearanceSchema>;

/**
 * Campos da identidade: só o papel "implantacao" (Mencer) altera. Quando a
 * prefeitura salva a aparência, o servidor mantém estes campos como estavam.
 */
export const camposIdentidade = [
  "corPrincipal",
  "corDestaque",
  "marca",
  "marcaEscura",
  "brasao",
  "links",
] as const satisfies readonly (keyof Appearance)[];

/** Cor de destaque padrão: coral, sem lembrar o amarelo de portais reais. */
export const DESTAQUE_PADRAO = "#e4603f";

const busca = (termo: string) => "/busca?q=" + encodeURIComponent(termo);

/**
 * Aparência padrão de um órgão que ainda não configurou a sua: atalhos e temas
 * genéricos levam à busca do próprio site (nada inventado sobre o órgão).
 */
export function aparenciaPadrao(corPrincipal?: string): Appearance {
  return {
    corPrincipal: corPrincipal && /^#[0-9a-f]{6}$/i.test(corPrincipal) ? corPrincipal : "#2a6fb0",
    corDestaque: DESTAQUE_PADRAO,
    capa: "tons",
    campanhas: [],
    atalhos: [
      { rotulo: "2ª via do IPTU", href: busca("IPTU"), icone: "receipt" },
      { rotulo: "Agendar consulta", href: busca("consulta"), icone: "calendar-check" },
      { rotulo: "Matrícula escolar", href: busca("matrícula"), icone: "graduation-cap" },
      { rotulo: "Nota fiscal eletrônica", href: busca("nota fiscal"), icone: "file-text" },
      { rotulo: "Certidão negativa", href: busca("certidão"), icone: "certificate" },
      { rotulo: "Ouvidoria", href: busca("ouvidoria"), icone: "chat-circle-text" },
    ],
    temas: [
      {
        nome: "Saúde",
        icone: "heartbeat",
        publico: "cidadao",
        palavras: ["Consultas", "Vacinas", "Remédios", "Postos de saúde"],
        href: busca("saúde"),
      },
      {
        nome: "Educação",
        icone: "graduation-cap",
        publico: "cidadao",
        palavras: ["Matrícula", "Transporte escolar", "Merenda", "Calendário"],
        href: busca("educação"),
      },
      {
        nome: "Impostos e taxas",
        icone: "receipt",
        publico: "cidadao",
        palavras: ["IPTU", "ISS", "Nota fiscal", "Certidão negativa"],
        href: busca("imposto"),
      },
      {
        nome: "Obras e imóveis",
        icone: "house-line",
        publico: "cidadao",
        palavras: ["Alvará de construção", "Habite-se", "Numeração", "Iluminação"],
        href: busca("obras"),
      },
      {
        nome: "Assistência social",
        icone: "hand-heart",
        publico: "cidadao",
        palavras: ["CRAS", "Cadastro Único", "Benefícios", "Idosos"],
        href: busca("assistência social"),
      },
      {
        nome: "Empresas e trabalho",
        icone: "briefcase",
        publico: "cidadao",
        palavras: ["Alvará de funcionamento", "MEI", "Vagas", "Feiras"],
        href: busca("empresa"),
      },
      {
        nome: "Meio ambiente e limpeza",
        icone: "leaf",
        publico: "cidadao",
        palavras: ["Coleta de lixo", "Entulho", "Poda", "Licença ambiental"],
        href: busca("meio ambiente"),
      },
      {
        nome: "Transporte e trânsito",
        icone: "bus",
        publico: "cidadao",
        palavras: ["Horários de ônibus", "Estacionamento", "Táxi", "Sinalização"],
        href: busca("transporte"),
      },
      {
        nome: "Documentos e certidões",
        icone: "files",
        publico: "cidadao",
        palavras: ["Protocolo", "Certidões", "Segunda via", "Requerimentos"],
        href: busca("certidão"),
      },
    ],
    perfil: {},
    links: {},
  };
}

/** Marca e brasão: SVG preferido; PNG com fundo transparente e no mínimo 512 px. */
export const brasaoMediaTypeSchema = z.enum(["image/svg+xml", "image/png"]);
export const identidadeArquivoSchema = z.enum(["marca", "marcaEscura", "brasao"]);
export const brasaoUploadSchema = z.strictObject({
  type: brasaoMediaTypeSchema,
  base64: z.base64().min(4).max(699052),
  campo: identidadeArquivoSchema.default("brasao"),
});

/** Resposta pública da aparência: a publicada (ou a padrão) e os módulos ativos. */
export const publicAppearanceSchema = z.object({
  appearance: appearanceSchema,
  configured: z.boolean(),
  modulos: z.array(z.string()),
});
export type PublicAppearance = z.infer<typeof publicAppearanceSchema>;
