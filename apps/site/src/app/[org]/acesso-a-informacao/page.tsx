import type { Metadata } from "next";
import { Interna } from "../../../components/interna.tsx";
import { visibleAppearance } from "../../../appearance.ts";
import { sicHost, sicPath } from "./sic-api.ts";

export const metadata: Metadata = { title: "Serviço de Informação ao Cidadão" };

export default async function SicPage() {
  const host = await sicHost();
  const { appearance } = await visibleAppearance(host);
  const { endereco, horario, telefone, email } = appearance.perfil;
  return (
    <Interna
      titulo="Serviço de Informação ao Cidadão"
      trilha={[]}
      busca={false}
      resumo="Peça informações públicas da prefeitura e acompanhe a resposta pelo seu link privado."
      acoes={[{ href: sicPath, rotulo: "Fazer um pedido de informação" }]}
    >
      <div className="leitura conteudo-texto servico-conteudo">
        <p className="selo-demo">Demonstração. Use apenas informações fictícias.</p>
        <dl>
          <dt>Unidade responsável</dt>
          <dd>Serviço de Informação ao Cidadão (SIC)</dd>
          {endereco && (
            <>
              <dt>Endereço</dt>
              <dd>{endereco}</dd>
            </>
          )}
          {horario && (
            <>
              <dt>Horário de atendimento</dt>
              <dd>{horario}</dd>
            </>
          )}
          {telefone && (
            <>
              <dt>Telefone da unidade</dt>
              <dd>{telefone}</dd>
            </>
          )}
          {email && (
            <>
              <dt>E-mail da unidade</dt>
              <dd>
                <a href={"mailto:" + email}>{email}</a>
              </dd>
            </>
          )}
        </dl>
      </div>
    </Interna>
  );
}
