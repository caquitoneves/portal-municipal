import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { AdminSession } from "@portal/contracts";
import { Button } from "@portal/ui";
import { adminApi, errorMessage } from "../../lib/api.ts";
import { Icone } from "../../lib/icone.tsx";

export function LoginFrame({ children }: { children: ReactNode }) {
  const routeTitle = useRouterState({
    select: ({ matches }) =>
      matches.at(-1)?.meta?.find((item) => typeof item?.title === "string")?.title,
  });
  useEffect(() => {
    const title = "Acesso ao painel · Portal Municipal";
    document.title = title;
    return () => {
      if (document.title === title && typeof routeTitle === "string") document.title = routeTitle;
    };
  }, [routeTitle]);

  return (
    <main className="login-screen" id="conteudo">
      <div className="login-brand">
        <div className="login-wordmark">
          <span className="login-mark" aria-hidden="true">
            PM
          </span>
          <div>
            <strong>Portal Municipal</strong>
            <span>Painel administrativo</span>
          </div>
        </div>
      </div>
      <div className="login-workspace">
        <section className="login-entry" aria-labelledby="login-title">
          <h1 id="login-title">Acesse o painel</h1>
          {children}
          <div className="login-assistance">
            <Icone nome="question" />
            <p>
              Problemas para entrar?{" "}
              <Link to="/ajuda/$article" params={{ article: "acesso" }}>
                Central de Ajuda
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

export function Login({ onLogin }: { onLogin: (session: AdminSession) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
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
      setVisible(false);
    }
  }

  return (
    <LoginFrame>
      <p className="login-intro">Use seu e-mail institucional e sua senha.</p>
      <form className="login-form" onSubmit={submit}>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        <div className="field">
          <label htmlFor="login-email">E-mail institucional</label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            maxLength={254}
          />
        </div>
        <div className="field">
          <label htmlFor="login-password">Senha</label>
          <div className="login-password">
            <input
              id="login-password"
              name="password"
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              required
              maxLength={256}
            />
            <button
              type="button"
              aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
              aria-controls="login-password"
              onClick={() => setVisible((shown) => !shown)}
            >
              {visible ? "Ocultar" : "Mostrar"}
            </button>
          </div>
        </div>
        <Button className="login-action" type="submit" disabled={pending}>
          {pending && <span className="login-spinner" aria-hidden="true" />}
          {pending ? "Entrando…" : "Entrar"}
        </Button>
        <span className="sr-only" role="status">
          {pending ? "Verificando suas credenciais." : ""}
        </span>
      </form>
    </LoginFrame>
  );
}
