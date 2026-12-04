import {
  adminAppearanceSchema,
  protocolDetailSchema,
  protocolInboxSchema,
  type ProtocolAction,
  pncpAdminSchema,
  pncpRecordSchema,
  type PncpForm,
  type PncpRecord,
  gazetteAdminSchema,
  gazettePreviewSchema,
  gazetteReceiptSchema,
  type GazetteAct,
  type GazetteActInput,
  radarDashboardSchema,
  radarReportSchema,
  type RadarEvidence,
  type RadarItemId,
  sicListSchema,
  manifestationListSchema,
  manifestationDetailSchema,
  manifestationReportSchema,
  type ManifestationAction,
  sicDetailSchema,
  sicReportSchema,
  type SicAction,
  type Appearance,
  type brasaoMediaTypeSchema,
  accountProfileSchema,
  adminSessionSchema,
  orgTeamSchema,
  teamInviteListSchema,
  teamInvitePreviewSchema,
  type TeamRole,
  adminSiteEntriesSchema,
  adminSiteEntrySchema,
  auditTrailSchema,
  mediaReceiptSchema,
  siteVersionsSchema,
  transparencyLoadListSchema,
  transparencyLoadPreviewSchema,
  transparencyLoadRejectionSchema,
  transparencyPublishResultSchema,
  type TransparencyLoadRejection,
  type TransparencyLoadRequest,
  type SiteCreate,
  type SiteEdit,
  type SiteKind,
  type SiteMediaType,
} from "@portal/contracts";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Corpo do erro, quando a tela precisa de detalhes (ex.: recusa da carga, 422). */
    readonly body?: unknown,
  ) {
    super(message);
  }
}

type Parser<T> = { parse(input: unknown): T };
async function request<T>(
  path: string,
  schema: Parser<T>,
  options?: { orgId?: string; method?: "POST" | "PATCH" | "DELETE"; body?: unknown },
): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  if (options?.orgId) headers.set("X-Portal-Org", options.orgId);
  if (options?.body !== undefined) headers.set("Content-Type", "application/json");
  let response: Response;
  try {
    response = await fetch("/api/admin/" + path, {
      credentials: "same-origin",
      cache: "no-store",
      method: options?.method ?? "GET",
      headers,
      body: options?.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, "O painel não conseguiu acessar a API. Tente novamente.");
  }
  if (!response.ok) {
    const error: unknown = await response.json().catch(() => null);
    const message =
      error && typeof error === "object" && "message" in error && typeof error.message === "string"
        ? error.message
        : "A API não conseguiu concluir a operação.";
    throw new ApiError(response.status, message, error);
  }
  return schema.parse(response.status === 204 ? undefined : await response.json());
}

const entries = "site/entries";
export type Transition = "submit" | "publish" | "unpublish";

