import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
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

const actionLabels: Record<string, string> = {
  "site.create": "Criou rascunho",
  "site.edit": "Editou rascunho",
  "site.submit": "Enviou para revisão",
  "site.publish": "Publicou",
  "site.unpublish": "Retirou do ar",
};

function Status({ entry }: { entry: AdminSiteEntry }) {
  return <span className={"badge badge-" + entry.state}>{states[entry.state]}</span>;
}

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
    <dl className="values">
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

export default function Workspace({ org, kind }: { org: AdminMembership; kind: SiteKind }) {
  const [mode, setMode] = useState<Mode>("list");
  const [selected, setSelected] = useState<string>();
  const [editing, setEditing] = useState<AdminSiteEntry>();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const client = useQueryClient();
  const canEdit = org.role === "admin" || org.role === "editor";
  const canPublish = org.role === "admin" || org.role === "publicador";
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
      setMode("detail");
      setFeedback(
        "action" in operation
          ? {
              submit: "Conteúdo enviado para revisão.",
              publish: "Conteúdo publicado.",
              unpublish: "Conteúdo retirado do ar.",
            }[operation.action]
          : "Rascunho salvo.",
      );
    },
    onError: (error) => {
      onAuthError(error);
      void client.invalidateQueries({ queryKey: key });
    },
  });

  function open(mode: Mode, id?: string) {
    setFeedback("");
    setError("");
    setSelected(id);
    setMode(mode);
  }

  async function transition(action: Transition, entry: AdminSiteEntry) {
    if (
      action === "unpublish" &&
      !window.confirm("Retirar este conteúdo do ar? O rascunho e o histórico serão preservados.")
    )
      return;
    setFeedback("");
    setError("");
    try {
      await mutation.mutateAsync({ action, entry });
    } catch (failure) {
      setError(errorMessage(failure));
    }
  }

  const matching = entries.filter(
    (entry) =>
      (!filter || entry.state === filter) &&
      entry.payload.title
        .toLocaleLowerCase("pt-BR")
        .includes(query.trim().toLocaleLowerCase("pt-BR")),
  );

  return (
    <section aria-labelledby="workspace-title" className="workspace">
      <div className="workspace-heading">
        <div>
          {mode !== "list" && (
            <button type="button" className="back" onClick={() => open("list")}>
              ← Voltar à lista
            </button>
          )}
          <h1 id="workspace-title">
            {mode === "create"
              ? "Criar " + module.singular
              : (current?.payload.title ?? module.label)}
          </h1>
          {mode === "list" && <p>{module.description}</p>}
        </div>
        {mode === "list" && canEdit && (
          <Button type="button" onClick={() => open("create")}>
            Criar {module.singular}
          </Button>
        )}
      </div>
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
      {collection.isPending && <p role="status">Carregando conteúdo…</p>}
      {collection.error && (
        <div className="notice error" role="alert">
          {errorMessage(collection.error)}
          <Button type="button" variant="outline" onClick={() => void collection.refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {mode === "list" && collection.data && (
        <div className="panel">
          <div className="filters">
            <div className="field">
              <label htmlFor="content-search">Buscar por título</label>
              <input
                id="content-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={"Buscar em " + module.label.toLocaleLowerCase("pt-BR")}
              />
            </div>
            <div className="field">
              <label htmlFor="content-filter">Situação</label>
              <select
                id="content-filter"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              >
                <option value="">Todas</option>
                {Object.entries(states).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {matching.length ? (
            <div className="table-area">
              <table className="content-table">
                <thead>
                  <tr>
                    <th scope="col">Título</th>
                    <th scope="col">Situação</th>
                    <th scope="col">Publicação</th>
                  </tr>
                </thead>
                <tbody>
                  {matching.map((entry) => (
                    <tr key={entry.id}>
                      <th scope="row">
                        <button type="button" onClick={() => open("detail", entry.id)}>
                          {entry.payload.title}
                        </button>
                        <span>{entry.slug}</span>
                      </th>
                      <td>
                        <Status entry={entry} />
                      </td>
                      <td>
                        {entry.publishedAt ? (
                          <time dateTime={entry.publishedAt}>
                            {displayDate.format(new Date(entry.publishedAt))}
                          </time>
                        ) : (
                          "Fora do ar"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty">Nenhum conteúdo encontrado.</p>
          )}
        </div>
      )}
      {(mode === "create" || (mode === "edit" && editing)) && (
        <div className="panel padded">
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
        </div>
      )}
      {current && mode !== "list" && mode !== "edit" && mode !== "create" && (
        <div className="panel padded">
          <div className="entry-meta">
            <Status entry={current} />
            <span>Revisão {current.revision}</span>
            {current.publishedAt && (
              <span>Publicado em {displayDate.format(new Date(current.publishedAt))}</span>
            )}
          </div>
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
            {org.role === "admin" && (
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
                {canEdit && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={mutation.isPending}
                    onClick={() => {
                      setEditing(current);
                      open("edit", current.id);
                    }}
                  >
                    Editar rascunho
                  </Button>
                )}
                {canEdit && current.state === "draft" && (
                  <Button
                    type="button"
                    disabled={mutation.isPending}
                    onClick={() => void transition("submit", current)}
                  >
                    Enviar para revisão
                  </Button>
                )}
                {canPublish && current.state === "review" && (
                  <Button
                    type="button"
                    disabled={mutation.isPending}
                    onClick={() => void transition("publish", current)}
                  >
                    Publicar
                  </Button>
                )}
                {canPublish && current.publishedAt && (
                  <Button
                    type="button"
                    variant="outline"
                    className="danger-button"
                    disabled={mutation.isPending}
                    onClick={() => void transition("unpublish", current)}
                  >
                    Retirar do ar
                  </Button>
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
