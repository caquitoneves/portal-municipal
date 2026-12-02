import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sicPublicSchema, sicTokenSchema } from "@portal/contracts";
import { Interna } from "../../../../../../components/interna.tsx";
import { sicFetch, sicHost, sicPath } from "../../../sic-api.ts";
import { AppealForm } from "../../forms.tsx";

export const metadata: Metadata = {
  title: "Acompanhar pedido e-SIC",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const eventLabel = {
  request: "Pedido recebido",
  extend: "Prazo prorrogado",
  answer: "Resposta registrada",
  close: "Pedido finalizado",
  appeal: "Recurso recebido",
  decide: "Recurso decidido",
};
const statuses = {
  open: "Em atendimento",
  answered: "Respondido",
  closed: "Finalizado",
  appeal: "Recurso em análise",
};
const date = (day: string) => day.split("-").reverse().join("/");
const when = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Bahia" });

export default async function TrackingPage({ params }: { params: Promise<{ token: string }> }) {
  const host = await sicHost();
  const token = sicTokenSchema.safeParse((await params).token);
  if (!token.success) notFound();
  const raw = await sicFetch(host, "/tracking", undefined, token.data);
  if (raw.status === 404) notFound();
  if (!raw.ok) throw new Error("Não foi possível consultar o pedido.");
  const pedido = sicPublicSchema.parse(await raw.json());
  return (
    <Interna titulo="Acompanhar pedido e-SIC" trilha={[{ href: sicPath, rotulo: "e-SIC" }]}>
      <div className="leitura conteudo-texto servico-conteudo">
        <p className="selo-demo">Demonstração. Este pedido contém dados fictícios.</p>
        <p>Guarde o endereço desta página. Quem tiver o link poderá consultar o pedido.</p>
        <dl>
          <dt>Protocolo</dt>
          <dd>{pedido.protocol}</dd>
          <dt>Situação</dt>
          <dd>{statuses[pedido.status]}</dd>
          <dt>Data do pedido</dt>
          <dd>{when.format(new Date(pedido.createdAt))}</dd>
          <dt>Prazo para resposta</dt>
          <dd>{date(pedido.deadline)}</dd>
          {pedido.outcome && (
            <>
              <dt>Resultado</dt>
              <dd>{pedido.outcome === "granted" ? "Atendido" : "Negado"}</dd>
            </>
          )}
          {pedido.canAppeal && pedido.appealUntil && (
            <>
              <dt>Prazo para recorrer</dt>
              <dd>{date(pedido.appealUntil)}</dd>
            </>
          )}
          {pedido.status === "appeal" && pedido.appealDeadline && (
            <>
              <dt>Prazo da decisão do recurso</dt>
              <dd>{date(pedido.appealDeadline)}</dd>
            </>
          )}
        </dl>
        <h2>Histórico do pedido</h2>
        <ol>
          {pedido.history.map((event, i) => (
            <li key={event.at + i}>
              <strong>{eventLabel[event.kind]}</strong> ·{" "}
              <time dateTime={event.at}>{when.format(new Date(event.at))}</time>
              {event.text && <p className="sic-text">{event.text}</p>}
            </li>
          ))}
        </ol>
        {pedido.canAppeal && (
          <>
            <h2>Recurso em primeira instância</h2>
            <AppealForm token={token.data} />
          </>
        )}
      </div>
    </Interna>
  );
}
