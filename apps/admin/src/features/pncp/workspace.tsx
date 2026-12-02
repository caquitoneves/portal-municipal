import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  pncpFormSchema,
  pncpProfiles,
  pncpWarning,
  type AdminMembership,
  type PncpForm,
  type PncpRecord,
} from "@portal/contracts";
import { adminApi, errorMessage } from "../../lib/api.ts";

const stages = {
  draft: "Rascunho",
  validated: "Validado · pronto para envio",
  queued: "Enfileirado",
  simulated: "Simulação concluída · pronto para envio",
  sent: "Enviado",
  error: "Erro",
};
const defaultItem = {
  type: "M",
  description: "",
  quantity: "1",
  unit: "Unidade",
  estimate: "",
  judgment: 1,
} as const;

async function readPdf(entry: FormDataEntryValue | null) {
  if (!(entry instanceof File) || entry.size === 0) return undefined;
  if (entry.size > 320 * 1024) throw new Error("Cada PDF pode ter até 320 KiB.");
  let raw = "";
  for (const byte of new Uint8Array(await entry.arrayBuffer())) raw += String.fromCharCode(byte);
  return { name: entry.name, data: btoa(raw) };
}

function ProcessForm({
  existing,
  sources,
  busy,
  onSave,
  onCancel,
  issue,
}: {
  existing: PncpRecord | null;
  sources: Awaited<ReturnType<typeof adminApi.procurements>>["gazette"];
  busy: boolean;
  onSave: (value: PncpForm) => void;
  onCancel: () => void;
  issue: (msg: string) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const [modality, setModality] = useState(existing?.modality ?? "dispensa");
  const [subject, setSubject] = useState(existing?.subject ?? "");
  const [items, setItems] = useState(existing?.items ?? [defaultItem]);
  function change(index: number, next: Partial<PncpForm["items"][number]>) {
    setItems((old) => old.map((item, i) => (i === index ? { ...item, ...next } : item)));
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? "").trim();
    const timestamp = (name: string) =>
      value(name).length === 16 ? value(name) + ":00" : value(name);
    issue("");
    try {
      const parsed = pncpFormSchema.safeParse({
        cnpj: value("cnpj").toUpperCase(),
        buyingUnit: value("buyingUnit"),
        number: value("number"),
        year: Number(value("year")),
        process: value("process"),
        subject,
        modality,
        opening: timestamp("opening"),
        closing: timestamp("closing"),
        sourceId: value("source") || null,
        items,
        notice: await readPdf(fields.get("notice")),
        reference: await readPdf(fields.get("reference")),
      });
      if (!parsed.success) {
        issue("Confira o campo " + parsed.error.issues[0]?.path.join(".") + " e tente novamente.");
        return;
      }
      onSave(parsed.data);
    } catch (err) {
      issue(errorMessage(err));
    }
  }
  return (
    <form className="radar-form pncp-form" onSubmit={save}>
      <h2 ref={heading} tabIndex={-1}>
        {existing ? "Editar processo" : "Cadastrar processo"}
      </h2>
      <div className="field">
        <label htmlFor="pncp-source">Matéria publicada no Diário (opcional)</label>
        <select
          id="pncp-source"
          name="source"
          defaultValue={existing?.sourceId ?? ""}
          onChange={(event) => {
            const selected = sources.find((source) => source.id === event.target.value);
            if (selected)
              setSubject(
                (current) => current || (selected.title + "\n" + selected.body).slice(0, 5120),
              );
          }}
        >
          <option value="">Sem matéria vinculada</option>
          {sources.map((source) => (
            <option key={source.id} value={source.id}>
              {source.title} · {source.number}/{source.year}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="pncp-modality">Modalidade</label>
        <select
          id="pncp-modality"
          value={modality}
          onChange={(event) => setModality(event.target.value as typeof modality)}
        >
          {Object.entries(pncpProfiles).map(([id, profile]) => (
            <option key={id} value={id}>
              {profile.label}
            </option>
          ))}
        </select>
        <p>{pncpProfiles[modality].legal}</p>
      </div>
      <div className="field">
        <label htmlFor="pncp-cnpj">CNPJ fictício do órgão</label>
        <input
          id="pncp-cnpj"
          name="cnpj"
          maxLength={14}
          defaultValue={existing?.cnpj ?? "DEMODEMODEMO56"}
        />
      </div>
      <div className="field">
        <label htmlFor="pncp-unit">Código da unidade compradora</label>
        <input
          id="pncp-unit"
          name="buyingUnit"
          maxLength={20}
          defaultValue={existing?.buyingUnit}
        />
      </div>
      <div className="field">
        <label htmlFor="pncp-number">Número da contratação</label>
        <input id="pncp-number" name="number" maxLength={50} defaultValue={existing?.number} />
      </div>
      <div className="field">
        <label htmlFor="pncp-year">Ano da contratação</label>
        <input
          id="pncp-year"
          name="year"
          type="number"
          min="2021"
          max="2099"
          required
          defaultValue={existing?.year ?? new Date().getFullYear()}
        />
      </div>
      <div className="field">
        <label htmlFor="pncp-process">Número do processo</label>
        <input id="pncp-process" name="process" maxLength={50} defaultValue={existing?.process} />
      </div>
      <div className="field">
        <label htmlFor="pncp-subject">Objeto da contratação</label>
        <textarea
          id="pncp-subject"
          rows={3}
          maxLength={5120}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="pncp-opening">Abertura das propostas (horário de Brasília)</label>
        <input
          id="pncp-opening"
          type="datetime-local"
          name="opening"
          defaultValue={existing?.opening}
        />
      </div>
      <div className="field">
        <label htmlFor="pncp-closing">Encerramento das propostas (horário de Brasília)</label>
        <input
          id="pncp-closing"
          type="datetime-local"
          name="closing"
          defaultValue={existing?.closing}
        />
      </div>
      <fieldset>
        <legend>Itens da contratação</legend>
        {items.map((item, index) => (
          <fieldset className="pncp-item" key={index}>
            <legend>Item {index + 1}</legend>
            <div className="field">
              <label>
                Tipo{" "}
                <select
                  value={item.type}
                  onChange={(e) => change(index, { type: e.target.value as typeof item.type })}
                >
                  <option value="M">Material</option>
                  <option value="S">Serviço</option>
                </select>
              </label>
            </div>
            <div className="field">
              <label>
                Descrição{" "}
                <input
                  value={item.description}
                  maxLength={2048}
                  onChange={(e) => change(index, { description: e.target.value })}
                />
              </label>
            </div>
            <div className="field">
              <label>
                Quantidade{" "}
                <input
                  inputMode="decimal"
                  maxLength={18}
                  value={item.quantity}
                  onChange={(e) => change(index, { quantity: e.target.value.replace(",", ".") })}
                />
              </label>
            </div>
            <div className="field">
              <label>
                Unidade de medida{" "}
                <input
                  value={item.unit}
                  maxLength={30}
                  onChange={(e) => change(index, { unit: e.target.value })}
                />
              </label>
            </div>
            <div className="field">
              <label>
                Valor unitário estimado (R$){" "}
                <input
                  inputMode="decimal"
                  maxLength={18}
                  value={item.estimate}
                  onChange={(e) => change(index, { estimate: e.target.value.replace(",", ".") })}
                />
              </label>
            </div>
            <div className="field">
              <label>
                Critério de julgamento{" "}
                <select
                  value={item.judgment}
                  onChange={(e) => change(index, { judgment: e.target.value === "2" ? 2 : 1 })}
                >
                  <option value="1">Menor preço</option>
                  <option value="2">Maior desconto</option>
                </select>
              </label>
            </div>
            <button
              type="button"
              className="botao texto"
              onClick={() => setItems((all) => all.filter((_, i) => i !== index))}
            >
              Remover item {index + 1}
            </button>
          </fieldset>
        ))}
        <button
          className="botao texto"
          type="button"
          disabled={items.length >= 50}
          onClick={() => setItems((all) => [...all, defaultItem])}
        >
          Adicionar item
        </button>
      </fieldset>
      <div className="field">
        <label htmlFor="pncp-notice">
          {modality === "dispensa" ? "Aviso de Contratação Direta" : "Edital"} (PDF)
        </label>
        <input id="pncp-notice" name="notice" type="file" accept=".pdf,application/pdf" />
        {existing?.notice && <p>PDF atual: {existing.notice.name}</p>}
      </div>
      <div className="field">
        <label htmlFor="pncp-reference">Termo de Referência (PDF)</label>
        <input id="pncp-reference" name="reference" type="file" accept=".pdf,application/pdf" />
        {existing?.reference && <p>PDF atual: {existing.reference.name}</p>}
      </div>
      <p>Até 320 KiB por PDF na demonstração.</p>
      <button className="botao principal" disabled={busy}>
        Salvar rascunho
      </button>
      <button className="botao texto" type="button" onClick={onCancel}>
        Cancelar
      </button>
    </form>
  );
}

export default function PncpWorkspace({ org }: { org: AdminMembership }) {
  const client = useQueryClient();
  const key = ["pncp", org.orgId] as const;
  const list = useQuery({
    queryKey: key,
    queryFn: () => adminApi.procurements(org.orgId),
    refetchInterval: (q) =>
      q.state.data?.processes.some((process) => process.status === "queued") ? 1500 : false,
  });
  const [editing, setEditing] = useState<PncpRecord | "new" | null>(null);
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const mutation = useMutation({
    mutationFn: (action: () => Promise<void>) => action(),
    onMutate: () => {
      setMessage("");
      setProblem("");
    },
  });
  const editor = org.role === "editor" || org.role === "admin";
  const publisher = org.role === "publicador" || org.role === "admin";
  function refresh(text: string) {
    setMessage(text);
    return client.invalidateQueries({ queryKey: key });
  }

  return (
    <section className="workspace" aria-labelledby="pncp-title">
      <h1 id="pncp-title">Licitações e PNCP</h1>
      <p className="aviso demo">{pncpWarning}</p>
      {(problem || list.error || mutation.error) && (
        <p role="alert" className="notice error">
          {problem || errorMessage(list.error ?? mutation.error)}
        </p>
      )}
      {message && (
        <p className="notice success" role="status">
          {message}
        </p>
      )}
      {list.isPending && <p role="status">Carregando licitações…</p>}
      {list.data && (
        <>
          {editor && !editing && (
            <button className="botao principal" onClick={() => setEditing("new")}>
              Novo processo
            </button>
          )}
          {editing && (
            <ProcessForm
              key={editing === "new" ? "new" : editing.id}
              existing={editing === "new" ? null : editing}
              busy={mutation.isPending}
              sources={list.data.gazette}
              issue={setProblem}
              onCancel={() => setEditing(null)}
              onSave={(form) =>
                mutation.mutate(async () => {
                  await adminApi.procurementSave(
                    org.orgId,
                    form,
                    editing === "new" ? null : editing,
                  );
                  setEditing(null);
                  await refresh("Rascunho salvo.");
                })
              }
            />
          )}
          <section className="radar-section" aria-labelledby="pncp-processes">
            <h2 id="pncp-processes">Processos de contratação</h2>
            {list.data.processes.length === 0 && <p>Nenhum processo cadastrado.</p>}
            {list.data.processes.map((process) => (
              <details className="radar-item" key={process.id}>
                <summary>
                  <strong>{process.subject || "Processo sem objeto"}</strong>
                  <span>
                    {pncpProfiles[process.modality].label} · {process.number || "Sem número"}/
                    {process.year} · {stages[process.status]}
                  </span>
                </summary>
                <div className="radar-item-content">
                  {process.issues.length > 0 && (
                    <section aria-label="Pendências da validação">
                      <h3>Confira antes de enfileirar</h3>
                      <ul>
                        {process.issues.map((issue, index) => (
                          <li key={issue.field + index}>{issue.message}</li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {["draft", "validated", "error"].includes(process.status) && (
                    <>
                      {editor && (
                        <button className="botao texto" onClick={() => setEditing(process)}>
                          Editar processo
                        </button>
                      )}{" "}
                      <button
                        className="botao principal"
                        disabled={mutation.isPending}
                        onClick={() =>
                          mutation.mutate(async () => {
                            const result = await adminApi.procurementValidate(org.orgId, process);
                            await refresh(
                              result.issues.length
                                ? "Validação com pendências. Confira o relatório do processo."
                                : "Pacote validado e pronto para inspeção.",
                            );
                          })
                        }
                      >
                        Validar pacote
                      </button>
                    </>
                  )}
                  {process.package && (
                    <details className="radar-item">
                      <summary>Inspecionar pacote JSON</summary>
                      <pre className="pncp-json">{JSON.stringify(process.package, null, 2)}</pre>
                    </details>
                  )}
                  {publisher && process.status === "validated" && (
                    <button
                      className="botao principal"
                      disabled={mutation.isPending}
                      onClick={() =>
                        mutation.mutate(async () => {
                          await adminApi.procurementQueue(org.orgId, process);
                          await refresh("Pacote enfileirado para simulação.");
                        })
                      }
                    >
                      Enfileirar simulação
                    </button>
                  )}
                  {process.status === "queued" && (
                    <p role="status">Aguardando a fila de simulação.</p>
                  )}
                  {process.receipt && (
                    <section aria-label="Recibo de simulação">
                      <h3>Recibo de simulação local</h3>
                      <p>{process.receipt.code}</p>
                      <p>
                        Pacote pronto para envio ao PNCP. A simulação foi concluída sem transmissão
                        externa.
                      </p>
                    </section>
                  )}
                </div>
              </details>
            ))}
          </section>
        </>
      )}
    </section>
  );
}
