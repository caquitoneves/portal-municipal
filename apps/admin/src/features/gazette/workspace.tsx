import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  gazetteActInputSchema,
  gazetteKinds,
  gazetteWarning,
  type AdminMembership,
  type GazetteActInput,
  type GazettePreview,
  type GazetteAct,
} from "@portal/contracts";
import { ModuleHeader, ModuleLoading } from "../module-header.tsx";
import { adminApi, errorMessage } from "../../lib/api.ts";

const states = { draft: "Rascunho", submitted: "Em revisão", approved: "Aprovada" };
const editionName = ({ year, number }: { year: number; number: number }) =>
  "Edição nº " + String(number).padStart(3, "0") + "/" + year;
const state = (act: GazetteAct) => (act.used ? "Vinculada a uma edição" : states[act.state]);

export default function GazetteWorkspace({ org }: { org: AdminMembership }) {
  const client = useQueryClient();
  const key = ["gazette", org.orgId] as const;
  const [editing, setEditing] = useState<GazetteAct | null>(null);
  const [create, setCreate] = useState(false);
  const [kind, setKind] = useState<GazetteActInput["kind"]>("law");
  const [chosen, setChosen] = useState<string[]>([]);
  const [preview, setPreview] = useState<GazettePreview | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");
  const roles = org.roles ?? [org.role];
  const editor = roles.includes("editor") || roles.includes("admin");
  const reviewer = roles.includes("publicador") || roles.includes("admin");
  const closer = roles.includes("diario_responsavel") || roles.includes("admin");
  const data = useQuery({
    queryKey: key,
    queryFn: () => adminApi.gazette(org.orgId),
    refetchInterval: (query) => (query.state.data?.pending ? 1800 : false),
  });
  function refresh(text: string) {
    setMessage(text);
    return client.invalidateQueries({ queryKey: key });
  }
  const action = useMutation({
    mutationFn: (task: () => Promise<unknown>) => task(),
    onMutate: () => {
      setMessage("");
      setFormError("");
    },
  });
  const busy = action.isPending;
  const current = data.data;
  const available = current?.acts.filter((act) => act.state === "approved" && !act.used) ?? [];
  const active = chosen.filter((id) => available.some((act) => act.id === id));

  function openForm(act: GazetteAct | null) {
    setEditing(act);
    setKind(act?.kind ?? "law");
    setCreate(true);
    setFormError("");
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget);
    const parsed = gazetteActInputSchema.safeParse({
      kind,
      department: value.get("department"),
      title: value.get("title"),
      body: value.get("body"),
      correctionOf: value.get("correctionOf") || null,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Confira os campos da matéria.");
      return;
    }
    action.mutate(async () => {
      await adminApi.gazetteSave(org.orgId, parsed.data, editing);
      setCreate(false);
      setEditing(null);
      await refresh("Rascunho salvo.");
    });
  }

  return (
    <section className="workspace module-workspace" aria-labelledby="gazette-title">
      <ModuleHeader
        id="gazette-title"
        title="Diário Oficial Eletrônico"
        description="Prepare matérias, confira a edição e acompanhe a publicação."
        demo={gazetteWarning}
      />
      {message && (
        <p className="notice success" role="status">
          {message}
        </p>
      )}
      {(formError || action.error || data.error) && (
        <p className="notice error" role="alert">
          {formError || errorMessage(action.error ?? data.error)}
        </p>
      )}
      {data.isPending && <ModuleLoading>Carregando Diário…</ModuleLoading>}
      {current && (
        <>
          <section className="radar-section" aria-labelledby="gazette-acts">
            <div className="gestao-secao-cabecalho">
              <h2 id="gazette-acts">Matérias por setor</h2>
              {editor && !create && (
                <button type="button" className="botao principal" onClick={() => openForm(null)}>
                  Nova matéria
                </button>
              )}
            </div>
            {create && (
              <form className="radar-form" key={editing?.id ?? "new"} onSubmit={save}>
                <h3>{editing ? "Editar matéria" : "Cadastrar matéria"}</h3>
                <div className="field">
                  <label htmlFor="gazette-kind">Tipo de ato</label>
                  <select
                    id="gazette-kind"
                    value={kind}
                    onChange={(event) => setKind(event.target.value as typeof kind)}
                  >
                    {Object.entries(gazetteKinds).map(([id, label]) => (
                      <option
                        key={id}
                        value={id}
                        disabled={id === "errata" && current.published.length === 0}
                      >
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                {kind === "errata" && (
                  <div className="field">
                    <label htmlFor="gazette-original">Edição original</label>
                    <select
                      id="gazette-original"
                      name="correctionOf"
                      required
                      defaultValue={editing?.correctionOf ?? ""}
                    >
                      <option value="">Selecione uma edição</option>
                      {current.published.map((edition) => (
                        <option key={edition.id} value={edition.id}>
                          {editionName(edition)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="field">
                  <label htmlFor="gazette-department">Secretaria ou setor</label>
                  <input
                    id="gazette-department"
                    name="department"
                    minLength={2}
                    maxLength={160}
                    required
                    defaultValue={editing?.department}
                  />
                </div>
                <div className="field">
                  <label htmlFor="gazette-subject">Título</label>
                  <input
                    id="gazette-subject"
                    name="title"
                    minLength={3}
                    maxLength={220}
                    required
                    defaultValue={editing?.title}
                  />
                </div>
                <div className="field">
                  <label htmlFor="gazette-body">Texto da matéria</label>
                  <textarea
                    id="gazette-body"
                    name="body"
                    rows={7}
                    minLength={3}
                    maxLength={16000}
                    required
                    defaultValue={editing?.body}
                  />
                </div>
                <button className="botao principal" disabled={busy}>
                  Salvar rascunho
                </button>
                <button type="button" className="botao texto" onClick={() => setCreate(false)}>
                  Cancelar cadastro
                </button>
              </form>
            )}
            {current.acts.length === 0 && <p>Nenhuma matéria cadastrada.</p>}
            {current.acts.map((act) => (
              <details className="radar-item" key={act.id}>
                <summary>
                  <strong>{act.title}</strong>
                  <span>
                    {gazetteKinds[act.kind]} · {act.department} · {state(act)}
                  </span>
                </summary>
                <div className="radar-item-content">
                  <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{act.body}</p>
                  {act.correctionOf && (
                    <p>
                      Errata de{" "}
                      {current.published.find((edition) => edition.id === act.correctionOf)
                        ? editionName(
                            current.published.find((edition) => edition.id === act.correctionOf)!,
                          )
                        : "edição publicada"}
                    </p>
                  )}
                  {editor && act.state === "draft" && (
                    <>
                      <button className="botao texto" type="button" onClick={() => openForm(act)}>
                        Editar rascunho
                      </button>{" "}
                      <button
                        className="botao principal"
                        disabled={busy}
                        onClick={() =>
                          action.mutate(async () => {
                            await adminApi.gazetteAction(org.orgId, act, "submit");
                            await refresh("Matéria enviada à revisão.");
                          })
                        }
                      >
                        Enviar à revisão
                      </button>
                    </>
                  )}
                  {reviewer && act.state === "submitted" && (
                    <button
                      className="botao principal"
                      disabled={busy}
                      onClick={() =>
                        action.mutate(async () => {
                          await adminApi.gazetteAction(org.orgId, act, "approve");
                          await refresh("Matéria aprovada.");
                        })
                      }
                    >
                      Aprovar matéria
                    </button>
                  )}
                </div>
              </details>
            ))}
          </section>
          {closer && (
            <section className="radar-section" aria-labelledby="gazette-assembly">
              <h2 id="gazette-assembly">Montar edição</h2>
              {current.pending ? (
                <>
                  <p role="status">{editionName(current.pending)} aguardando geração do PDF.</p>
                  <button
                    className="botao texto"
                    disabled={busy}
                    onClick={() =>
                      action.mutate(async () => {
                        await adminApi.gazetteRetry(org.orgId);
                        await refresh("Geração enfileirada novamente.");
                      })
                    }
                  >
                    Reenfileirar geração
                  </button>
                </>
              ) : (
                <>
                  {available.length > 0 ? (
                    <fieldset>
                      <legend>Matérias aprovadas, na ordem em que forem selecionadas</legend>
                      {available.map((act) => (
                        <div key={act.id} className="radar-simulate-item">
                          <label>
                            <input
                              type="checkbox"
                              checked={active.includes(act.id)}
                              onChange={(event) => {
                                setChosen(
                                  event.target.checked
                                    ? [...active, act.id]
                                    : active.filter((id) => id !== act.id),
                                );
                                setPreview(null);
                                setConfirm(false);
                              }}
                            />
                            {act.title}
                          </label>
                        </div>
                      ))}
                    </fieldset>
                  ) : (
                    <p>Nenhuma matéria aprovada disponível.</p>
                  )}
                  {available.length > 0 && (
                    <button
                      className="botao principal"
                      disabled={busy || active.length === 0}
                      onClick={() =>
                        action.mutate(async () => {
                          setPreview(await adminApi.gazettePreview(org.orgId, active));
                          setConfirm(false);
                        })
                      }
                    >
                      Gerar prévia
                    </button>
                  )}
                  {preview && (
                    <article className="radar-simulator" aria-label="Prévia da edição">
                      <h3>Prévia · {editionName(preview.edition)}</h3>
                      <p>
                        {preview.edition.organization} ·{" "}
                        {preview.edition.date.split("-").reverse().join("/")}
                      </p>
                      {preview.edition.acts.map((act) => (
                        <section key={act.id}>
                          <h4>{act.title}</h4>
                          <p>
                            {gazetteKinds[act.kind]} · {act.department}
                          </p>
                          <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                            {act.body}
                          </p>
                        </section>
                      ))}
                      <p>
                        Depois do fechamento, qualquer correção deverá sair em uma errata publicada
                        em outra edição.
                      </p>
                      <div className="radar-simulate-item">
                        <label>
                          <input
                            type="checkbox"
                            checked={confirm}
                            onChange={(event) => setConfirm(event.target.checked)}
                          />
                          Confirmo o fechamento irreversível desta edição
                        </label>
                      </div>
                      <button
                        className="botao principal"
                        disabled={busy || !confirm}
                        onClick={() =>
                          action.mutate(async () => {
                            await adminApi.gazettePublish(org.orgId, active, preview.previewHash);
                            setChosen([]);
                            setPreview(null);
                            setConfirm(false);
                            await refresh("Edição encaminhada ao worker do Diário.");
                          })
                        }
                      >
                        Fechar e publicar edição
                      </button>
                    </article>
                  )}
                </>
              )}
            </section>
          )}
          <section className="radar-section" aria-labelledby="gazette-published">
            <h2 id="gazette-published">Edições publicadas</h2>
            {current.published.length ? (
              <ul>
                {current.published.map((edition) => (
                  <li key={edition.id}>{editionName(edition)}</li>
                ))}
              </ul>
            ) : (
              <p>Nenhuma edição publicada.</p>
            )}
          </section>
        </>
      )}
    </section>
  );
}
