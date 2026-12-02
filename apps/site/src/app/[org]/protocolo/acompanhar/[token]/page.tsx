import {
  attendanceTokenSchema,
  protocolMovementLabels,
  protocolStatusLabels,
  protocolTrackingSchema,
} from "@portal/contracts";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Interna } from "../../../../../components/interna.tsx";
import { ComplementForm } from "../../forms.tsx";
import { protocolFetch, protocolPath } from "../../protocol-api.ts";

export const metadata: Metadata = {
  title: "Acompanhar requerimento",
  robots: { index: false, follow: false },
};
const at = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Bahia",
});

export default async function ProtocolTracking({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!attendanceTokenSchema.safeParse(token).success) notFound();
  const response = await protocolFetch("/tracking", { token });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Não foi possível consultar o requerimento.");
  const request = protocolTrackingSchema.parse(await response.json());
  return (
    <Interna
      titulo="Acompanhar requerimento"
      trilha={[{ href: protocolPath, rotulo: "Protocolo on-line" }]}
      busca={false}
    >
      <div className="leitura conteudo-texto servico-conteudo diario-acervo">
        <p className="selo-demo">Demonstração. Guarde este link privado.</p>
        <dl>
          <dt>Número de protocolo</dt>
          <dd>{request.protocol}</dd>
          <dt>Assunto</dt>
          <dd>{request.subject}</dd>
          <dt>Situação</dt>
          <dd>{protocolStatusLabels[request.status]}</dd>
          <dt>Setor atual</dt>
          <dd>{request.sector}</dd>
          <dt>Prazo de referência</dt>
          <dd>{request.due.split("-").reverse().join("/")}</dd>
        </dl>
        <section aria-labelledby="timeline-protocol">
          <h2 id="timeline-protocol">Histórico de movimentações</h2>
          <ol>
            {request.history.map((event) => (
              <li key={event.id}>
                <strong>{protocolMovementLabels[event.kind]}</strong> ·{" "}
                {at.format(new Date(event.at))} · {event.sector}
                <p className="diario-ato">{event.message}</p>
                {event.files.length > 0 && (
                  <ul>
                    {event.files.map((file, index) => (
                      <li key={index}>
                        <a
                          href={
                            protocolPath +
                            "/acompanhar/" +
                            token +
                            "/arquivos/" +
                            event.id +
                            "/" +
                            index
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
        </section>
        {request.status === "waiting" && (
          <section aria-labelledby="protocol-complement">
            <h2 id="protocol-complement">Complementar requerimento</h2>
            <ComplementForm token={token} revision={request.revision} />
          </section>
        )}
      </div>
    </Interna>
  );
}
