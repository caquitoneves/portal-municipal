import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import type { AdminMembership, SicAction, SicDetail } from "@portal/contracts";
import { ModuleHeader, ModuleLoading } from "../module-header.tsx";
import { adminApi, errorMessage } from "../../lib/api.ts";

const labels = {
  open: "Em atendimento",
  answered: "Respondido",
  closed: "Finalizado",
  appeal: "Recurso em análise",
};
const events = {
  request: "Pedido recebido",
  extend: "Prazo prorrogado",
  answer: "Resposta registrada",
  close: "Pedido finalizado",
  appeal: "Recurso recebido",
  decide: "Recurso decidido",
};
const date = (day: string) => day.split("-").reverse().join("/");
const when = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Bahia" });
function remaining(days: number | null) {
  if (days === null) return "—";
  if (days < 0) return String(-days) + " dia(s) em atraso";
  return days === 0 ? "Vence hoje" : String(days) + " dia(s)";
}

function ActionForm({
  kind,
  pending,
  submit,
}: {
  kind: "extend" | "answer" | "decide";
  pending: boolean;
  submit: (command: SicAction) => void;
}) {
  const field =
    kind === "extend"
      ? "Justificativa da prorrogação"
      : kind === "decide"
        ? "Decisão fundamentada"
        : "Resposta ou motivo da negativa";
  const title =
    kind === "extend"
      ? "Prorrogar por 10 dias"
      : kind === "decide"
        ? "Decidir recurso"
        : "Registrar resposta";
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = String(data.get("text"));
    if (kind === "extend") submit({ action: kind, text });
    else
      submit({
        action: kind,
        text,
        outcome: data.get("outcome") === "denied" ? "denied" : "granted",
      });
  }

  return (
    <form className="formulario" onSubmit={send}>
      <div className="field">
        <label htmlFor={"sic-" + kind}>{field}</label>
        <textarea
          id={"sic-" + kind}
          name="text"
          rows={4}
          minLength={10}
          maxLength={5000}
          required
        />
      </div>
      {kind !== "extend" && (
        <div className="field">
          <label htmlFor={"sic-outcome-" + kind}>Resultado</label>
          <select id={"sic-outcome-" + kind} name="outcome">
            <option value="granted">Atendido</option>
            <option value="denied">Negado</option>
          </select>
        </div>
      )}
      <button type="submit" className="botao principal" disabled={pending}>
        {title}
      </button>
    </form>
  );
}

function Detail({
  pedido,
  pending,
  submit,
}: {
  pedido: SicDetail;
  pending: boolean;
  submit: (command: SicAction) => void;
}) {
  return (
    <>
      <h2>Pedido {pedido.protocol}</h2>
      <dl>
        <dt>Solicitante</dt>
        <dd>
          {pedido.name} · {pedido.email}
        </dd>
        <dt>Descrição</dt>
        <dd style={{ whiteSpace: "pre-wrap" }}>{pedido.description}</dd>
        <dt>Prazo</dt>
        <dd>
          {date(pedido.appealDeadline ?? pedido.deadline)} · {remaining(pedido.daysLeft)}
        </dd>
        <dt>Situação</dt>
        <dd>{labels[pedido.status]}</dd>
      </dl>
      <h3>Histórico</h3>
      <ol>
        {pedido.history.map((event, i) => (
          <li key={event.at + i}>
            {events[event.kind]} ·{" "}
            <time dateTime={event.at}>{when.format(new Date(event.at))}</time>
            {event.text && <p style={{ whiteSpace: "pre-wrap" }}>{event.text}</p>}
          </li>
        ))}
      </ol>
      {pedido.status === "open" && (
        <>
          <ActionForm kind="answer" pending={pending} submit={submit} />
          {!pedido.extended && (pedido.daysLeft ?? -1) >= 0 && (
            <ActionForm kind="extend" pending={pending} submit={submit} />
          )}
        </>
      )}
      {pedido.status === "answered" && (
        <button
          className="botao principal"
          disabled={pending}
          onClick={() => submit({ action: "close" })}
        >
          Finalizar pedido
        </button>
      )}
      {pedido.status === "appeal" &&
        (pedido.canReview ? (
          <ActionForm kind="decide" pending={pending} submit={submit} />
        ) : (
          <p>Outra pessoa do SIC precisa decidir este recurso.</p>
        ))}
    </>
  );
}

