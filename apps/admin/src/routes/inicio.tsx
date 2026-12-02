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
import { ModuleLoading } from "../features/module-header.tsx";

import Ajuda from "./ajuda.tsx";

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
        return await adminApi.session();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
  });
  const activeOrg = session.data?.role
    ? session.data.orgs.find((org) => org.orgId === session.data?.selectedOrgId)
    : undefined;
  const { marca, estilo } = useIdentidade(activeOrg);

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
      drawer.current?.close();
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
  const busy = pending || mutating > 0;
  const gestor = activeOrg?.role === "admin" || activeOrg?.role === "implantacao";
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
    !help;
  const pncpOperator = activeOrg && ["admin", "editor", "publicador"].includes(activeOrg.role);
  const gazetteOperator =
    activeOrg && ["admin", "editor", "publicador", "diario_responsavel"].includes(activeOrg.role);
  const radarOperator = activeOrg?.role === "admin";
  const sicOperator = activeOrg?.role === "sic";
  const ombudsmanOperator = activeOrg?.role === "ouvidor";
  const protocolOperator = activeOrg?.role === "protocolo";
  const canUseProtocol = protocolOperator || activeOrg?.role === "admin";
  const attendanceOperator = sicOperator || ombudsmanOperator || protocolOperator;
  const orgs = session.data.orgs;
  const orgSelector = (id: string) =>
    orgs.length > 1 ? (
      <div className="org-field">
        <label htmlFor={id}>Órgão</label>
        <select
          id={id}
          value={activeOrg?.orgId ?? ""}
          disabled={busy}
          onChange={(event) => void chooseOrg(event.target.value)}
        >
          <option value="" disabled>
            Escolha um órgão
          </option>
          {orgs.map((org) => (
            <option key={org.orgId} value={org.orgId}>
              {org.name}
            </option>
          ))}
        </select>
      </div>
    ) : null;
  const sessionControls = (id: string) => (
    <div className="topo-acoes">
      {orgSelector(id)}
      {activeOrg && <span className="pessoa">{roles[activeOrg.role]}</span>}
      <button type="button" className="sair" onClick={() => void logout()} disabled={busy}>
        <Icone nome="sign-out" /> Sair
      </button>
    </div>
  );
  const navigation = (
    <>
      <ul>
        <li>
          <Link to="/" aria-current={inicio && !attendanceOperator ? "page" : undefined}>
            <Icone nome="house" />
            Início
          </Link>
        </li>
        {ombudsmanOperator && (
          <li>
            <Link to="/ouvidoria" aria-current={ombudsman || inicio ? "page" : undefined}>
              <Icone nome="receipt" />
              Ouvidoria
            </Link>
          </li>
        )}
        {sicOperator && (
          <li>
            <Link to="/sic" aria-current={sic || inicio ? "page" : undefined}>
              <Icone nome="receipt" />
              SIC
            </Link>
          </li>
        )}
        {!attendanceOperator && (
          <li className="trilho-grupo" aria-hidden="true">
            Conteúdo do site
          </li>
        )}
        {!attendanceOperator &&
          trilho.map((item) => (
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
        {!attendanceOperator && (
          <li className="trilho-grupo" aria-hidden="true">
            Gestão municipal
          </li>
        )}
        {!attendanceOperator && (
          <li>
            <Link to="/transparencia" aria-current={transparency ? "page" : undefined}>
              <Icone nome="receipt" />
              Transparência
            </Link>
          </li>
        )}
        {canUseProtocol && (
          <li>
            <Link
              to="/protocolo"
              aria-current={protocol || (inicio && protocolOperator) ? "page" : undefined}
            >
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
            <Link to="/diario" aria-current={gazette ? "page" : undefined}>
              <Icone nome="receipt" /> Diário Oficial
            </Link>
          </li>
        )}
        {radarOperator && (
          <li>
            <Link to="/radar" aria-current={radar ? "page" : undefined}>
              <Icone nome="receipt" />
              Radar PNTP
            </Link>
          </li>
        )}
        {gestor && (
          <li className="trilho-grupo" aria-hidden="true">
            Configurações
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
            <strong>{activeOrg?.name ?? "Painel do Portal Municipal"}</strong>
          )}
          <span>Painel do site</span>
        </Link>
        <div className="topo-desktop">{sessionControls("active-org")}</div>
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
          {sessionControls("active-org-mobile")}
          <nav className="trilho" aria-label="Seções do painel" onClick={closeAfterNavigation}>
            {activeOrg ? (
              navigation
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
          <nav className="trilho trilho-desktop" aria-label="Seções do painel">
            {navigation}
          </nav>
        )}
        <main id="conteudo" tabIndex={-1} className="conteudo">
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          <div className="workspace-enter" key={pathname}>
            {help ? (
              <Suspense fallback={<ModuleLoading />}>
                <Ajuda />
              </Suspense>
            ) : activeOrg ? (
              <Suspense fallback={<ModuleLoading />}>
                {protocol || protocolOperator ? (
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
                ) : gazette ? (
                  gazetteOperator ? (
                    <GazetteWorkspace key={activeOrg.orgId} org={activeOrg} />
                  ) : (
                    <p role="alert">Selecione um órgão em que você tenha acesso ao Diário.</p>
                  )
                ) : radar ? (
                  radarOperator ? (
                    <RadarWorkspace key={activeOrg.orgId} org={activeOrg} />
                  ) : (
                    <p role="alert">Selecione um órgão em que você tenha o papel Administração.</p>
                  )
                ) : ombudsman || ombudsmanOperator ? (
                  ombudsmanOperator ? (
                    <OmbudsmanWorkspace key={activeOrg.orgId} org={activeOrg} />
                  ) : (
                    <p role="alert">Selecione um órgão em que você tenha o papel Ouvidoria.</p>
                  )
                ) : sic || sicOperator ? (
                  sicOperator ? (
                    <SicWorkspace key={activeOrg.orgId} org={activeOrg} />
                  ) : (
                    <p role="alert">Selecione um órgão em que você tenha o papel SIC.</p>
                  )
                ) : transparency ? (
                  <TransparencyWorkspace key={activeOrg.orgId} org={activeOrg} />
                ) : appearance ? (
                  gestor ? (
                    <AppearanceWorkspace key={activeOrg.orgId} org={activeOrg} />
                  ) : (
                    <p role="alert">
                      A aparência do site é cuidada pela administração da prefeitura.
                    </p>
                  )
                ) : kind ? (
                  <Workspace
                    key={activeOrg.orgId + ":" + kind}
                    org={activeOrg}
                    kind={kind}
                    userId={session.data.userId}
                  />
                ) : (
                  <PainelInicio org={activeOrg} userId={session.data.userId} />
                )}
              </Suspense>
            ) : (
              <section className="cartao escolha">
                <h1>{session.data.orgs.length ? "Escolha um órgão" : "Nenhum órgão disponível"}</h1>
                <Link className="login-help" to="/ajuda">
                  Central de Ajuda
                </Link>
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
          </div>
        </main>
      </div>
    </div>
  );
}
