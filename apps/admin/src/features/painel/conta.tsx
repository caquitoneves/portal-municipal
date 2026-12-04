import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  accountDisplayNameSchema,
  type AccountProfile,
  type AdminMembership,
} from "@portal/contracts";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { adminApi, errorMessage } from "../../lib/api.ts";
import { Icone } from "../../lib/icone.tsx";

function Disclosure({
  className,
  trigger,
  children,
}: {
  className: string;
  trigger: ReactNode;
  children: ReactNode;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  function close(restoreFocus = false) {
    if (details.current) details.current.open = false;
    if (restoreFocus) summary.current?.focus();
  }
  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (!details.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);
  return (
    <details
      ref={details}
      className={className}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onClick={(event) => {
        const action =
          event.target instanceof Element ? event.target.closest("[data-disclosure-close]") : null;
        if (action) close(action.getAttribute("data-disclosure-close") === "focus");
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && details.current?.open) {
          event.preventDefault();
          event.stopPropagation();
          close(true);
        }
      }}
    >
      <summary ref={summary}>{trigger}</summary>
      {children}
    </details>
  );
}

export function OrgSwitcher({
  active,
  orgs,
  busy,
  onChoose,
}: {
  active?: AdminMembership;
  orgs: AdminMembership[];
  busy: boolean;
  onChoose: (orgId: string) => void;
}) {
  if (!orgs.length) return null;
  const identity = (
    <>
      <span className="org-switch-icon">
        <Icone nome="house" />
      </span>
      <span className="org-switch-name">
        <small>Órgão ativo</small>
        <strong>{active?.name ?? "Escolha um órgão"}</strong>
      </span>
    </>
  );
  if (orgs.length === 1 && active) return <div className="org-switch-static">{identity}</div>;
  return (
    <Disclosure className="org-switch" trigger={identity}>
      <ul className="org-options" aria-label="Órgãos disponíveis">
        {orgs.map((org) => (
          <li key={org.orgId}>
            <button
              type="button"
              aria-pressed={org.orgId === active?.orgId}
              data-disclosure-close="focus"
              disabled={busy}
              onClick={() => {
                if (org.orgId !== active?.orgId) onChoose(org.orgId);
              }}
            >
              <span>{org.name}</span>
              {org.orgId === active?.orgId && <Icone nome="check-circle" />}
            </button>
          </li>
        ))}
      </ul>
    </Disclosure>
  );
}

function Avatar({ name }: { name?: string | null }) {
  const parts = name?.trim().split(/\s+/);
  const initials = parts?.length
    ? (parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")
    : "";
  return (
    <span className="conta-avatar" aria-hidden="true">
      {initials ? initials.toLocaleUpperCase("pt-BR") : <Icone nome="users-three" />}
    </span>
  );
}

export function AccountMenu({
  profile,
  role,
  busy,
  onLogout,
}: {
  profile?: AccountProfile;
  role?: string;
  busy: boolean;
  onLogout: () => void;
}) {
  const name = profile?.displayName;
  return (
    <Disclosure
      className="conta-menu"
      trigger={
        <>
          <Avatar name={name} />
          <span className="conta-trigger-text">
            <strong>{name ?? "Minha conta"}</strong>
            {role && <small>{role}</small>}
          </span>
        </>
      }
    >
      <div className="conta-opcoes">
        <p>
          <strong>{name ?? "Minha conta"}</strong>
          {profile && <span>{profile.email}</span>}
          {role && <span>{role}</span>}
        </p>
        <Link to="/conta" data-disclosure-close="close">
          <Icone nome="pencil-simple" /> Configurações da conta
        </Link>
        <button type="button" disabled={busy} onClick={onLogout}>
          <Icone nome="sign-out" /> Sair
        </button>
      </div>
    </Disclosure>
  );
}

export function AccountSettings({
  profile,
  onSaved,
}: {
  profile: AccountProfile;
  onSaved: (profile: AccountProfile) => void;
}) {
  const [name, setName] = useState(profile.displayName ?? "");
  const [validation, setValidation] = useState("");
  const save = useMutation({
    mutationFn: adminApi.updateAccountProfile,
    onSuccess: (updated) => {
      onSaved(updated);
      setName(updated.displayName ?? "");
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.reset();
    const parsed = accountDisplayNameSchema.safeParse(name);
    setValidation(parsed.success ? "" : "Informe um nome de 2 a 80 caracteres.");
    if (parsed.success) save.mutate(parsed.data);
  }
  return (
    <form className="conta-form" onSubmit={submit}>
      <div className="conta-form-identidade">
        <Avatar name={profile.displayName} />
        <div>
          <strong>{profile.displayName ?? "Minha conta"}</strong>
          <p>{profile.email}</p>
        </div>
      </div>
      <div className="field">
        <label htmlFor="conta-nome">Nome de exibição</label>
        <input
          id="conta-nome"
          value={name}
          onChange={(event) => setName(event.target.value)}
          name="displayName"
          autoComplete="name"
          required
          minLength={2}
          maxLength={80}
          disabled={save.isPending}
        />
      </div>
      {validation || save.error ? (
        <p className="notice error" role="alert">
          {validation || errorMessage(save.error)}
        </p>
      ) : save.isSuccess ? (
        <p className="notice success" role="status">
          Nome atualizado.
        </p>
      ) : null}
      <button
        className="botao principal"
        disabled={save.isPending || name.trim() === (profile.displayName ?? "")}
      >
        {save.isPending ? "Salvando…" : "Salvar nome"}
      </button>
    </form>
  );
}
