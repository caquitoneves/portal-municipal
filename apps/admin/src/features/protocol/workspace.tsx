import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  protocolActionSchema,
  protocolMaxFileBytes,
  protocolMedia,
  protocolStatusLabels,
  protocolMovementLabels,
  type AdminMembership,
  type ProtocolUpload,
} from "@portal/contracts";
import { ModuleHeader, ModuleLoading } from "../module-header.tsx";
import { adminApi, errorMessage } from "../../lib/api.ts";

const date = (value: string) => value.split("-").reverse().join("/");
const timestamp = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Bahia",
});

async function encodeFiles(data: FormData): Promise<ProtocolUpload[]> {
  const files: ProtocolUpload[] = [];
  for (const item of data.getAll("files")) {
    if (!(item instanceof File) || !item.size) continue;
    const type = protocolMedia.safeParse(item.type);
    if (!type.success || item.size > protocolMaxFileBytes || files.length >= 2) {
      throw new Error("Envie até dois PDFs ou imagens PNG, JPEG ou WebP, de até 320 KiB cada.");
    }
    let raw = "";
    for (const byte of new Uint8Array(await item.arrayBuffer())) raw += String.fromCharCode(byte);
    files.push({ name: item.name, mediaType: type.data, data: btoa(raw) });
  }
  return files;
}

