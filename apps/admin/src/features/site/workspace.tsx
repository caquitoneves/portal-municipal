import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useSearch } from "@tanstack/react-router";
import { Button } from "@portal/ui";
import type {
  AdminMembership,
  AdminSiteEntry,
  SiteAuditEvent,
  SiteCreate,
  SiteKind,
  SitePayload,
} from "@portal/contracts";
import { adminApi, errorMessage, isExpired, sessionKey, type Transition } from "../../lib/api.ts";
import { ContentEditor } from "./editor-field.tsx";
import { DraftForm } from "./draft-form.tsx";
import { displayDate, modules, serviceFields, states, unitFields } from "./fields.ts";
import { Icone } from "../../lib/icone.tsx";
import { useConfirmar } from "../../lib/confirmar.tsx";
import type { BuscaConteudo } from "../../router.tsx";
import {
  ordenarPorAtencao,
  paginar,
  podeEditar,
  podePublicar,
  proximaAcao,
  temPapelDePublicar,
} from "./acoes.ts";
import { Situacao } from "./status.tsx";

const actionLabels: Record<string, string> = {
  "site.create": "Criou rascunho",
  "site.edit": "Editou rascunho",
  "site.submit": "Enviou para revisão",
  "site.publish": "Publicou",
  "site.unpublish": "Retirou do ar",
};

function Preview({ payload }: { payload: SitePayload }) {
  if (payload.kind === "page" || payload.kind === "news")
    return (
      <div className="content-preview">
        {payload.kind === "news" && payload.category && (
          <p className="muted">Categoria: {payload.category}</p>
        )}
        {payload.kind === "news" && payload.image && (
          <figure>
            <img src={"/api/admin/site/media/" + payload.image.assetId} alt={payload.image.alt} />
          </figure>
        )}
        <ContentEditor readOnly initial={payload.body} />
      </div>
    );
  if (payload.kind === "menu")
    return payload.links.length ? (
      <ul className="menu-preview">
        {payload.links.map(({ label, href }, index) => (
          <li key={index}>
            <strong>{label}</strong>
            <span>{href}</span>
          </li>
        ))}
      </ul>
    ) : (
      <p className="muted">Nenhum link cadastrado.</p>
    );
  const definitions = payload.kind === "org-unit" ? unitFields : serviceFields;
  return (
    <dl className={payload.kind === "service" ? "values servico-dados" : "values"}>
      {definitions.map(({ name, label }) => (
        <div key={name}>
          <dt>{label}</dt>
          <dd>{(payload as unknown as Record<string, string>)[name]}</dd>
        </div>
      ))}
    </dl>
  );
}

function AuditEvent({ event }: { event: SiteAuditEvent }) {
  return (
    <li className="audit-event">
      <div>
        <strong>{actionLabels[event.action] ?? event.action}</strong>
        <time dateTime={event.occurredAt}>{displayDate.format(new Date(event.occurredAt))}</time>
      </div>
      <p>
        Evento {event.sequence} · Autor <code>{event.actorId}</code>
      </p>
      {event.before && (
        <p>
          Antes: {states[event.before.state]}, revisão {event.before.revision}, “
          {event.before.title}”
        </p>
      )}
      {event.after && (
        <p>
          Depois: {states[event.after.state]}, revisão {event.after.revision}, “{event.after.title}”
        </p>
      )}
      <details>
        <summary>Hashes do evento</summary>
        <p>
          Evento <code>{event.hash}</code>
        </p>
        {event.publishedHash && (
          <p>
            Conteúdo <code>{event.publishedHash}</code>
          </p>
        )}
      </details>
    </li>
  );
}

function History({
  orgId,
  id,
  view,
  onAuthError,
}: {
  orgId: string;
  id: string;
  view: "versions" | "audit";
  onAuthError: (error: unknown) => void;
}) {
  const versions = useQuery({
    queryKey: ["content", orgId, id, "versions"],
    enabled: view === "versions",
    queryFn: () =>
      adminApi.versions(orgId, id).catch((error) => {
        onAuthError(error);
        throw error;
      }),
  });
  const audit = useQuery({
    queryKey: ["content", orgId, id, "audit"],
    enabled: view === "audit",
    queryFn: () =>
      adminApi.audit(orgId, id).catch((error) => {
        onAuthError(error);
        throw error;
      }),
  });
  const result = view === "versions" ? versions : audit;
  if (result.isPending) return <p role="status">Carregando histórico…</p>;
  if (result.error)
    return (
      <p className="notice error" role="alert">
        {errorMessage(result.error)}
      </p>
    );
  if (view === "versions")
    return versions.data?.length ? (
      <ol className="timeline">
        {versions.data.map((version) => (
          <li className="audit-event" key={version.version}>
            <div>
              <strong>Versão {version.version}</strong>
              <time dateTime={version.publishedAt}>
                {displayDate.format(new Date(version.publishedAt))}
              </time>
            </div>
            <details>
              <summary>{version.payload.title}</summary>
              <Preview payload={version.payload} />
            </details>
          </li>
        ))}
      </ol>
    ) : (
      <p className="muted">Nenhuma versão publicada.</p>
    );
  return audit.data?.length ? (
    <ol className="timeline">
      {audit.data.map((event) => (
        <AuditEvent key={event.sequence} event={event} />
      ))}
    </ol>
  ) : (
    <p className="muted">Nenhum evento registrado.</p>
  );
}

