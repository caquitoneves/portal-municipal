import { z } from "zod";

export const publicHostSchema = z.hostname();
export const siteApiOriginSchema = z.url({ protocol: /^https?$/ }).refine((value) => {
  const url = new URL(value);
  return url.origin === value.replace(/\/$/, "");
}, "Informe a origem HTTP(S) da API do portal.");
export const publicAssetIdSchema = z.uuid();

export const publicOrgSchema = z.object({
  orgId: z.uuid(),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(63),
  name: z.string().min(1).max(180),
  theme: z.object({ primary: z.string().max(7).optional() }),
});
export type PublicOrg = z.infer<typeof publicOrgSchema>;

export const siteKindSchema = z.enum(["page", "news", "menu", "org-unit", "service"]);
export const siteSearchQuerySchema = z.string().trim().min(1).max(100);
export const siteStateSchema = z.enum(["draft", "review", "published"]);
export const siteSlugSchema = z
  .string()
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const siteSearchResultsSchema = z.array(
  z.object({
    id: z.uuid(),
    kind: z.enum(["page", "news", "service"]),
    slug: siteSlugSchema,
    title: z.string(),
  }),
);
export type SiteSearchResult = z.infer<typeof siteSearchResultsSchema>[number];

export const revalidationSchema = z.strictObject({
  orgId: z.uuid(),
  kind: siteKindSchema,
  slug: siteSlugSchema.optional(),
});
export type Revalidation = z.infer<typeof revalidationSchema>;

export function siteCacheTags({ orgId, kind, slug }: Revalidation): string[] {
  const org = "org:" + orgId;
  if (kind === "news") return [org, org + ":news"];
  if (kind === "page" && slug) return [org, org + ":page:" + slug];
  return [org];
}

const label = z.string().trim().min(1).max(180);
const details = z.string().trim().min(1).max(2000);
export const siteLinkSchema = z
  .string()
  .max(2048)
  .refine((value) => {
    if (/[\\\s]/.test(value)) return false;
    if (value.startsWith("/") && !value.startsWith("//")) return true;
    const parsed = URL.canParse(value) && new URL(value);
    return (
      !!parsed &&
      ["http:", "https:"].includes(parsed.protocol) &&
      !parsed.username &&
      !parsed.password
    );
  }, "Use um caminho local ou endereço HTTP(S).");

const mark = z.discriminatedUnion("type", [
  z.object({ type: z.literal("bold") }),
  z.object({ type: z.literal("italic") }),
  z.object({ type: z.literal("link"), attrs: z.object({ href: siteLinkSchema }) }),
]);
const text = z.object({
  type: z.literal("text"),
  text: z.string().min(1).max(4000),
  marks: z.array(mark).max(3).optional(),
});
const paragraph = z.object({
  type: z.literal("paragraph"),
  content: z.array(text).max(100).optional(),
});
const heading = z.object({
  type: z.literal("heading"),
  attrs: z.object({ level: z.int().min(2).max(6) }),
  content: z.array(text).min(1).max(20),
});
const list = z.object({
  type: z.enum(["bulletList", "orderedList"]),
  content: z
    .array(
      z.object({
        type: z.literal("listItem"),
        content: z.array(paragraph).min(1).max(12),
      }),
    )
    .min(1)
    .max(50),
});
const tableCell = z.object({
  type: z.enum(["tableHeader", "tableCell"]),
  content: z.array(paragraph).min(1).max(6),
});
const tableRow = z.object({
  type: z.literal("tableRow"),
  content: z.array(tableCell).min(1).max(12),
});
const table = z
  .object({
    type: z.literal("table"),
    content: z.array(tableRow).min(2).max(50),
  })
  .refine(
    ({ content: [header, ...rows] }) =>
      header!.content.every((cell) => cell.type === "tableHeader") &&
      rows.every(
        (row) =>
          row.content.length === header!.content.length &&
          row.content.every((cell) => cell.type === "tableCell"),
      ),
    "Use uma linha de cabeçalho e o mesmo número de colunas nas linhas de dados.",
  );