export default function SicWorkspace({ org }: { org: AdminMembership }) {
  const [id, setId] = useState<string>();
  const [year, setYear] = useState(new Date().getFullYear());
  const [reportYear, setReportYear] = useState<number>();
  const [status, setStatus] = useState("");
  const client = useQueryClient();
  const key = ["sic", org.orgId] as const;
  const requests = useQuery({
    queryKey: [...key, "list"],
    queryFn: () => adminApi.sicRequests(org.orgId),
  });
  const selected = useQuery({
    queryKey: [...key, "detail", id],
    enabled: !!id,
    queryFn: () => adminApi.sicDetail(org.orgId, id!),
  });
  const report = useQuery({
    queryKey: [...key, "report", reportYear],
    enabled: !!reportYear,
    queryFn: () => adminApi.sicReport(org.orgId, reportYear!),
  });
  const action = useMutation({
    mutationFn: (command: SicAction) => adminApi.sicUpdate(org.orgId, id!, command),
    onMutate: () => setStatus(""),
    onSuccess: async (updated) => {
      client.setQueryData([...key, "detail", updated.id], updated);
      await client.invalidateQueries({ queryKey: key });
      setStatus("Pedido atualizado.");
    },
  });
  const error = action.error ?? selected.error ?? requests.error ?? report.error;
  return (
    <section className="workspace module-workspace" aria-labelledby="sic-title">
      <ModuleHeader
        id="sic-title"
        title="Pedidos do SIC"
        description="Acompanhe prazos, responda pedidos de informação e consulte os recursos."
        demo="Demonstração. Use apenas dados fictícios."
      />
      {error && (
        <p role="alert" className="notice error">
          {errorMessage(error)}
        </p>
      )}
      {status && (
        <p role="status" className="notice success">
          {status}
        </p>
      )}
      {id ? (
        <>
          <button
            className="botao texto"
            onClick={() => {
              action.reset();
              setStatus("");
              setId(undefined);
            }}
          >
            Voltar aos pedidos
          </button>
          {selected.data && (
            <Detail
              pedido={selected.data}
              pending={action.isPending}
              submit={(command) => action.mutate(command)}
            />
          )}
          {selected.isPending && <p role="status">Carregando pedido…</p>}
        </>
      ) : (
        <>
          {requests.isPending && <ModuleLoading>Carregando pedidos…</ModuleLoading>}
          {requests.data?.length === 0 && <p>Nenhum pedido recebido.</p>}
          {!!requests.data?.length && (
            <table className="tabela gestao-tabela">
              <caption>Pedidos recebidos</caption>
              <thead>
                <tr>
                  <th scope="col">Protocolo</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Prazo</th>
                  <th scope="col">Dias restantes</th>
                </tr>
              </thead>
              <tbody>
                {requests.data.map((pedido) => (
                  <tr key={pedido.id}>
                    <th scope="row">
                      <button className="botao texto" onClick={() => setId(pedido.id)}>
                        {pedido.protocol}
                      </button>
                    </th>
                    <td data-rotulo="Situação">{labels[pedido.status]}</td>
                    <td data-rotulo="Prazo">{date(pedido.appealDeadline ?? pedido.deadline)}</td>
                    <td data-rotulo="Dias restantes">{remaining(pedido.daysLeft)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <h2 className="gestao-relatorio-titulo">Relatório estatístico anual</h2>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setReportYear(year);
            }}
          >
            <div className="field">
              <label htmlFor="sic-year">Ano do relatório</label>
              <input
                id="sic-year"
                type="number"
                min={2000}
                max={2099}
                required
                value={year || ""}
                onChange={(event) => setYear(Number(event.target.value))}
              />
            </div>
            <button className="botao principal">Consultar relatório</button>
          </form>
          {report.isFetching && <p role="status">Calculando relatório…</p>}
          {report.data && (
            <section aria-label={"Relatório de " + report.data.year}>
              <dl>
                <dt>Pedidos recebidos</dt>
                <dd>{report.data.requests}</dd>
                <dt>Atendidos</dt>
                <dd>{report.data.granted}</dd>
                <dt>Negados</dt>
                <dd>{report.data.denied}</dd>
                <dt>Sem decisão</dt>
                <dd>{report.data.pending}</dd>
              </dl>
              {report.data.denialReasons.length > 0 && (
                <>
                  <h3>Motivos das negativas</h3>
                  <ul>
                    {report.data.denialReasons.map(({ reason, count }) => (
                      <li key={reason}>
                        {reason} ({count})
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}
