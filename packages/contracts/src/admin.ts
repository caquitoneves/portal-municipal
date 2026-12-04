import { z } from "zod";

/** "implantacao": perfil interno da Mencer, o único que altera cores, marca e brasão. */
export const orgRoleSchema = z.enum([
  "admin",
  "admin_org",
  "editor",
  "publicador",
  "implantacao",
  "sic",
  "ouvidor",
  "diario_responsavel",
  "protocolo",
  "transparencia",
  "controle_interno",
]);
export const adminMembershipSchema = z.object({
  orgId: z.uuid(),
  slug: z.string(),
  name: z.string(),
  role: orgRoleSchema,
  roles: z.array(orgRoleSchema).min(1).optional(),
});
export const adminSessionSchema = z.object({
  userId: z.uuid(),
  selectedOrgId: z.uuid().nullable(),
  role: orgRoleSchema.nullable(),
  roles: z.array(orgRoleSchema).min(1).optional(),
  orgs: z.array(adminMembershipSchema),
});
export const accountDisplayNameSchema = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[^\p{Cc}]+$/u);
export const accountProfileSchema = z.object({
  email: z.email(),
  displayName: accountDisplayNameSchema.nullable(),
});
export const accountProfileUpdateSchema = z.strictObject({ displayName: accountDisplayNameSchema });
export type AccountProfile = z.infer<typeof accountProfileSchema>;

export const orgTeamSchema = z.array(
  z.object({
    userId: z.uuid(),
    email: z.email(),
    displayName: z.string().nullable(),
    active: z.boolean(),
    roles: z.array(orgRoleSchema).min(1),
  }),
);

export type AdminMembership = z.infer<typeof adminMembershipSchema>;
export type AdminSession = z.infer<typeof adminSessionSchema>;
export type OrgRole = z.infer<typeof orgRoleSchema>;

export const teamRoleSchema = orgRoleSchema.exclude(["admin", "implantacao"]);
export type TeamRole = z.infer<typeof teamRoleSchema>;

const teamRolesSchema = z
  .array(teamRoleSchema)
  .min(1)
  .max(teamRoleSchema.options.length)
  .refine(
    (roles) => new Set(roles).size === roles.length,
    "Cada papel só pode ser selecionado uma vez.",
  );
export const teamRolesUpdateSchema = z.strictObject({ roles: teamRolesSchema });
export const issueTeamInviteSchema = teamRolesUpdateSchema.extend({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
});

export const teamInviteListSchema = z.array(
  z.object({
    id: z.uuid(),
    email: z.email(),
    roles: teamRolesSchema,
    expiresAt: z.iso.datetime(),
  }),
);
export const teamInviteLinkSchema = z.strictObject({
  orgId: z.uuid(),
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
export const acceptTeamInviteSchema = teamInviteLinkSchema.extend({
  password: z.string().min(12).max(256).optional(),
});
export const teamInvitePreviewSchema = z.object({
  orgName: z.string(),
  email: z.email(),
  existingAccount: z.boolean(),
  signedIn: z.boolean(),
});