const document = z
  .object({
    type: z.literal("doc"),
    content: z
      .array(z.union([paragraph, heading, list, table]))
      .min(1)
      .max(120),
  })
  .superRefine(({ content }, ctx) => {
    let previous = 1;
    for (const [index, block] of content.entries()) {
      if (block.type !== "heading") continue;
      if (block.attrs.level > previous + 1) {
        ctx.addIssue({
          code: "custom",
          path: ["content", index, "attrs", "level"],
          message: "Mantenha a sequência dos níveis de título.",
        });
      }
      previous = block.attrs.level;
    }
  });

export const sitePayloadSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("page"), title: label, body: document }),
  z.object({
    kind: z.literal("news"),
    title: label,
    body: document,
    category: label.optional(),
    image: z.object({ assetId: z.uuid(), alt: label }).optional(),
  }),
  z.object({
    kind: z.literal("menu"),
    title: label,
    links: z.array(z.object({ label, href: siteLinkSchema })).max(60),
  }),
  z.object({
    kind: z.literal("org-unit"),
    title: label,
    responsible: label,
    address: details,
    hours: label,
    contact: details,
  }),
  z.object({
    kind: z.literal("service"),
    title: label,
    requirements: details,
    steps: details,
    deadline: label,
    channel: details,
    cost: label,
  }),
]);

export const siteCreateSchema = z.strictObject({
  slug: siteSlugSchema,
  parentId: z.uuid().optional(),
  payload: sitePayloadSchema,
});

export const siteEditSchema = z.strictObject({
  revision: z.int().positive(),
  payload: sitePayloadSchema,
});

export const siteTransitionSchema = z.strictObject({ revision: z.int().positive() });
export const siteMediaTypeSchema = z.enum(["image/png", "image/jpeg", "image/webp"]);
export type StoredMediaType = z.infer<typeof siteMediaTypeSchema> | "image/svg+xml";
export const siteMediaUploadSchema = z.strictObject({
  type: siteMediaTypeSchema,
  base64: z.base64().min(4).max(699052),
});

export const publicSiteEntrySchema = z.object({
  id: z.uuid(),
  slug: siteSlugSchema,
  parentId: z.uuid().nullable(),
  payload: sitePayloadSchema,
  publishedAt: z.iso.datetime(),
  originalPublishedAt: z.iso.datetime().nullish(),
});
export const publicSiteEntriesSchema = z.array(publicSiteEntrySchema);
export const adminSiteEntrySchema = z.object({
  id: z.uuid(),
  slug: siteSlugSchema,
  parentId: z.uuid().nullable(),
  payload: sitePayloadSchema,
  state: siteStateSchema,
  revision: z.int().positive(),
  publishedAt: z.iso.datetime().nullable(),
  /** Quem enviou para revisão: não pode publicar o próprio envio. */
  submittedBy: z.uuid().nullable(),
});
export const siteVersionSchema = z.object({
  version: z.int().positive(),
  payload: sitePayloadSchema,
  publishedAt: z.iso.datetime(),
});

export const adminSiteEntriesSchema = z.array(adminSiteEntrySchema);
export const siteVersionsSchema = z.array(siteVersionSchema);
export const mediaReceiptSchema = z.object({ assetId: z.uuid() });
const auditSnapshotSchema = z.object({
  kind: siteKindSchema,
  state: siteStateSchema,
  title: label,
  revision: z.int().positive(),
});
export const auditTrailSchema = z.array(
  z.object({
    sequence: z.int().positive(),
    actorId: z.uuid(),
    action: z.string(),
    occurredAt: z.iso.datetime(),
    before: auditSnapshotSchema.nullable(),
    after: auditSnapshotSchema.nullable(),
    hash: z.string(),
    publishedHash: z.string().nullable(),
  }),
);

export type SiteAuditEvent = z.infer<typeof auditTrailSchema>[number];
export type SiteKind = z.infer<typeof siteKindSchema>;
export type SiteState = z.infer<typeof siteStateSchema>;
export type SitePayload = z.infer<typeof sitePayloadSchema>;
export type SiteCreate = z.infer<typeof siteCreateSchema>;
export type SiteEdit = z.infer<typeof siteEditSchema>;
export type SiteMediaType = z.infer<typeof siteMediaTypeSchema>;
export type AdminSiteEntry = z.infer<typeof adminSiteEntrySchema>;
export type PublicSiteEntry = z.infer<typeof publicSiteEntrySchema>;
export type SiteVersion = z.infer<typeof siteVersionSchema>;
