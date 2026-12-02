import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  attendanceTokenSchema,
  manifestationLabels,
  manifestationPublicSchema,
} from "@portal/contracts";
import { Interna } from "../../../../../components/interna.tsx";
import { ombudsmanFetch, ombudsmanHost, ombudsmanPath } from "../../ombudsman-api.ts";

export const metadata: Metadata = {
  title: "Acompanhar manifestação",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
const eventLabel = {
  received: "Manifestação recebida",
  extend: "Prazo prorrogado",
  answer: "Resposta registrada",
  close: "Manifestação finalizada",
};
const status = { open: "Em atendimento", answered: "Respondida", closed: "Finalizada" };
const when = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Bahia" });

export default async function TrackingPage({ params }: { params: Promise<{ token: string }> }) {
  const host = await ombudsmanHost();
  const token = attendanceTokenSchema.safeParse((await params).token);
  if (!token.success) notFound();
  const raw = await ombudsmanFetch(host, { token: token.data });
  if (raw.status === 404) notFound();
  if (!raw.ok) throw new Error("Não foi possível consultar a manifestação.");
  const item = manifestationPublicSchema.parse(await raw.json());
  return (
    <Interna
      titulo="Acompanhar manifestação"
      trilha={[{ href: ombudsmanPath, rotulo: "Ouvidoria" }]}
      busca={false}
    >
      <div className="leitura conteudo-texto servico-conteudo">
        <p className="selo-demo">Demonstração. Esta manifestação contém dados fictícios.</p>
        <p>Guarde o endereço desta página. Quem tiver o link poderá consultar a manifestação.</p>
        <dl>
          <dt>Protocolo</dt>
          <dd>{item.protocol}</dd>
          <dt>Tipo</dt>
          <dd>{manifestationLabels[item.kind]}</dd>
          <dt>Situação</dt>
          <dd>{status[item.status]}</dd>
          <dt>Data da manifestação</dt>
          <dd>{when.format(new Date(item.createdAt))}</dd>
          <dt>Prazo para resposta</dt>
          <dd>{item.deadline.split("-").reverse().join("/")}</dd>
        </dl>
        <h2>Histórico da manifestação</h2>
        <ol>
          {item.history.map((event, i) => (
            <li key={event.at + i}>
              <strong>{eventLabel[event.kind]}</strong> ·{" "}
              <time dateTime={event.at}>{when.format(new Date(event.at))}</time>
              {event.text && <p className="sic-text">{event.text}</p>}
            </li>
          ))}
        </ol>
      </div>
    </Interna>
  );
}
