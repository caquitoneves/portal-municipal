import { useIsMutating, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams, useRouterState } from "@tanstack/react-router";
import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type MouseEvent,
} from "react";
import { Button } from "@portal/ui";
import {
  derivarTons,
  type AdminMembership,
  type AdminSession,
  type OrgRole,
  type SiteKind,
} from "@portal/contracts";
import { adminApi, ApiError, errorMessage, sessionKey } from "../lib/api.ts";
import { Icone } from "../lib/icone.tsx";
import type { NomeIcone } from "../lib/icones-dados.ts";
import { modules } from "../features/site/fields.ts";
import { ModuleHeader, ModuleLoading } from "../features/module-header.tsx";
import { AccountMenu, AccountSettings, OrgSwitcher } from "../features/painel/conta.tsx";

import Ajuda from "./ajuda.tsx";
import { Equipe } from "../features/painel/equipe.tsx";

const Workspace = lazy(() => import("../features/site/workspace.tsx"));
const AppearanceWorkspace = lazy(() => import("../features/appearance/workspace.tsx"));
const PainelInicio = lazy(() => import("../features/painel/inicio-tarefas.tsx"));
const TransparencyWorkspace = lazy(() => import("../features/transparency/workspace.tsx"));

const ProtocolWorkspace = lazy(() => import("../features/protocol/workspace.tsx"));
const PncpWorkspace = lazy(() => import("../features/pncp/workspace.tsx"));
const GazetteWorkspace = lazy(() => import("../features/gazette/workspace.tsx"));
const RadarWorkspace = lazy(() => import("../features/radar/workspace.tsx"));
const SicWorkspace = lazy(() => import("../features/sic/workspace.tsx"));
const OmbudsmanWorkspace = lazy(() => import("../features/ombudsman/workspace.tsx"));

