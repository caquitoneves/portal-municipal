import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { Button } from "@portal/ui";
import { teamInviteLinkSchema } from "@portal/contracts";
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { adminApi, errorMessage, sessionKey } from "../lib/api.ts";

function readLink(fragment: string) {
  const [orgId, token] = fragment.replace(/^#/, "").split(".");
  const parsed = teamInviteLinkSchema.safeParse({ orgId, token });
  return parsed.success ? parsed.data : null;
}

function ConviteLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="signin" id="conteudo">
      <div className="signin-brand">
        <div className="brand">
          <span aria-hidden="true">PM</span>
          <strong>Portal Municipal</strong>
        </div>
      </div>
      <section className="panel signin-card" aria-labelledby="convite-title">
        <h1 id="convite-title">{title}</h1>
        {children}
      </section>
    </main>
  );
}

export function Convite() {
  const fragment = useRouterState({ select: (state) => state.location.hash });
  const [accepted, setAccepted] = useState(false);
  useEffect(() => {
    if (accepted) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [accepted]);

  if (accepted) {
    return (
      <ConviteLayout title="Convite aceito">
        <p role="status">Seu vínculo está ativo.</p>
        <Link className="login-help" to="/">
          Acessar o painel
        </Link>
      </ConviteLayout>
    );
  }
  return (
    <ConviteIndividual key={fragment} fragment={fragment} onAccepted={() => setAccepted(true)} />
  );
}

function ConviteIndividual({ fragment, onAccepted }: { fragment: string; onAccepted: () => void }) {
  const cache = useQueryClient();
  const link = readLink(fragment);
  const previewId = useId();
  const mutation = useMutation({
    mutationFn: async (form: FormData) => {
      if (!link || !invite.data) return;
      const password = String(form.get("password") ?? "");
      if (invite.data.existingAccount && !invite.data.signedIn) {
        const session = await adminApi.login(invite.data.email, password);
        cache.removeQueries({ queryKey: ["account-profile"] });
        cache.removeQueries({ queryKey: ["org-team"] });
        cache.removeQueries({ queryKey: ["content"] });
        cache.setQueryData(sessionKey, session);
      } else if (!invite.data.existingAccount) {
        await adminApi.logout();
        cache.removeQueries({ queryKey: ["account-profile"] });
        cache.removeQueries({ queryKey: ["org-team"] });
        cache.removeQueries({ queryKey: ["content"] });
        cache.setQueryData(sessionKey, null);
      }
      await adminApi.acceptTeamInvite({
        ...link,
        password: !invite.data.existingAccount ? password : undefined,
      });
      if (invite.data.existingAccount) {
        try {
          cache.setQueryData(sessionKey, await adminApi.chooseOrg(link.orgId));
        } catch {
          void cache.invalidateQueries({ queryKey: sessionKey });
        }
      } else {
        void cache.invalidateQueries({ queryKey: sessionKey });
      }
      onAccepted();
    },
  });
  const invite = useQuery({
    queryKey: ["team-invite-preview", previewId],
    queryFn: () => adminApi.inspectTeamInvite(link!),
    enabled: Boolean(link),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate(new FormData(event.currentTarget));
  }

  return (
    <ConviteLayout title="Convite para o painel">
      {!link ? (
        <p role="alert">Link de convite inválido. Peça um novo à Administração.</p>
      ) : invite.isPending ? (
        <p role="status">Verificando convite…</p>
      ) : invite.error ? (
        <p role="alert">{errorMessage(invite.error)}</p>
      ) : (
        invite.data && (
          <form onSubmit={accept}>
            <p>
              Órgão: <strong>{invite.data.orgName}</strong>
            </p>
            <p>
              E-mail convidado: <strong>{invite.data.email}</strong>
            </p>
            {mutation.error && (
              <p role="alert" className="notice error">
                {errorMessage(mutation.error)}
              </p>
            )}
            {!invite.data.signedIn && (
              <div className="field">
                <label htmlFor="convite-password">
                  {invite.data.existingAccount
                    ? "Senha da conta convidada"
                    : "Crie uma senha de pelo menos 12 caracteres"}
                </label>
                <input
                  id="convite-password"
                  name="password"
                  type="password"
                  minLength={invite.data.existingAccount ? 1 : 12}
                  maxLength={256}
                  autoComplete={invite.data.existingAccount ? "current-password" : "new-password"}
                  required
                />
              </div>
            )}
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending
                ? "Aceitando…"
                : invite.data.existingAccount
                  ? "Aceitar convite"
                  : "Criar conta e aceitar convite"}
            </Button>
          </form>
        )
      )}
    </ConviteLayout>
  );
}
