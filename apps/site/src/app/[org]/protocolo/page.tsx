import { protocolCatalogSchema } from "@portal/contracts";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Interna } from "../../../components/interna.tsx";
import { OpenForm } from "./forms.tsx";
import { protocolFetch } from "./protocol-api.ts";

export const metadata: Metadata = { title: "Protocolo on-line" };

export default async function ProtocolPage({
  searchParams,
}: {
  searchParams: Promise<{ assunto?: string }>;
}) {
  const response = await protocolFetch("/catalog");
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("O catálogo do Protocolo está indisponível.");
  const catalog = protocolCatalogSchema.parse(await response.json());
  const { assunto } = await searchParams;
  return (
    <Interna
      titulo="Protocolo on-line"
      trilha={[]}
      busca={false}
      resumo="Registre um requerimento, anexe os documentos e guarde seu link privado de acompanhamento."
      acoes={
        catalog.length > 0 ? [{ href: "#protocol-open", rotulo: "Abrir requerimento" }] : undefined
      }
    >
      <div className="leitura conteudo-texto servico-conteudo diario-acervo">
        <p className="selo-demo">Demonstração. Envie somente informações e arquivos fictícios.</p>
        <section aria-labelledby="protocol-catalog">
          <h2 id="protocol-catalog">Assuntos na Carta de Serviços</h2>
          {catalog.length > 0 ? (
            <ul>
              {catalog.map((item) => (
                <li key={item.slug}>
                  <a href={"/servicos/" + item.slug}>{item.title}</a>
                </li>
              ))}
            </ul>
          ) : (
            <p>Nenhum assunto disponível no momento.</p>
          )}
        </section>
        {catalog.length > 0 && (
          <section aria-labelledby="protocol-open">
            <h2 id="protocol-open">Abrir requerimento</h2>
            <OpenForm
              catalog={catalog}
              selected={catalog.find((item) => item.slug === assunto)?.slug}
            />
          </section>
        )}
      </div>
    </Interna>
  );
}