const roles: Record<OrgRole, string> = {
  sic: "SIC",
  ouvidor: "Ouvidoria",
  diario_responsavel: "Responsável do Diário",
  protocolo: "Protocolo",
  admin: "Administração",
  admin_org: "Administração do órgão",
  transparencia: "Transparência",
  controle_interno: "Controle Interno",
  editor: "Edição",
  publicador: "Publicação",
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
        <Link className="login-help" to="/ajuda/$article" params={{ article: "acesso" }}>
          Central de Ajuda
        </Link>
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

/** Menu lateral por tarefa (V8): curto, com ícones e linguagem simples. */
const trilho: { kind: SiteKind; rotulo: string; icone: NomeIcone }[] = [
  { kind: "news", rotulo: "Notícias", icone: "newspaper" },
  { kind: "page", rotulo: "Páginas", icone: "file-text" },
  { kind: "service", rotulo: "Carta de Serviços", icone: "list-checks" },
  { kind: "org-unit", rotulo: "Secretarias", icone: "users-three" },
  { kind: "menu", rotulo: "Menus do site", icone: "list" },
];

/** Marca e cor da prefeitura no painel (a aparência é lida por todos os papéis). */
function useIdentidade(org: AdminMembership | undefined) {
  const consulta = useQuery({
    queryKey: ["appearance", org?.orgId],
    enabled: !!org,
    staleTime: 60_000,
    queryFn: () => adminApi.appearance(org!.orgId),
  });
  const aparencia = consulta.data?.published ?? consulta.data?.draft;
  const tons = aparencia ? derivarTons(aparencia.corPrincipal) : null;
  const estilo = tons
    ? ({
        "--tom1": tons.tom1,
        "--tom2": tons.tom2,
        "--tom3": tons.tom3,
        "--tom4": tons.tom4,
        "--tom5": tons.tom5,
        "--color-primary": tons.tom3,
        "--color-ring": tons.tom2,
      } as CSSProperties)
    : undefined;
  return { marca: aparencia?.marca?.assetId, estilo };
}

export function Inicio({
  appearance = false,
  transparency = false,
  sic = false,
  ombudsman = false,
  radar = false,
  gazette = false,
  pncp = false,
  protocol = false,
  help = false,
  account = false,
  team = false,
}: {
  appearance?: boolean;
  transparency?: boolean;
  sic?: boolean;
  ombudsman?: boolean;
  radar?: boolean;
  gazette?: boolean;
  pncp?: boolean;
  protocol?: boolean;
  help?: boolean;
  account?: boolean;
  team?: boolean;
} = {}) {
  const client = useQueryClient();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const drawer = useRef<HTMLDialogElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  useEffect(() => {
    const desktop = matchMedia("(min-width: 64.001rem)");
    const close = () => {
      if (desktop.matches && drawer.current?.open) drawer.current.close();
    };
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);
  function showMenu() {
    drawer.current?.showModal();
    setDrawerOpen(true);
  }
  function closeAfterNavigation(event: MouseEvent<HTMLElement>) {
    if (
      event.button === 0 &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      (event.target as HTMLElement).closest("a")
    )
      drawer.current?.close();
  }
  const [pending, setPending] = useState(false);
  const [choosingOrgId, setChoosingOrgId] = useState<string>();
  const main = useRef<HTMLElement>(null);
  const focusAfterSelection = useRef(false);
  const [error, setError] = useState("");
  const mutating = useIsMutating();
  const { kind: requested } = useParams({ strict: false });
  const kind = modules.find((item) => item.kind === requested)?.kind;
  const session = useQuery({
    queryKey: sessionKey,
    staleTime: 30_000,
    retry: false,
    queryFn: async () => {
      try {
        const current = await adminApi.session();
        const [org] = current.orgs;
        if (!current.selectedOrgId && org && current.orgs.length === 1) {
          return await adminApi.chooseOrg(org.orgId);
        }
        return current;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
  });
  const profileKey = ["account-profile", session.data?.userId] as const;
  const profile = useQuery({
    queryKey: profileKey,
    queryFn: adminApi.accountProfile,
    enabled: Boolean(session.data?.orgs.length),
  });
  const activeOrg = session.data?.role
    ? session.data.orgs.find((org) => org.orgId === session.data?.selectedOrgId)
    : undefined;
  const { marca, estilo } = useIdentidade(activeOrg);
  useEffect(() => {
    if (!activeOrg || !focusAfterSelection.current) return;
    focusAfterSelection.current = false;
    main.current?.focus();
  }, [activeOrg]);

  function accept(newSession: AdminSession | null) {
    if (!newSession) {
      client.removeQueries({ queryKey: ["account-profile"] });
      client.removeQueries({ queryKey: ["org-team"] });
    }
    client.removeQueries({ queryKey: ["content"] });
    client.setQueryData(sessionKey, newSession);
  }
  async function chooseOrg(id: string) {
    if (!id || choosingOrgId) return;
    setChoosingOrgId(id);
    setError("");
    try {
      const chosen = await adminApi.chooseOrg(id);
      focusAfterSelection.current = !activeOrg;
      accept(chosen);
      drawer.current?.close();
    } catch (failure) {
      setError(errorMessage(failure));
      void session.refetch();
    } finally {
      setChoosingOrgId(undefined);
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
  if (!session.data)
    return help ? (
      <main id="conteudo" className="main">
        <Suspense fallback={<ModuleLoading />}>
          <Ajuda standalone />
        </Suspense>
      </main>
    ) : (
      <Login onLogin={accept} />
    );
  const busy = pending || Boolean(choosingOrgId) || mutating > 0;
  const inicio =
    !kind &&
    !appearance &&
    !transparency &&
    !sic &&
    !ombudsman &&
    !radar &&
    !gazette &&
    !pncp &&
    !protocol &&
    !help &&
    !account &&
    !team;
  const activeRoles = activeOrg?.roles ?? (activeOrg ? [activeOrg.role] : []);
  const has = (...accepted: OrgRole[]) => accepted.some((role) => activeRoles.includes(role));
  const canManageTeam = has("admin", "admin_org");
  const gestor = has("admin", "implantacao");
  const siteOperator = has("admin", "editor", "publicador", "implantacao");
  const transparencyOperator = siteOperator || has("transparencia");
  const pncpOperator = has("admin", "editor", "publicador");
  const gazetteOperator = pncpOperator || has("diario_responsavel");
  const radarOperator = has("admin", "controle_interno");
  const sicOperator = has("sic");
  const ombudsmanOperator = has("ouvidor");
  const protocolOperator = has("protocolo");
  const canUseProtocol = protocolOperator || has("admin");
  const home = siteOperator
    ? "site"
    : canManageTeam
      ? "team"
      : protocolOperator
        ? "protocol"
        : sicOperator
          ? "sic"
          : ombudsmanOperator
            ? "ombudsman"
            : transparencyOperator
              ? "transparency"
              : radarOperator
                ? "radar"
                : "gazette";
  const hasManagement =
    transparencyOperator ||
    pncpOperator ||
    gazetteOperator ||
    radarOperator ||
    (canUseProtocol && !protocolOperator);
  const orgs = session.data.orgs;
  const orgControls = (
    <OrgSwitcher active={activeOrg} orgs={orgs} busy={busy} onChoose={(id) => void chooseOrg(id)} />
  );
  const navigation = (groupName: string) => (
    <>
      <ul>
        <li>
          <Link to="/" aria-current={inicio && home === "site" ? "page" : undefined}>
            <Icone nome="house" />
            Início
          </Link>
        </li>
        {ombudsmanOperator && (
          <li>
            <Link
              to="/ouvidoria"
              aria-current={ombudsman || (inicio && home === "ombudsman") ? "page" : undefined}
            >
              <Icone nome="receipt" />
              Ouvidoria
            </Link>
          </li>
        )}
        {sicOperator && (
          <li>
            <Link to="/sic" aria-current={sic || (inicio && home === "sic") ? "page" : undefined}>
              <Icone nome="receipt" />
              SIC
            </Link>
          </li>
        )}
        {siteOperator && (
          <li>
            <details className="trilho-secao" name={groupName} open={kind ? true : undefined}>
              <summary>
                <Icone nome="file-text" /> Conteúdo do site
              </summary>
              <ul>
                {trilho.map((item) => (
                  <li key={item.kind}>
                    <Link
                      to="/conteudo/$kind"
                      params={{ kind: item.kind }}
                      search={{}}
                      aria-current={
                        !appearance && !transparency && item.kind === kind ? "page" : undefined
                      }
                    >
                      <Icone nome={item.icone} />
                      {item.rotulo}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          </li>
        )}
        {hasManagement && (
          <li>
            <details
              className="trilho-secao"
              name={groupName}
              open={transparency || protocol || pncp || gazette || radar ? true : undefined}
            >
              <summary>
                <Icone nome="list-checks" /> Gestão municipal
              </summary>
              <ul>
                {transparencyOperator && (
                  <li>
                    <Link
                      to="/transparencia"
                      aria-current={
                        transparency || (inicio && home === "transparency") ? "page" : undefined
                      }
                    >
                      <Icone nome="receipt" />
                      Transparência
                    </Link>
                  </li>
                )}
                {canUseProtocol && !protocolOperator && (
                  <li>
                    <Link to="/protocolo" aria-current={protocol ? "page" : undefined}>
                      <Icone nome="receipt" /> Protocolo
                    </Link>
                  </li>
                )}
                {pncpOperator && (
                  <li>
                    <Link to="/licitacoes" aria-current={pncp ? "page" : undefined}>
                      <Icone nome="receipt" /> Licitações
                    </Link>
                  </li>
                )}
                {gazetteOperator && (
                  <li>
                    <Link
                      to="/diario"
                      aria-current={gazette || (inicio && home === "gazette") ? "page" : undefined}
                    >
                      <Icone nome="receipt" /> Diário Oficial
                    </Link>
                  </li>
                )}
                {radarOperator && (
                  <li>
                    <Link
                      to="/radar"
                      aria-current={radar || (inicio && home === "radar") ? "page" : undefined}
                    >
                      <Icone nome="receipt" />
                      Radar PNTP
                    </Link>
                  </li>
                )}
              </ul>
            </details>
          </li>
        )}
        {protocolOperator && (
          <li>
            <Link
              to="/protocolo"
              aria-current={protocol || (inicio && home === "protocol") ? "page" : undefined}
            >
              <Icone nome="receipt" /> Protocolo
            </Link>
          </li>
        )}
        {canManageTeam && (
          <li>
            <Link
              to="/equipe"
              aria-current={team || (inicio && home === "team") ? "page" : undefined}
            >
              <Icone nome="users-three" /> Equipe
            </Link>
          </li>
        )}
        {gestor && (
          <li>
            <Link to="/aparencia" aria-current={appearance ? "page" : undefined}>
              <Icone nome="palette" />
              Aparência do site
            </Link>
          </li>
        )}
      </ul>

      <ul className="trilho-suporte">
        <li>
          <Link to="/ajuda" aria-current={help ? "page" : undefined}>
            <Icone nome="question" /> Central de Ajuda
          </Link>
        </li>
      </ul>
    </>
  );

  return (
    <div className="painel-v8" style={estilo}>
      <a className="skip" href="#conteudo">
        Ir para o conteúdo
      </a>
      <header className="topo">
        <Link to="/" className="topo-marca">
          {marca ? (
            <img src={"/api/admin/site/media/" + marca} alt={activeOrg?.name ?? "Prefeitura"} />
          ) : (
            <strong>{activeOrg?.name ?? "Portal Municipal"}</strong>
          )}
          <span className="topo-identificacao">Painel administrativo</span>
        </Link>
        <div className="topo-direita">
          {orgs.length ? (
            <AccountMenu
              profile={profile.data}
              role={activeOrg && activeRoles.map((role) => roles[role]).join(", ")}
              busy={busy}
              onLogout={() => void logout()}
            />
          ) : (
            <button
              type="button"
              className="botao secundario"
              disabled={busy}
              onClick={() => void logout()}
            >
              <Icone nome="sign-out" /> Sair
            </button>
          )}
          {activeOrg && (
            <button
              type="button"
              className="menu-trigger"
              aria-label="Abrir menu principal"
              aria-controls="menu-painel"
              aria-haspopup="dialog"
              aria-expanded={drawerOpen}
              onClick={showMenu}
            >
              <span className="menu-lines" aria-hidden="true" />
              <span>Menu</span>
            </button>
          )}
        </div>
      </header>
      <dialog
        id="menu-painel"
        ref={drawer}
        className="menu-drawer"
        aria-labelledby="menu-drawer-title"
        onClose={() => setDrawerOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="drawer-inner">
          <div className="drawer-heading">
            <h2 id="menu-drawer-title">Menu do painel</h2>
            <button
              type="button"
              className="menu-close"
              aria-label="Fechar menu principal"
              onClick={() => drawer.current?.close()}
            >
              ×
            </button>
          </div>
          <div className="drawer-org">{orgControls}</div>
          <nav className="trilho" aria-label="Seções do painel" onClick={closeAfterNavigation}>
            {activeOrg ? (
              <div key={pathname}>{navigation("trilho-mobile")}</div>
            ) : (
              <ul className="trilho-suporte">
                <li>
                  <Link to="/ajuda" aria-current={help ? "page" : undefined}>
                    <Icone nome="question" /> Central de Ajuda
                  </Link>
                </li>
              </ul>
            )}
          </nav>
        </div>
      </dialog>
      <div className="estrutura">
        {activeOrg && (
          <aside className="trilho trilho-desktop">
            {orgControls}
            <nav aria-label="Seções do painel" key={pathname}>
              {navigation("trilho-desktop")}
            </nav>
          </aside>
        )}
        <main id="conteudo" tabIndex={-1} ref={main} className="conteudo">
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          <div className="workspace-enter" key={pathname}>
            {help ? (
              <Suspense fallback={<ModuleLoading />}>
                <Ajuda standalone={!activeOrg} />
              </Suspense>
            ) : account && orgs.length ? (
              <section className="workspace module-workspace" aria-labelledby="conta-title">
                <ModuleHeader
                  id="conta-title"
                  title="Configurações da conta"
                  description="Atualize o nome que aparece no painel."
                />
                {profile.data ? (
                  <AccountSettings
                    profile={profile.data}
                    onSaved={(value) => client.setQueryData(profileKey, value)}
                  />
                ) : profile.isError ? (
                  <div className="notice error">
                    <p role="alert">{errorMessage(profile.error)}</p>
                    <button className="botao secundario" onClick={() => void profile.refetch()}>
                      Tentar novamente
                    </button>
                  </div>
                ) : (
                  <ModuleLoading>Carregando a conta…</ModuleLoading>
                )}
              </section>
            ) : activeOrg ? (
              <Suspense fallback={<ModuleLoading />}>
                {team || (inicio && home === "team") ? (
                  canManageTeam ? (
                    <Equipe key={activeOrg.orgId} org={activeOrg} roleLabels={roles} />
                  ) : (
                    <p role="alert">A consulta à equipe é reservada à Administração do órgão.</p>
                  )
                ) : protocol || (inicio && home === "protocol") ? (
                  canUseProtocol ? (
                    <ProtocolWorkspace key={activeOrg.orgId} org={activeOrg} />
                  ) : (
                    <p role="alert">Selecione um órgão em que você tenha acesso ao Protocolo.</p>
                  )
                ) : pncp ? (
                  pncpOperator ? (
                    <PncpWorkspace key={activeOrg.orgId} org={activeOrg} />
                  ) : (
                    <p role="alert">Selecione um órgão em que você tenha acesso às licitações.</p>
                  )
                ) : gazette || (inicio && home === "gazette") ? (
                  gazetteOperator ? (
                    <GazetteWorkspace key={activeOrg.orgId} org={activeOrg} />
                  ) : (
                    <p role="alert">Selecione um órgão em que você tenha acesso ao Diário.</p>
                  )
                ) : radar || (inicio && home === "radar") ? (
                  radarOperator ? (
                    <RadarWorkspace key={activeOrg.orgId} org={activeOrg} />
                  ) : (
                    <p role="alert">Seu vínculo não permite acessar o Radar PNTP.</p>
                  )
                ) : ombudsman || (inicio && home === "ombudsman") ? (
                  ombudsmanOperator ? (
                    <OmbudsmanWorkspace key={activeOrg.orgId} org={activeOrg} />
                  ) : (
                    <p role="alert">Selecione um órgão em que você tenha o papel Ouvidoria.</p>
                  )
                ) : sic || (inicio && home === "sic") ? (
                  sicOperator ? (
                    <SicWorkspace key={activeOrg.orgId} org={activeOrg} />
                  ) : (
                    <p role="alert">Selecione um órgão em que você tenha o papel SIC.</p>
                  )
                ) : transparency || (inicio && home === "transparency") ? (
                  transparencyOperator ? (
                    <TransparencyWorkspace key={activeOrg.orgId} org={activeOrg} />
                  ) : (
                    <p role="alert">Seu vínculo não permite acessar a Transparência.</p>
                  )
                ) : appearance ? (
                  gestor ? (
                    <AppearanceWorkspace key={activeOrg.orgId} org={activeOrg} />
                  ) : (
                    <p role="alert">
                      A aparência do site é cuidada pela administração da prefeitura.
                    </p>
                  )
                ) : kind ? (
                  siteOperator ? (
                    <Workspace
                      key={activeOrg.orgId + ":" + kind}
                      org={activeOrg}
                      kind={kind}
                      userId={session.data.userId}
                    />
                  ) : (
                    <p role="alert">Seu vínculo não permite acessar o conteúdo do site.</p>
                  )
                ) : (
                  <PainelInicio org={activeOrg} userId={session.data.userId} />
                )}
              </Suspense>
            ) : (
              <section className="escolha-prefeitura" aria-labelledby="escolha-prefeitura-title">
                <header className="gestao-cabecalho">
                  <div>
                    <h1 id="escolha-prefeitura-title">
                      {orgs.length ? "Escolha a prefeitura" : "Conta aguardando liberação"}
                    </h1>
                    <p>
                      {orgs.length
                        ? "Abra o painel da prefeitura em que você vai trabalhar."
                        : "A equipe de implantação precisa vincular sua conta a uma prefeitura para liberar o painel."}
                    </p>
                  </div>
                </header>
                {orgs.length > 0 && (
                  <ul className="prefeituras-disponiveis">
                    {orgs.map((org) => (
                      <li key={org.orgId}>
                        <button
                          type="button"
                          className="prefeitura-cartao"
                          aria-disabled={busy || undefined}
                          data-opening={choosingOrgId === org.orgId || undefined}
                          onClick={() => {
                            if (!busy) void chooseOrg(org.orgId);
                          }}
                        >
                          <span className="prefeitura-simbolo">
                            <Icone nome="house-line" />
                          </span>
                          <span className="prefeitura-identidade">
                            <strong>{org.name}</strong>
                            <small>
                              {(org.roles ?? [org.role]).map((role) => roles[role]).join(", ")}
                            </small>
                          </span>
                          <span className="prefeitura-abrir">
                            {choosingOrgId === org.orgId ? (
                              <span className="module-loading-indicator" aria-hidden="true" />
                            ) : (
                              <Icone nome="caret-down" />
                            )}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {choosingOrgId && (
                  <p role="status" className="sr-only">
                    Abrindo o painel…
                  </p>
                )}
                <footer className="escolha-suporte">
                  <Link className="botao texto" to="/ajuda/$article" params={{ article: "acesso" }}>
                    <Icone nome="question" /> Central de Ajuda
                  </Link>
                </footer>
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
