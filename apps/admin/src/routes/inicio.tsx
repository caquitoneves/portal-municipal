import { useIsMutating, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { lazy, Suspense, useState, type FormEvent } from "react";
import { Button } from "@portal/ui";
import type { AdminSession, OrgRole } from "@portal/contracts";
import { adminApi, ApiError, errorMessage, sessionKey } from "../lib/api.ts";
import { modules } from "../features/site/fields.ts";
import { HelpLink } from "./ajuda.tsx";
const Workspace = lazy(() => import("../features/site/workspace.tsx"));
const AppearanceWorkspace = lazy(() => import("../features/appearance/workspace.tsx"));

const roles: Record<OrgRole, string> = {
  admin: "Administrador",
  editor: "Editor",
  publicador: "Publicador",
  implantacao: "Implantação Mencer",
};

function Brand() {
  return (
    <div className="brand">
      <span aria-hidden="true">PM</span>
      <strong>Painel do Portal Municipal</strong>
    </div>
  );
}

function Login({ onLogin }: { onLogin: (session: AdminSession) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      setPending(true);
      onLogin(
        await adminApi.login(
          String(form.get("email") ?? "").trim(),
          String(form.get("password") ?? ""),
        ),
      );
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="signin" id="conteudo">
      <div className="signin-brand">
        <Brand />
      </div>
      <form className="panel signin-card" onSubmit={submit}>
        <h1>Acesse o painel</h1>
        <p className="muted">Entre com a sua conta institucional.</p>
        <HelpLink article="acesso" />
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        <div className="field">
          <label htmlFor="login-email">E-mail</label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="username"
            required
            maxLength={254}
          />
        </div>
        <div className="field">
          <label htmlFor="login-password">Senha</label>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            maxLength={256}
          />
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Entrando…" : "Entrar"}
        </Button>
      </form>
    </main>
  );
}

export function Inicio({ appearance = false }: { appearance?: boolean } = {}) {
  const client = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const mutating = useIsMutating();
  const { kind: requested } = useParams({ strict: false });
  const kind = modules.find((item) => item.kind === requested)?.kind ?? "page";
  const session = useQuery({
    queryKey: sessionKey,
    staleTime: 30_000,
    retry: false,
    queryFn: async () => {
      try {
        return await adminApi.session();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
  });

  function accept(newSession: AdminSession | null) {
    client.removeQueries({ queryKey: ["content"] });
    client.setQueryData(sessionKey, newSession);
  }
  async function chooseOrg(id: string) {
    if (!id) return;
    setPending(true);
    setError("");
    try {
      accept(await adminApi.chooseOrg(id));
    } catch (failure) {
      setError(errorMessage(failure));
      void session.refetch();
    } finally {
      setPending(false);
    }
  }
  async function logout() {
    setPending(true);
    setError("");
    try {
      await adminApi.logout();
      accept(null);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  if (session.isPending || session.error)
    return (
      <main className="signin" id="conteudo">
        <div className="signin-brand">
          <Brand />
        </div>
        <div className="panel signin-card">
          <h1>Acessar o painel</h1>
          {session.isPending ? (
            <p role="status">Verificando sessão…</p>
          ) : (
            <>
              <p role="alert" className="notice error">
                {errorMessage(session.error)}
              </p>
              <Button type="button" onClick={() => void session.refetch()}>
                Tentar novamente
              </Button>
            </>
          )}
        </div>
      </main>
    );
  if (!session.data) return <Login onLogin={accept} />;
  const activeOrg = session.data.role
    ? session.data.orgs.find((org) => org.orgId === session.data?.selectedOrgId)
    : undefined;
  const busy = pending || mutating > 0;

  return (
    <div className="console">
      <a className="skip" href="#conteudo">
        Ir para o conteúdo
      </a>
      <aside className="rail">
        <Brand />
        {activeOrg && (
          <nav aria-label="Seções do painel">
            {modules.map((item) => (
              <Link
                to="/conteudo/$kind"
                params={{ kind: item.kind }}
                key={item.kind}
                aria-current={!appearance && item.kind === kind ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}{" "}
            {activeOrg.role === "admin" && (
              <Link to="/aparencia" aria-current={appearance ? "page" : undefined}>
                Aparência
              </Link>
            )}
          </nav>
        )}
      </aside>
      <div className="console-body">
        <header className="topbar">
          <div className="org-field">
            <label htmlFor="active-org">Órgão ativo</label>
            <select
              id="active-org"
              value={activeOrg?.orgId ?? ""}
              disabled={busy || !session.data.orgs.length}
              onChange={(event) => void chooseOrg(event.target.value)}
            >
              <option value="" disabled>
                Escolha um órgão
              </option>
              {session.data.orgs.map((org) => (
                <option key={org.orgId} value={org.orgId}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>
          <div className="account-actions">
            {activeOrg && <span className="role-label">{roles[activeOrg.role]}</span>}
            <Button type="button" variant="outline" onClick={() => void logout()} disabled={busy}>
              Sair
            </Button>
          </div>
        </header>
        <main id="conteudo" tabIndex={-1} className="main">
          <nav className="help-nav" aria-label="Ajuda do painel">
            <HelpLink
              article={
                !activeOrg
                  ? "acesso"
                  : appearance
                    ? "aparencia"
                    : kind === "menu"
                      ? "menus"
                      : kind === "org-unit" || kind === "service"
                        ? "servicos"
                        : "publicacao"
              }
            />
            <Link to="/ajuda">Central de ajuda</Link>
          </nav>
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          {activeOrg ? (
            <Suspense fallback={<p role="status">Carregando conteúdo…</p>}>
              {appearance ? (
                activeOrg.role === "admin" ? (
                  <AppearanceWorkspace key={activeOrg.orgId} orgId={activeOrg.orgId} />
                ) : (
                  <p role="alert">A aparência do portal é configurada por administradores.</p>
                )
              ) : (
                <Workspace key={activeOrg.orgId + ":" + kind} org={activeOrg} kind={kind} />
              )}
            </Suspense>
          ) : (
            <section className="panel padded choose-panel">
              <h1>{session.data.orgs.length ? "Escolha um órgão" : "Nenhum órgão disponível"}</h1>
              <p>
                {session.data.orgs.length
                  ? "Selecione o órgão em que você quer trabalhar."
                  : "Sua conta ainda não tem vínculo com um órgão."}
              </p>
              <ul>
                {session.data.orgs.map((org) => (
                  <li key={org.orgId}>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void chooseOrg(org.orgId)}
                      disabled={busy}
                    >
                      {org.name} <span>{roles[org.role]}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
