import type { AdminSiteEntry, OrgRole } from "@portal/contracts";

type EditorialRoles = OrgRole | readonly OrgRole[];
const asArray = (roles: EditorialRoles) => (typeof roles === "string" ? [roles] : roles);
export const podeEditar = (roles: EditorialRoles) =>
  asArray(roles).some((role) => role === "admin" || role === "editor" || role === "implantacao");
export const temPapelDePublicar = (roles: EditorialRoles) =>
  asArray(roles).some(
    (role) => role === "admin" || role === "publicador" || role === "implantacao",
  );

/** Ninguém publica o que ele mesmo enviou para revisão (a API também recusa). */
export function podePublicar(entry: AdminSiteEntry, role: EditorialRoles, userId: string) {
  return entry.state === "review" && temPapelDePublicar(role) && entry.submittedBy !== userId;
}

export type Acao =
  | { tipo: "revisar"; rotulo: "Revisar e publicar" }
  | { tipo: "aguardando"; rotulo: "Aguardando publicador" }
  | { tipo: "continuar"; rotulo: "Continuar editando" }
  | { tipo: "ver"; rotulo: "Ver" };

/** A próxima ação que a pessoa pode tomar sobre o conteúdo, conforme o papel. */
export function proximaAcao(entry: AdminSiteEntry, role: EditorialRoles, userId: string): Acao {
  if (entry.state === "review")
    return podePublicar(entry, role, userId)
      ? { tipo: "revisar", rotulo: "Revisar e publicar" }
      : { tipo: "aguardando", rotulo: "Aguardando publicador" };
  if (entry.state === "draft" && podeEditar(role))
    return { tipo: "continuar", rotulo: "Continuar editando" };
  return { tipo: "ver", rotulo: "Ver" };
}

export const POR_PAGINA = 10;

/** Página da lista (1 em diante) e o total de páginas. */
export function paginar<T>(itens: T[], pagina: number, porPagina = POR_PAGINA) {
  const total = Math.max(1, Math.ceil(itens.length / porPagina));
  const atual = Math.min(Math.max(1, pagina), total);
  return { itens: itens.slice((atual - 1) * porPagina, atual * porPagina), atual, total };
}

const prioridade: Record<AdminSiteEntry["state"], number> = { review: 0, draft: 1, published: 2 };

/**
 * Ordem da lista pelo que pede atenção: em revisão, rascunhos e, por fim, o que
 * está no site, do mais recente para o mais antigo. Empate: título em ordem alfabética.
 */
export function ordenarPorAtencao<T extends AdminSiteEntry>(itens: T[]): T[] {
  return [...itens].sort(
    (a, b) =>
      prioridade[a.state] - prioridade[b.state] ||
      (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "") ||
      a.payload.title.localeCompare(b.payload.title, "pt-BR"),
  );
}
