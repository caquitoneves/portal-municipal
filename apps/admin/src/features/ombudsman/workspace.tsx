import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  manifestationLabels,
  type AdminMembership,
  type ManifestationAction,
  type ManifestationDetail,
} from "@portal/contracts";
import { ModuleHeader, ModuleLoading } from "../module-header.tsx";
import { adminApi, errorMessage } from "../../lib/api.ts";

const labels = { open: "Em atendimento", answered: "Respondida", closed: "Finalizada" };
const events = {
  received: "Manifestação recebida",
  extend: "Prazo prorrogado",
  answer: "Resposta registrada",
  close: "Manifestação finalizada",
};
const date = (day: string) => day.split("-").reverse().join("/");
const when = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Bahia" });
const days = (left: number | null) =>
  left === null
    ? "—"
    : left < 0
      ? -left + " dia(s) em atraso"
      : left === 0
        ? "Vence hoje"
        : left + " dia(s)";
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

function ActionForm({
  kind,
  pending,
  submit,
}: {
  kind: "extend" | "answer";
  pending: boolean;
  submit: (action: ManifestationAction) => void;
}) {
  const field = kind === "extend" ? "Justificativa da prorrogação" : "Resposta à manifestação";
  const title = kind === "extend" ? "Prorrogar por 30 dias" : "Registrar resposta";
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit({ action: kind, text: String(new FormData(event.currentTarget).get("text")) });
  }
  return (
    <form className="formulario" onSubmit={send}>
      <div className="field">
        <label htmlFor={"omb-" + kind}>{field}</label>
        <textarea
          id={"omb-" + kind}
          name="text"
          rows={4}
          minLength={10}
          maxLength={5000}
          required
        />
      </div>
      <button className="botao principal" disabled={pending}>
        {title}
      </button>
    </form>
  );
}

function Detail({
  item,
  pending,
  submit,
}: {
  item: ManifestationDetail;
  pending: boolean;
  submit: (action: ManifestationAction) => void;
}) {
  return (
    <>
      <h2>Manifestação {item.protocol}</h2>
      <dl>
        <dt>Tipo</dt>
        <dd>{manifestationLabels[item.kind]}</dd>
        <dt>Nome</dt>
        <dd>{item.name ?? "Não informado"}</dd>
        <dt>E-mail</dt>
        <dd>{item.email}</dd>
        <dt>Descrição</dt>
        <dd style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.description}</dd>
        <dt>Situação</dt>
        <dd>{labels[item.status]}</dd>
        <dt>Prazo para resposta</dt>
        <dd>
          {date(item.deadline)} · {days(item.daysLeft)}
        </dd>
      </dl>
      <h3>Histórico</h3>
      <ol>
        {item.history.map((event, i) => (
          <li key={event.at + i}>
            {events[event.kind]} ·{" "}
            <time dateTime={event.at}>{when.format(new Date(event.at))}</time>
            {event.text && (
              <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{event.text}</p>
            )}
          </li>
        ))}
      </ol>
      {item.status === "open" && (
        <>
          <ActionForm kind="answer" pending={pending} submit={submit} />
          {!item.extended && (item.daysLeft ?? -1) >= 0 && (
            <ActionForm kind="extend" pending={pending} submit={submit} />
          )}
        </>
      )}
      {item.status === "answered" && (
        <button
          className="botao principal"
          disabled={pending}
          onClick={() => submit({ action: "close" })}
        >
          Finalizar manifestação
        </button>
      )}
    </>
  );
}

