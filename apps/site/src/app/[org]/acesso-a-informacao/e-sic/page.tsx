import type { Metadata } from "next";
import { Interna } from "../../../../components/interna.tsx";
import { sicHost } from "../sic-api.ts";
import { SicForm } from "./forms.tsx";

export const metadata: Metadata = {
  title: "Pedido de informação (e-SIC)",
  referrer: "no-referrer",
};

export default async function PedidoPage() {
  await sicHost();
  return (
    <Interna
      titulo="Fazer um pedido de informação"
      trilha={[{ href: "/acesso-a-informacao", rotulo: "SIC" }]}
    >
      <div className="leitura conteudo-texto servico-conteudo">
        <p className="selo-demo">Demonstração. Preencha com dados fictícios.</p>
        <p>
          Descreva qual informação deseja receber. Após o envio, guarde o link privado de
          acompanhamento.
        </p>
        <SicForm />
      </div>
    </Interna>
  );
}
