import { z } from "zod";
import { siteLinkSchema } from "./site.ts";

/**
 * Aparência do órgão (white label, passo 2.5b). Os 3 temas prontos mudam só a
 * cor, o tipo de capa e os cantos; o resto é a base comum do site.
 */
export const temaSchema = z.enum(["sereno", "vivo", "cidade"]);
export const capaSchema = z.enum(["tons", "foto", "ilustracao"]);
export const cantosSchema = z.enum(["retos", "arredondados"]);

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
] as const;
export const iconeSchema = z.enum(iconesServico);
export type Icone = z.infer<typeof iconeSchema>;

/** Módulos do PNTP que aparecem na barra superior, na ordem da barra. */
export const modulosBarra = [
  { modulo: "transparencia", rotulo: "Transparência" },
  { modulo: "acesso-informacao", rotulo: "Acesso à Informação" },
  { modulo: "diario-oficial", rotulo: "Diário Oficial" },
  { modulo: "legislacao", rotulo: "Legislação" },
  { modulo: "ouvidoria", rotulo: "Ouvidoria" },
  { modulo: "esic", rotulo: "e-SIC" },
] as const;
export type ModuloBarra = (typeof modulosBarra)[number]["modulo"];

const corSchema = z.string().regex(/^#[0-9a-f]{6}$/i, "Use uma cor no formato #RRGGBB.");
const curto = z.string().trim().min(1).max(60);
const texto = z.string().trim().min(1).max(200);

export const atalhoSchema = z.strictObject({
  rotulo: z.string().trim().min(1).max(40),
  href: siteLinkSchema,
  icone: iconeSchema,
});
export const temaDaVidaSchema = z.strictObject({
  nome: z.string().trim().min(1).max(40),
  icone: iconeSchema,
  palavras: z.array(z.string().trim().min(1).max(40)).min(4).max(6),
  href: siteLinkSchema,
});

export const appearanceSchema = z.strictObject({
  tema: temaSchema,
  corPrincipal: corSchema,
  capa: capaSchema,
  fotoCapa: z.strictObject({ assetId: z.uuid() }).optional(),
  brasao: z.strictObject({ assetId: z.uuid() }).optional(),
  cantos: cantosSchema,
  textura: z.boolean(),
  atalhos: z.array(atalhoSchema).min(3).max(6),
  temas: z.array(temaDaVidaSchema).min(6).max(9),
  perfil: z.strictObject({
    endereco: texto.optional(),
    horario: curto.optional(),
    telefone: curto.optional(),
    email: z.email().max(254).optional(),
  }),
  links: z.partialRecord(z.enum(modulosBarra.map((m) => m.modulo)), siteLinkSchema),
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

/** Pontos de partida dos 3 temas: cor, capa e cantos. */
export const temasProntos: Record<
  z.infer<typeof temaSchema>,
  {
    nome: string;
    corPrincipal: string;
    capa: z.infer<typeof capaSchema>;
    cantos: z.infer<typeof cantosSchema>;
  }
> = {
  sereno: { nome: "Sereno", corPrincipal: "#2a6fb0", capa: "tons", cantos: "arredondados" },
  vivo: { nome: "Vivo", corPrincipal: "#e03a3e", capa: "tons", cantos: "retos" },
  cidade: { nome: "Cidade", corPrincipal: "#0d8a6a", capa: "ilustracao", cantos: "arredondados" },
};

const busca = (termo: string) => "/busca?q=" + encodeURIComponent(termo);

/**
 * Aparência padrão de um órgão que ainda não configurou a sua: atalhos e temas
 * genéricos levam à busca do próprio site (nada inventado sobre o órgão).
 */
export function aparenciaPadrao(corPrincipal?: string): Appearance {
  return {
    tema: "sereno",
    corPrincipal: corPrincipal && /^#[0-9a-f]{6}$/i.test(corPrincipal) ? corPrincipal : "#2a6fb0",
    capa: "tons",
    cantos: "arredondados",
    textura: true,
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
        palavras: ["Consultas", "Vacinas", "Remédios", "Postos de saúde"],
        href: busca("saúde"),
      },
      {
        nome: "Educação",
        icone: "graduation-cap",
        palavras: ["Matrícula", "Transporte escolar", "Merenda", "Calendário"],
        href: busca("educação"),
      },
      {
        nome: "Impostos e taxas",
        icone: "receipt",
        palavras: ["IPTU", "ISS", "Nota fiscal", "Certidão negativa"],
        href: busca("imposto"),
      },
      {
        nome: "Obras e imóveis",
        icone: "house-line",
        palavras: ["Alvará de construção", "Habite-se", "Numeração", "Iluminação"],
        href: busca("obras"),
      },
      {
        nome: "Assistência social",
        icone: "hand-heart",
        palavras: ["CRAS", "Cadastro Único", "Benefícios", "Idosos"],
        href: busca("assistência social"),
      },
      {
        nome: "Empresas e trabalho",
        icone: "briefcase",
        palavras: ["Alvará de funcionamento", "MEI", "Vagas", "Feiras"],
        href: busca("empresa"),
      },
      {
        nome: "Meio ambiente e limpeza",
        icone: "leaf",
        palavras: ["Coleta de lixo", "Entulho", "Poda", "Licença ambiental"],
        href: busca("meio ambiente"),
      },
      {
        nome: "Transporte e trânsito",
        icone: "bus",
        palavras: ["Horários de ônibus", "Estacionamento", "Táxi", "Sinalização"],
        href: busca("transporte"),
      },
      {
        nome: "Documentos e certidões",
        icone: "files",
        palavras: ["Protocolo", "Certidões", "Segunda via", "Requerimentos"],
        href: busca("certidão"),
      },
    ],
    perfil: {},
    links: {},
  };
}

/** Brasão: SVG preferido; PNG com fundo transparente e no mínimo 512 px. */
export const brasaoMediaTypeSchema = z.enum(["image/svg+xml", "image/png"]);
export const brasaoUploadSchema = z.strictObject({
  type: brasaoMediaTypeSchema,
  base64: z.base64().min(4).max(699052),
});

/** Resposta pública da aparência: a publicada (ou a padrão) e os módulos ativos. */
export const publicAppearanceSchema = z.object({
  appearance: appearanceSchema,
  configured: z.boolean(),
  modulos: z.array(z.string()),
});
export type PublicAppearance = z.infer<typeof publicAppearanceSchema>;