export default function OmbudsmanWorkspace({ org }: { org: AdminMembership }) {
  const [id, setId] = useState<string>();
  const [reportOpen, setReportOpen] = useState(false);
  const [success, setSuccess] = useState(false);
  const client = useQueryClient();
  const key = ["ombudsman", org.orgId] as const;
  const list = useQuery({
    queryKey: [...key, "list"],
    queryFn: () => adminApi.manifestations(org.orgId),
  });
  const selected = useQuery({
    queryKey: [...key, "detail", id],
    enabled: !!id,
    queryFn: () => adminApi.manifestation(org.orgId, id!),
  });
  const report = useQuery({
    queryKey: [...key, "report"],
    enabled: reportOpen,
    queryFn: () => adminApi.manifestationReport(org.orgId),
  });
  const action = useMutation({
    mutationFn: (command: ManifestationAction) =>
      adminApi.manifestationUpdate(org.orgId, id!, command),
    onMutate: () => setSuccess(false),
    onSuccess: async (updated) => {
      client.setQueryData([...key, "detail", updated.id], updated);
      await client.invalidateQueries({ queryKey: key });
      setSuccess(true);
    },
  });
  const error = action.error ?? selected.error ?? list.error ?? report.error;
  return (
    <section className="workspace module-workspace" aria-labelledby="omb-title">
      <ModuleHeader
        id="omb-title"
        title="Manifestações da Ouvidoria"
        description="Organize as manifestações, registre respostas e acompanhe os prazos."
        demo="Demonstração. Use apenas dados fictícios."
      />
      {error && (
        <p className="notice error" role="alert">
          {errorMessage(error)}
        </p>
      )}
      {success && (
        <p className="notice success" role="status">
          Manifestação atualizada.
        </p>
      )}
      {id ? (
        <>
          <button
            className="botao texto"
            disabled={action.isPending}
            onClick={() => {
              action.reset();
              setSuccess(false);
              setId(undefined);
            }}
          >
            Voltar às manifestações
          </button>
          {selected.data && (
            <Detail
              item={selected.data}
              pending={action.isPending}
              submit={(command) => action.mutate(command)}
            />
          )}
          {selected.isPending && <p role="status">Carregando manifestação…</p>}
        </>
      ) : (
        <>
          {list.isPending && <ModuleLoading>Carregando manifestações…</ModuleLoading>}
          {list.data?.length === 0 && <p>Nenhuma manifestação recebida.</p>}
          {!!list.data?.length && (
            <table className="tabela gestao-tabela">
              <caption>Manifestações recebidas</caption>
              <thead>
                <tr>
                  <th scope="col">Protocolo</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Prazo</th>
                  <th scope="col">Dias restantes</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((item) => (
                  <tr key={item.id}>
                    <th scope="row">
                      <button className="botao texto" onClick={() => setId(item.id)}>
                        {item.protocol}
                      </button>
                    </th>
                    <td data-rotulo="Tipo">{manifestationLabels[item.kind]}</td>
                    <td data-rotulo="Situação">{labels[item.status]}</td>
                    <td data-rotulo="Prazo">{date(item.deadline)}</td>
                    <td data-rotulo="Dias restantes">{days(item.daysLeft)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <h2 className="gestao-relatorio-titulo">Relatório de gestão</h2>
          {!reportOpen && (
            <button className="botao principal" onClick={() => setReportOpen(true)}>
              Consultar relatório
            </button>
          )}
          {report.isFetching && <p role="status">Calculando relatório…</p>}
          {reportOpen && report.data && (
            <>
              <dl>
                <dt>Manifestações recebidas</dt>
                <dd>{report.data.received}</dd>
                <dt>Manifestações atendidas</dt>
                <dd>{report.data.answered}</dd>
                <dt>Prazo médio até a resposta</dt>
                <dd>
                  {report.data.averageDays === null
                    ? "Sem respostas"
                    : number.format(report.data.averageDays) + " dia(s)"}
                </dd>
              </dl>
              <table className="tabela gestao-tabela">
                <caption>Manifestações por tipo</caption>
                <thead>
                  <tr>
                    <th scope="col">Tipo</th>
                    <th scope="col">Recebidas</th>
                    <th scope="col">Atendidas</th>
                  </tr>
                </thead>
                <tbody>
                  {report.data.byKind.map((row) => (
                    <tr key={row.kind}>
                      <th scope="row">{manifestationLabels[row.kind]}</th>
                      <td data-rotulo="Recebidas">{row.received}</td>
                      <td data-rotulo="Atendidas">{row.answered}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
    </section>
  );
}