export default function ProtocolWorkspace({ org }: { org: AdminMembership }) {
  const client = useQueryClient();
  const key = ["protocol", org.orgId] as const;
  const [sector, setSector] = useState("");
  const [id, setId] = useState("");
  const [mode, setMode] = useState<"forward" | "request" | "grant">("forward");
  const [message, setMessage] = useState("");
  const inbox = useQuery({ queryKey: key, queryFn: () => adminApi.protocolInbox(org.orgId) });
  const detail = useQuery({
    queryKey: [...key, id],
    enabled: !!id,
    queryFn: () => adminApi.protocolDetail(org.orgId, id),
  });
  const movement = useMutation({
    mutationFn: async (data: FormData) => {
      const parsed = protocolActionSchema.safeParse({
        revision: detail.data?.revision,
        action: mode,
        message: data.get("message"),
        files: await encodeFiles(data),
        ...(mode === "forward" ? { destination: data.get("destination") } : {}),
      });
      if (!parsed.success) throw new Error("Confira o despacho, os anexos e o setor de destino.");
      await adminApi.protocolAction(org.orgId, id, parsed.data);
    },
    onMutate: () => setMessage(""),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: key });
      setMessage("Movimentação registrada.");
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    movement.mutate(new FormData(form), { onSuccess: () => form.reset() });
  }
  function open(requestId: string) {
    setId(requestId);
    setMode("forward");
    setMessage("");
    movement.reset();
  }
  const error = inbox.error ?? detail.error ?? movement.error;
  const requests = inbox.data?.requests.filter((row) => !sector || row.sectorId === sector) ?? [];
  const current = detail.data;
  return (
    <section className="workspace module-workspace" aria-labelledby="protocol-title">
      <ModuleHeader
        id="protocol-title"
        title="Protocolo on-line"
        description="Consulte a fila por setor e acompanhe os requerimentos até o despacho final."
        demo="Demonstração. Use somente dados e documentos fictícios."
      />
      {error && (
        <p className="notice error" role="alert">
          {errorMessage(error)}
        </p>
      )}
      {message && (
        <p className="notice success" role="status">
          {message}
        </p>
      )}
      {inbox.isPending && <ModuleLoading>Carregando requerimentos…</ModuleLoading>}
      {inbox.data && !id && (
        <>
          <div className="field radar-field">
            <label htmlFor="protocol-sector">Setor da fila</label>
            <select
              id="protocol-sector"
              value={sector}
              onChange={(event) => setSector(event.target.value)}
            >
              <option value="">Todos os setores</option>
              {inbox.data.sectors.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </div>
          <section className="radar-section" aria-labelledby="protocol-inbox">
            <h2 id="protocol-inbox">Requerimentos</h2>
            {requests.length ? (
              <ul className="gestao-fila">
                {requests.map((row) => (
                  <li className="radar-item" key={row.id}>
                    <div className="gestao-requerimento">
                      <div>
                        <strong>{row.subject}</strong>
                        <p>
                          {row.sector} · {protocolStatusLabels[row.status]}
                        </p>
                        <p>Prazo de referência: {date(row.due)}</p>
                      </div>
                      <button
                        type="button"
                        className="botao secundario"
                        onClick={() => open(row.id)}
                      >
                        {row.protocol}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Nenhum requerimento nesta fila.</p>
            )}
          </section>
        </>
      )}
      {id && (
        <>
          <button type="button" className="botao texto" onClick={() => open("")}>
            Voltar à fila
          </button>
          {detail.isPending && <p role="status">Carregando requerimento…</p>}
          {current && (
            <article aria-labelledby="protocol-detail" key={id}>
              <h2 id="protocol-detail">{current.protocol}</h2>
              <p>
                {current.subject} · {protocolStatusLabels[current.status]}
              </p>
              <dl>
                <dt>Requerente</dt>
                <dd>{current.name}</dd>
                <dt>E-mail</dt>
                <dd>{current.email}</dd>
                <dt>Setor atual</dt>
                <dd>{current.sector}</dd>
                <dt>Prazo de referência</dt>
                <dd>{date(current.due)}</dd>
              </dl>
              <h3>Movimentações</h3>
              <ol>
                {current.history.map((event) => (
                  <li className="radar-item" key={event.id}>
                    <strong>{protocolMovementLabels[event.kind]}</strong> ·{" "}
                    {timestamp.format(new Date(event.at))} · {event.sector}
                    <p className="protocolo-texto">{event.message}</p>
                    {event.files.length > 0 && (
                      <ul>
                        {event.files.map((file, index) => (
                          <li key={index}>
                            <a
                              href={
                                "/api/admin/protocol/" + current.id + "/" + event.id + "/" + index
                              }
                            >
                              Baixar {file.name}
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
              {current.status === "open" && (
                <form className="radar-form" onSubmit={submit} key={current.revision}>
                  <h3>Registrar movimentação</h3>
                  <div className="field">
                    <label htmlFor="protocol-action">Ação</label>
                    <select
                      id="protocol-action"
                      value={mode}
                      onChange={(event) => setMode(event.target.value as typeof mode)}
                    >
                      <option value="forward">Encaminhar para outro setor</option>
                      <option value="request">Solicitar complementação</option>
                      <option value="grant">Concluir com deferimento</option>
                    </select>
                  </div>
                  {mode === "forward" && (
                    <div className="field">
                      <label htmlFor="protocol-next">Setor de destino</label>
                      <select id="protocol-next" name="destination" required defaultValue="">
                        <option value="">Selecione o setor</option>
                        {inbox.data?.sectors
                          .filter((item) => item.id !== current.sectorId)
                          .map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.title}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                  <div className="field">
                    <label htmlFor="protocol-message">
                      {mode === "grant" ? "Despacho final" : "Despacho ao cidadão"}
                    </label>
                    <textarea
                      id="protocol-message"
                      name="message"
                      required
                      minLength={5}
                      maxLength={5000}
                      rows={4}
                    />
                  </div>
                  {mode !== "request" && (
                    <div className="field">
                      <label htmlFor="protocol-attachments">Anexos da resposta (opcional)</label>
                      <input
                        id="protocol-attachments"
                        type="file"
                        name="files"
                        accept="application/pdf,image/png,image/jpeg,image/webp"
                        multiple
                      />
                      <small>Até dois arquivos de 320 KiB cada.</small>
                    </div>
                  )}
                  <button className="botao principal" disabled={movement.isPending}>
                    {mode === "grant"
                      ? "Deferir e concluir"
                      : mode === "request"
                        ? "Solicitar complementação"
                        : "Encaminhar requerimento"}
                  </button>
                </form>
              )}
            </article>
          )}
        </>
      )}
    </section>
  );
}
