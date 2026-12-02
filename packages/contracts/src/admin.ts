import { z } from "zod";

/** "implantacao": perfil interno da Mencer, o único que altera cores, marca e brasão. */
export const orgRoleSchema = z.enum([
  "admin",
  "editor",
  "publicador",
  "implantacao",
  "sic",
  "ouvidor",
  "diario_responsavel",
  "protocolo",
]);
export const adminMembershipSchema = z.object({
  orgId: z.uuid(),
  slug: z.string(),
  name: z.string(),
  role: orgRoleSchema,
});
export const adminSessionSchema = z.object({
  userId: z.uuid(),
  selectedOrgId: z.uuid().nullable(),
  role: orgRoleSchema.nullable(),
  orgs: z.array(adminMembershipSchema),
});
export type AdminMembership = z.infer<typeof adminMembershipSchema>;
export type AdminSession = z.infer<typeof adminSessionSchema>;
export type OrgRole = z.infer<typeof orgRoleSchema>;