type Mode = "list" | "create" | "detail" | "edit" | "versions" | "audit";
type Operation =
  { input: SiteCreate; original?: AdminSiteEntry } | { action: Transition; entry: AdminSiteEntry };
type Filtro = "" | "draft" | "review" | "published";

const filtros: { valor: Filtro; rotulo: string }[] = [
  { valor: "", rotulo: "Todas" },
  { valor: "draft", rotulo: "Rascunhos" },
  { valor: "review", rotulo: "Em revisão" },
  { valor: "published", rotulo: "No site" },
];

export default function Workspace({
  org,
  kind,
  userId,
}: {
  org: AdminMembership;
  kind: SiteKind;
  userId: string;
}) {
  const busca = useSearch({ strict: false }) as BuscaConteudo;
  const [mode, setMode] = useState<Mode>(busca.item ? "detail" : busca.novo ? "create" : "list");
  const [selected, setSelected] = useState<string | undefined>(busca.item);
  const title = useRef<HTMLHeadingElement>(null);
  const focusTitle = useRef(false);
  useEffect(() => {
    if (!focusTitle.current) return;
    focusTitle.current = false;
    title.current?.focus();
  }, [mode]);
  const [editing, setEditing] = useState<AdminSiteEntry>();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filtro>("");
  const [pagina, setPagina] = useState(1);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const client = useQueryClient();
  const { confirmar, elemento: dialogoConfirmacao } = useConfirmar();
  const roles = org.roles ?? [org.role];
  const canEdit = podeEditar(roles);
  const module = modules.find((item) => item.kind === kind)!;
  const key = ["content", org.orgId, kind] as const;
  const onAuthError = (error: unknown) => {
    if (isExpired(error)) void client.invalidateQueries({ queryKey: sessionKey });
  };
  const collection = useQuery({
    queryKey: key,
    queryFn: () =>
      adminApi.list(org.orgId, kind).catch((error) => {
        onAuthError(error);
        throw error;
      }),
  });
  const entries = collection.data ?? [];
  const current = entries.find((entry) => entry.id === selected);
  const mutation = useMutation({
    mutationFn: (operation: Operation) => {
      if ("action" in operation)
        return adminApi.transition(
          org.orgId,
          operation.entry.id,
          operation.action,
          operation.entry.revision,
        );
      if (operation.original)
        return adminApi.edit(org.orgId, operation.original.id, {
          revision: operation.original.revision,
          payload: operation.input.payload,
        });
      return adminApi.create(org.orgId, operation.input);
    },
    onSuccess: (entry, operation) => {
      client.setQueryData<AdminSiteEntry[]>(key, (previous) =>
        [...(previous ?? []).filter((item) => item.id !== entry.id), entry].sort((a, b) =>
          a.slug.localeCompare(b.slug),
        ),
      );
      void client.invalidateQueries({ queryKey: ["content", org.orgId, entry.id] });
      void client.invalidateQueries({ queryKey: key });
      setSelected(entry.id);
      if (!("action" in operation)) focusTitle.current = true;
      setMode("detail");
      setFeedback(
        "action" in operation
          ? {
              submit: "Enviado para revisão. Agora uma pessoa com papel de publicador aprova.",
              publish: "Publicado no site.",
              unpublish: "Retirado do site. O rascunho e o histórico continuam guardados.",
            }[operation.action]
          : "Rascunho salvo. Ninguém vê no site até ser publicado.",
      );
    },
    onError: (error) => {
      onAuthError(error);
      void client.invalidateQueries({ queryKey: key });
    },
  });

  function open(nextMode: Mode, id?: string) {
    if (["list", "create", "edit"].includes(mode) || ["list", "edit"].includes(nextMode)) {
      focusTitle.current = nextMode !== mode;
    }
    setFeedback("");
    setError("");
    setSelected(id);
    setMode(nextMode);
  }

  async function transition(action: Transition, entry: AdminSiteEntry) {
    if (action === "publish") {
      const ok = await confirmar({
        titulo: "Publicar no site?",
        texto: "“" + entry.payload.title + "” vai aparecer no site para todas as pessoas.",
        confirmar: "Publicar no site",
      });
      if (!ok) return;
    }
    if (action === "unpublish") {
      const ok = await confirmar({
        titulo: "Tirar do site?",
        texto:
          "“" +
          entry.payload.title +
          "” deixa de aparecer no site. O rascunho e o histórico continuam guardados.",
        confirmar: "Tirar do site",
        perigo: true,
      });
      if (!ok) return;
    }
    setFeedback("");
    setError("");
    try {
      await mutation.mutateAsync({ action, entry });
    } catch (failure) {
      setError(errorMessage(failure));
    }
  }

  function seguir(entry: AdminSiteEntry) {
    const acao = proximaAcao(entry, roles, userId);
    if (acao.tipo === "continuar") {
      setEditing(entry);
      open("edit", entry.id);
    } else open("detail", entry.id);
  }

  // Contagens das abas calculadas sobre a mesma lista mostrada (busca aplicada).
  const pesquisados = entries.filter((entry) =>
    entry.payload.title
      .toLocaleLowerCase("pt-BR")
      .includes(query.trim().toLocaleLowerCase("pt-BR")),
  );
  const contagem = (valor: Filtro) =>
    valor ? pesquisados.filter((entry) => entry.state === valor).length : pesquisados.length;
  const matching = ordenarPorAtencao(
    pesquisados.filter((entry) => !filter || entry.state === filter),
  );
  const paginaAtual = paginar(matching, pagina);

  return (
    <section
      aria-labelledby="workspace-title"
      className="workspace module-workspace conteudo-workspace"
    >
      {dialogoConfirmacao}
      {mode !== "list" && (
        <nav className="conteudo-caminho" aria-label="Caminho do conteúdo">
          <span>Conteúdo do site</span>
          <span aria-hidden="true">/</span>
          <button type="button" onClick={() => open("list")}>
            {module.label}
          </button>
        </nav>
      )}
      <header className="conteudo-cabecalho">
        <div className="conteudo-titulo">
          <h1 id="workspace-title" ref={title} tabIndex={-1}>
            {mode === "create"
              ? module.createLabel
              : mode === "edit" && current
                ? "Editar: " + current.payload.title
                : (current?.payload.title ?? module.label)}
          </h1>
          {mode === "list" && <p>{module.description}</p>}
          {current && mode !== "list" && mode !== "create" && (
            <div className="entry-meta">
              <Situacao state={current.state} />
              {current.publishedAt && (
                <span>
                  {current.state === "published" ? "Publicado em " : "Versão no site desde "}
                  <time dateTime={current.publishedAt}>
                    {displayDate.format(new Date(current.publishedAt))}
                  </time>
                </span>
              )}
            </div>
          )}
        </div>
        {mode === "list" && canEdit && (
          <button type="button" className="botao principal" onClick={() => open("create")}>
            <Icone nome="plus" />
            {module.createLabel}
          </button>
        )}
        {mode === "detail" && current && (
          <div className="conteudo-acoes">
            {canEdit && (
              <button
                type="button"
                className={"botao " + (current.state === "published" ? "principal" : "secundario")}
                disabled={mutation.isPending}
                onClick={() => {
                  setEditing(current);
                  open("edit", current.id);
                }}
              >
                <Icone nome="pencil-simple" /> Editar
              </button>
            )}
            {canEdit && current.state === "draft" && (
              <button
                type="button"
                className="botao principal"
                disabled={mutation.isPending}
                onClick={() => void transition("submit", current)}
              >
                Enviar para revisão
              </button>
            )}
            {podePublicar(current, roles, userId) && (
              <button
                type="button"
                className="botao principal"
                disabled={mutation.isPending}
                onClick={() => void transition("publish", current)}
              >
                Publicar no site
              </button>
            )}
          </div>
        )}
      </header>
      {feedback && (
        <p className="notice success" role="status">
          {feedback}
        </p>
      )}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {collection.isPending && <p role="status">Carregando…</p>}
      {collection.error && (
        <div className="notice error" role="alert">
          {errorMessage(collection.error)}
          <Button type="button" variant="outline" onClick={() => void collection.refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {mode === "list" && collection.data && (
        <div className="lista-conteudo">
          <div className="filtros">
            <div className="abas-situacao" role="group" aria-label="Filtrar por situação">
              {filtros.map(({ valor, rotulo }) => (
                <button
                  type="button"
                  key={valor || "todas"}
                  aria-pressed={filter === valor}
                  onClick={() => {
                    setFilter(valor);
                    setPagina(1);
                  }}
                >
                  {rotulo} <b>{contagem(valor)}</b>
                </button>
              ))}
            </div>
            <label className="busca-lista">
              <Icone nome="magnifying-glass" />
              <span className="sr-only">Buscar pelo título</span>
              <input
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPagina(1);
                }}
                placeholder="Buscar pelo título"
              />
            </label>
          </div>
          {paginaAtual.itens.length ? (
            <table className="tabela tabela-conteudo">
              <caption className="sr-only">
                {module.label}: {matching.length} itens, em revisão primeiro
              </caption>
              <thead>
                <tr>
                  <th scope="col">Título</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Publicação</th>
                  <th scope="col">
                    <span className="sr-only">Ação</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {paginaAtual.itens.map((entry) => {
                  const acao = proximaAcao(entry, roles, userId);
                  return (
                    <tr key={entry.id}>
                      <th scope="row">
                        <button
                          type="button"
                          className="link-titulo"
                          onClick={() => open("detail", entry.id)}
                        >
                          {entry.payload.title}
                        </button>
                      </th>
                      <td>
                        <Situacao state={entry.state} />
                      </td>
                      <td className="data">
                        {entry.publishedAt
                          ? displayDate.format(new Date(entry.publishedAt))
                          : "Não publicado"}
                      </td>
                      <td className="acao">
                        {acao.tipo === "ver" ? (
                          <button
                            type="button"
                            className="botao secundario conteudo-ver"
                            aria-label={"Ver " + entry.payload.title}
                            title="Ver detalhes"
                            onClick={() => open("detail", entry.id)}
                          >
                            <Icone nome="eye" />
                          </button>
                        ) : acao.tipo === "aguardando" ? (
                          <span className="aguardando">{acao.rotulo}</span>
                        ) : (
                          <button
                            type="button"
                            className={
                              "botao pequeno " + (acao.tipo === "revisar" ? "principal" : "texto")
                            }
                            onClick={() => seguir(entry)}
                          >
                            {acao.rotulo}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="vazio">Nenhum conteúdo encontrado.</p>
          )}
          {paginaAtual.total > 1 && (
            <nav className="paginacao" aria-label="Páginas da lista">
              <button
                type="button"
                className="botao secundario pequeno"
                disabled={paginaAtual.atual === 1}
                onClick={() => setPagina(paginaAtual.atual - 1)}
              >
                Anterior
              </button>
              <span aria-live="polite">
                Página {paginaAtual.atual} de {paginaAtual.total}
              </span>
              <button
                type="button"
                className="botao secundario pequeno"
                disabled={paginaAtual.atual === paginaAtual.total}
                onClick={() => setPagina(paginaAtual.atual + 1)}
              >
                Próxima
              </button>
            </nav>
          )}
        </div>
      )}
      {(mode === "create" || (mode === "edit" && editing)) && (
        <DraftForm
          kind={kind}
          entry={mode === "edit" ? editing : undefined}
          entries={entries}
          orgId={org.orgId}
          pending={mutation.isPending}
          onAuthError={onAuthError}
          onCancel={() =>
            open(mode === "edit" ? "detail" : "list", mode === "edit" ? selected : undefined)
          }
          onSave={async (input) => {
            await mutation.mutateAsync({
              input,
              original: mode === "edit" ? editing : undefined,
            });
          }}
        />
      )}
      {current && mode !== "list" && mode !== "edit" && mode !== "create" && (
        <div className="detalhe">
          <nav className="entry-tabs" aria-label="Detalhes do conteúdo">
            <button
              type="button"
              aria-current={mode === "detail" ? "page" : undefined}
              onClick={() => open("detail", current.id)}
            >
              Conteúdo
            </button>
            <button
              type="button"
              aria-current={mode === "versions" ? "page" : undefined}
              onClick={() => open("versions", current.id)}
            >
              Versões
            </button>
            {(roles.includes("admin") || roles.includes("implantacao")) && (
              <button
                type="button"
                aria-current={mode === "audit" ? "page" : undefined}
                onClick={() => open("audit", current.id)}
              >
                Auditoria
              </button>
            )}
          </nav>
          {mode === "detail" && (
            <>
              <Preview key={current.id + ":" + current.revision} payload={current.payload} />
              <div className="action-row">
                {current.state === "review" && !podePublicar(current, roles, userId) && (
                  <p className="aguardando">
                    Aguardando publicador: outra pessoa com papel de publicador precisa aprovar.
                  </p>
                )}
                {temPapelDePublicar(roles) && current.publishedAt && (
                  <button
                    type="button"
                    className="botao perigo"
                    disabled={mutation.isPending}
                    onClick={() => void transition("unpublish", current)}
                  >
                    Tirar do site
                  </button>
                )}
              </div>
            </>
          )}
          {(mode === "versions" || mode === "audit") && (
            <History orgId={org.orgId} id={current.id} view={mode} onAuthError={onAuthError} />
          )}
        </div>
      )}
    </section>
  );
}