export const adminApi = {
  protocolInbox: (orgId: string) => request("protocol", protocolInboxSchema, { orgId }),
  protocolDetail: (orgId: string, id: string) =>
    request("protocol/" + id, protocolDetailSchema, { orgId }),
  protocolAction: (orgId: string, id: string, body: ProtocolAction) =>
    request(
      "protocol/" + id + "/actions",
      { parse: () => undefined },
      { orgId, method: "POST", body },
    ),
  procurements: (orgId: string) => request("pncp", pncpAdminSchema, { orgId }),
  procurementSave: (orgId: string, form: PncpForm, existing: PncpRecord | null) =>
    request("pncp" + (existing ? "/" + existing.id : ""), pncpRecordSchema, {
      orgId,
      method: existing ? "PATCH" : "POST",
      body: existing ? { revision: existing.revision, process: form } : form,
    }),
  procurementValidate: (orgId: string, process: PncpRecord) =>
    request("pncp/" + process.id + "/validate", pncpRecordSchema, {
      orgId,
      method: "POST",
      body: { revision: process.revision },
    }),
  procurementQueue: (orgId: string, process: PncpRecord) =>
    request("pncp/" + process.id + "/queue", pncpRecordSchema, {
      orgId,
      method: "POST",
      body: { revision: process.revision, packageHash: process.packageHash },
    }),
  gazette: (orgId: string) => request("gazette", gazetteAdminSchema, { orgId }),
  gazetteSave: (orgId: string, act: GazetteActInput, editing: GazetteAct | null) =>
    request("gazette/acts" + (editing ? "/" + editing.id : ""), gazetteReceiptSchema, {
      orgId,
      method: editing ? "PATCH" : "POST",
      body: editing ? { act, revision: editing.revision } : act,
    }),
  gazetteAction: (orgId: string, act: GazetteAct, action: "submit" | "approve") =>
    request("gazette/acts/" + act.id + "/action", gazetteReceiptSchema, {
      orgId,
      method: "POST",
      body: { action, revision: act.revision },
    }),
  gazettePreview: (orgId: string, actIds: string[]) =>
    request("gazette/preview", gazettePreviewSchema, { orgId, method: "POST", body: { actIds } }),
  gazettePublish: (orgId: string, actIds: string[], previewHash: string) =>
    request("gazette/publish", gazetteReceiptSchema, {
      orgId,
      method: "POST",
      body: { actIds, previewHash, confirm: true },
    }),
  gazetteRetry: (orgId: string) =>
    request("gazette/retry", gazetteReceiptSchema, { orgId, method: "POST" }),
  radar: (orgId: string) => request("radar", radarDashboardSchema, { orgId }),
  verifyRadar: (orgId: string) =>
    request("radar/verify", radarReportSchema, { orgId, method: "POST" }),
  radarReport: (orgId: string, month: string) =>
    request("radar/reports/" + month, radarReportSchema, { orgId }),
  radarAttach: (orgId: string, id: RadarItemId, body: RadarEvidence) =>
    request("radar/evidence/" + id, { parse: () => undefined }, { orgId, method: "POST", body }),
  radarConfirm: (orgId: string, id: RadarItemId) =>
    request(
      "radar/evidence/" + id + "/confirm",
      { parse: () => undefined },
      { orgId, method: "POST" },
    ),
  radarExpiry: (orgId: string, body: { title: string; due: string }) =>
    request("radar/expiries", { parse: () => undefined }, { orgId, method: "POST", body }),
  manifestations: (orgId: string) => request("ombudsman", manifestationListSchema, { orgId }),
  manifestation: (orgId: string, id: string) =>
    request("ombudsman/" + id, manifestationDetailSchema, { orgId }),
  manifestationUpdate: (orgId: string, id: string, body: ManifestationAction) =>
    request("ombudsman/" + id, manifestationDetailSchema, { orgId, method: "POST", body }),
  manifestationReport: (orgId: string) =>
    request("ombudsman/report", manifestationReportSchema, { orgId }),
  sicRequests: (orgId: string) => request("sic", sicListSchema, { orgId }),
  sicDetail: (orgId: string, id: string) => request("sic/" + id, sicDetailSchema, { orgId }),
  sicUpdate: (orgId: string, id: string, body: SicAction) =>
    request("sic/" + id, sicDetailSchema, { orgId, method: "POST", body }),
  sicReport: (orgId: string, year: number) =>
    request("sic/report?year=" + String(year), sicReportSchema, { orgId }),
  appearance: (orgId: string) => request("appearance", adminAppearanceSchema, { orgId }),
  saveAppearance: (orgId: string, revision: number, appearance: Appearance) =>
    request("appearance", adminAppearanceSchema, {
      orgId,
      method: "PATCH",
      body: { revision, appearance },
    }),
  publishAppearance: (orgId: string, revision: number) =>
    request("appearance/publish", adminAppearanceSchema, {
      orgId,
      method: "POST",
      body: { revision },
    }),
  /** Marca, marca para fundo escuro ou brasão: só o perfil de implantação (Mencer) envia. */
  uploadCrest: (
    orgId: string,
    type: (typeof brasaoMediaTypeSchema)["_output"],
    base64: string,
    campo: "marca" | "marcaEscura" | "brasao" = "brasao",
  ) =>
    request("appearance/crest", mediaReceiptSchema, {
      orgId,
      method: "POST",
      body: { type, base64, campo },
    }),
  session: () => request("session", adminSessionSchema),
  accountProfile: () => request("session/profile", accountProfileSchema),
  updateAccountProfile: (displayName: string) =>
    request("session/profile", accountProfileSchema, { method: "PATCH", body: { displayName } }),
  login: (email: string, password: string) =>
    request("session/login", adminSessionSchema, { method: "POST", body: { email, password } }),
  orgTeam: (orgId: string) => request("team", orgTeamSchema, { orgId }),
  teamInvites: (orgId: string) => request("team/invites", teamInviteListSchema, { orgId }),
  issueTeamInvite: (orgId: string, body: { email: string; roles: TeamRole[] }) =>
    request("team/invites", { parse: () => undefined }, { orgId, method: "POST", body }),
  resendTeamInvite: (orgId: string, id: string) =>
    request(
      "team/invites/" + id + "/resend",
      { parse: () => undefined },
      { orgId, method: "POST" },
    ),
  revokeTeamInvite: (orgId: string, id: string) =>
    request("team/invites/" + id, { parse: () => undefined }, { orgId, method: "DELETE" }),
  changeTeamRoles: (orgId: string, id: string, roles: TeamRole[]) =>
    request(
      "team/members/" + id,
      { parse: () => undefined },
      { orgId, method: "PATCH", body: { roles } },
    ),
  revokeTeamMember: (orgId: string, id: string) =>
    request("team/members/" + id, { parse: () => undefined }, { orgId, method: "DELETE" }),
  inspectTeamInvite: (body: { orgId: string; token: string }) =>
    request("team/invite/inspect", teamInvitePreviewSchema, { method: "POST", body }),
  acceptTeamInvite: (body: { orgId: string; token: string; password?: string }) =>
    request("team/invite/accept", { parse: () => undefined }, { method: "POST", body }),
  chooseOrg: (orgId: string) =>
    request("session/org", adminSessionSchema, { method: "POST", body: { orgId } }),
  logout: () => request("session/logout", { parse: () => undefined }, { method: "POST" }),
  list: (orgId: string, kind: SiteKind) =>
    request(entries + "/" + kind, adminSiteEntriesSchema, { orgId }),
  create: (orgId: string, value: SiteCreate) =>
    request(entries, adminSiteEntrySchema, { orgId, method: "POST", body: value }),
  edit: (orgId: string, id: string, value: SiteEdit) =>
    request(entries + "/" + id, adminSiteEntrySchema, { orgId, method: "PATCH", body: value }),
  transition: (orgId: string, id: string, action: Transition, revision: number) =>
    request(entries + "/" + id + "/" + action, adminSiteEntrySchema, {
      orgId,
      method: "POST",
      body: { revision },
    }),
  versions: (orgId: string, id: string) =>
    request(entries + "/" + id + "/versions", siteVersionsSchema, { orgId }),
  audit: (orgId: string, id: string) =>
    request(entries + "/" + id + "/audit", auditTrailSchema, { orgId }),
  media: (orgId: string, type: SiteMediaType, base64: string) =>
    request("site/media", mediaReceiptSchema, { orgId, method: "POST", body: { type, base64 } }),
  /** D1: cargas do órgão, das mais recentes para as mais antigas. */
  transparencyLoads: (orgId: string) =>
    request("transparency/loads", transparencyLoadListSchema, { orgId }),
  /** D1: prévia de uma carga preparada por outra pessoa (422 se superada). */
  transparencyLoad: (orgId: string, loadId: string) =>
    request("transparency/loads/" + loadId, transparencyLoadPreviewSchema, { orgId }),
  /** D1: confere e grava a carga em staging; o mesmo lote devolve a prévia existente. */
  stageTransparency: (orgId: string, value: TransparencyLoadRequest) =>
    request("transparency/loads", transparencyLoadPreviewSchema, {
      orgId,
      method: "POST",
      body: value,
    }),
  /** D1: confirma a publicação com o hash da prévia conferida. */
  publishTransparency: (orgId: string, loadId: string, loadHash: string) =>
    request("transparency/loads/" + loadId + "/publish", transparencyPublishResultSchema, {
      orgId,
      method: "POST",
      body: { loadHash },
    }),
};

/** A API recusou a carga (422): relatório com arquivo, tabela, registro e motivo. */
export function rejectionOf(error: unknown): TransparencyLoadRejection | null {
  if (!(error instanceof ApiError) || error.status !== 422) return null;
  const parsed = transparencyLoadRejectionSchema.safeParse(error.body);
  return parsed.success ? parsed.data : null;
}

export const sessionKey = ["session"] as const;
export function isExpired(error: unknown) {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}
export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Ocorreu um erro. Tente novamente.";
}
