import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  teamRoleSchema,
  type AdminMembership,
  type OrgRole,
  type TeamRole,
} from "@portal/contracts";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { adminApi, errorMessage, sessionKey } from "../../lib/api.ts";
import { useConfirmar } from "../../lib/confirmar.tsx";
import { Icone } from "../../lib/icone.tsx";
import { ModuleHeader, ModuleLoading } from "../module-header.tsx";

const date = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "America/Sao_Paulo",
});

type Editor = { kind: "invite" } | { kind: "roles"; id: string; name: string; roles: TeamRole[] };
type MemberAction =
  | { kind: "issue"; email: string; roles: TeamRole[] }
  | { kind: "roles"; id: string; roles: TeamRole[] }
  | { kind: "resend" | "revoke-invite" | "revoke-member"; id: string };

export function Equipe({
  org,
  roleLabels,
}: {
  org: AdminMembership;
  roleLabels: Record<OrgRole, string>;
}) {
  const cache = useQueryClient();
  const { confirmar, elemento } = useConfirmar();
  const [editor, setEditor] = useState<Editor>();
  const [message, setMessage] = useState("");
  const formTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (editor) formTitle.current?.focus();
  }, [editor]);
  const key = ["org-team", org.orgId] as const;
  const team = useQuery({ queryKey: key, queryFn: () => adminApi.orgTeam(org.orgId) });
  const invites = useQuery({
    queryKey: [...key, "invites"],
    queryFn: () => adminApi.teamInvites(org.orgId),
  });
  const action = useMutation({
    mutationFn: async (command: MemberAction) => {
      switch (command.kind) {
        case "issue":
          await adminApi.issueTeamInvite(org.orgId, { email: command.email, roles: command.roles });
          return "Convite enviado.";
        case "roles":
          await adminApi.changeTeamRoles(org.orgId, command.id, command.roles);
          return "Papéis atualizados.";
        case "resend":
          await adminApi.resendTeamInvite(org.orgId, command.id);
          return "Novo convite enviado.";
        case "revoke-invite":
          await adminApi.revokeTeamInvite(org.orgId, command.id);
          return "Convite revogado.";
        case "revoke-member":
          await adminApi.revokeTeamMember(org.orgId, command.id);
          return "Acesso revogado.";
      }
    },
    onMutate: () => setMessage(""),
    onSuccess: (feedback) => {
      setEditor(undefined);
      setMessage(feedback);
    },
    onSettled: () => {
      void cache.invalidateQueries({ queryKey: key });
      void cache.invalidateQueries({ queryKey: sessionKey });
    },
  });

  function openForm(form: Editor) {
    action.reset();
    setMessage("");
    setEditor(form);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const data = new FormData(event.currentTarget);
    const roles = teamRoleSchema.array().parse(data.getAll("roles"));
    if (!roles.length) {
      setMessage("Selecione pelo menos um papel.");
      return;
    }
    action.mutate(
      editor.kind === "invite"
        ? { kind: "issue", email: String(data.get("email")), roles }
        : { kind: "roles", id: editor.id, roles },
    );
  }

  async function revoke(kind: "revoke-member" | "revoke-invite", id: string, label: string) {
    const ok = await confirmar({
      titulo: kind === "revoke-member" ? "Revogar acesso?" : "Revogar convite?",
      texto: label + " perderá o acesso concedido por este vínculo ou convite.",
      confirmar: "Revogar",
      perigo: true,
    });
    if (ok) action.mutate({ kind, id });
  }

  const loadError = team.error ?? invites.error;
  return (
    <section className="workspace module-workspace equipe-workspace" aria-labelledby="equipe-title">
      {elemento}
      <ModuleHeader
        id="equipe-title"
        title="Equipe"
        description="Gerencie convites e os papéis de acesso da equipe do órgão."
      >
        {!editor && (
          <button
            type="button"
            disabled={action.isPending}
            className="botao principal"
            onClick={() => openForm({ kind: "invite" })}
          >
            <Icone nome="plus" /> Convidar pessoa
          </button>
        )}
      </ModuleHeader>
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {action.error && (
        <p className="notice error" role="alert">
          {errorMessage(action.error)}
        </p>
      )}
      {editor && (
        <form
          className="equipe-form"
          key={editor.kind === "invite" ? "invite" : editor.id}
          onSubmit={submit}
        >
          <h2 ref={formTitle} tabIndex={-1}>
            {editor.kind === "invite" ? "Novo convite" : "Editar papéis de " + editor.name}
          </h2>
          {editor.kind === "invite" && (
            <div className="field">
              <label htmlFor="equipe-email">E-mail institucional</label>
              <input id="equipe-email" name="email" type="email" maxLength={254} required />
            </div>
          )}
          <fieldset>
            <legend>Papéis no órgão</legend>
            <div className="equipe-papeis">
              {teamRoleSchema.options.map((role) => (
                <label key={role}>
                  <input
                    type="checkbox"
                    name="roles"
                    value={role}
                    defaultChecked={editor.kind === "roles" && editor.roles.includes(role)}
                  />{" "}
                  {roleLabels[role]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="action-row">
            <button className="botao principal" disabled={action.isPending}>
              {editor.kind === "invite" ? "Enviar convite" : "Salvar papéis"}
            </button>
            <button
              type="button"
              className="botao secundario"
              disabled={action.isPending}
              onClick={() => {
                setEditor(undefined);
                action.reset();
                setMessage("");
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
      {(team.isPending || invites.isPending) && <ModuleLoading>Carregando equipe…</ModuleLoading>}
      {loadError && (
        <div className="notice error" role="alert">
          <p>{errorMessage(loadError)}</p>
          <button
            type="button"
            className="botao secundario"
            onClick={() => {
              void team.refetch();
              void invites.refetch();
            }}
          >
            Tentar novamente
          </button>
        </div>
      )}
      {!team.isError && team.data && (
        <table className="tabela gestao-tabela">
          <caption>Pessoas vinculadas</caption>
          <thead>
            <tr>
              <th scope="col">Pessoa</th>
              <th scope="col">E-mail</th>
              <th scope="col">Papéis</th>
              <th scope="col">Situação</th>
              <th scope="col">Ações</th>
            </tr>
          </thead>
          <tbody>
            {team.data.map((member) => {
              const label = member.displayName ?? member.email;
              const editable = !member.roles.includes("implantacao");
              return (
                <tr key={member.userId}>
                  <th scope="row">{member.displayName ?? "Nome não informado"}</th>
                  <td data-rotulo="E-mail">{member.email}</td>
                  <td data-rotulo="Papéis">
                    {member.roles.map((role) => roleLabels[role]).join(", ")}
                  </td>
                  <td data-rotulo="Situação">{member.active ? "Ativo" : "Inativo"}</td>
                  <td className="equipe-acoes">
                    {editable && (
                      <>
                        <button
                          type="button"
                          className="botao texto"
                          disabled={action.isPending}
                          aria-label={"Editar papéis de " + label}
                          onClick={() =>
                            openForm({
                              kind: "roles",
                              id: member.userId,
                              name: label,
                              roles: member.roles
                                .map((role) => (role === "admin" ? "admin_org" : role))
                                .filter((role): role is TeamRole => role !== "implantacao"),
                            })
                          }
                        >
                          Editar papéis
                        </button>
                        <button
                          type="button"
                          className="botao texto"
                          disabled={action.isPending}
                          aria-label={"Revogar acesso de " + label}
                          onClick={() => void revoke("revoke-member", member.userId, label)}
                        >
                          Revogar acesso
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {!invites.isError && invites.data && (
        <section className="equipe-convites" aria-labelledby="equipe-convites">
          <h2 id="equipe-convites">Convites</h2>
          {invites.data.length ? (
            <table className="tabela gestao-tabela">
              <caption className="sr-only">Convites enviados</caption>
              <thead>
                <tr>
                  <th scope="col">E-mail</th>
                  <th scope="col">Papéis</th>
                  <th scope="col">Validade</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {invites.data.map((invite) => (
                  <tr key={invite.id}>
                    <th scope="row">{invite.email}</th>
                    <td data-rotulo="Papéis">
                      {invite.roles.map((role) => roleLabels[role]).join(", ")}
                    </td>
                    <td data-rotulo="Validade">
                      {Date.parse(invite.expiresAt) <= invites.dataUpdatedAt
                        ? "Expirado"
                        : date.format(new Date(invite.expiresAt))}
                    </td>
                    <td className="equipe-acoes">
                      <button
                        type="button"
                        className="botao texto"
                        disabled={action.isPending}
                        aria-label={"Reenviar convite para " + invite.email}
                        onClick={() => action.mutate({ kind: "resend", id: invite.id })}
                      >
                        Reenviar
                      </button>
                      <button
                        type="button"
                        className="botao texto"
                        disabled={action.isPending}
                        aria-label={"Revogar convite de " + invite.email}
                        onClick={() => void revoke("revoke-invite", invite.id, invite.email)}
                      >
                        Revogar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted">Nenhum convite pendente.</p>
          )}
        </section>
      )}
    </section>
  );
}
