import type { Metadata } from "next";
import { Interna } from "../../../components/interna.tsx";
import { visibleAppearance } from "../../../appearance.ts";
import { ombudsmanHost, ombudsmanPath } from "./ombudsman-api.ts";

export const metadata: Metadata = { title: "Ouvidoria Municipal" };

export default async function OuvidoriaPage() {
  const { appearance } = await visibleAppearance(await ombudsmanHost());
  const { endereco, horario, telefone, email } = appearance.perfil;
  return (
    <Interna
      titulo="Ouvidoria Municipal"
      trilha={[]}
      busca={false}
      resumo="Envie uma reclamação, denúncia, sugestão, elogio ou solicitação sobre os serviços da prefeitura."
      acoes={[{ href: ombudsmanPath + "/manifestar", rotulo: "Registrar uma manifestação" }]}
    >
      <div className="leitura conteudo-texto servico-conteudo">
        <p className="selo-demo">Demonstração. Use apenas informações fictícias.</p>
        <dl>
          <dt>Unidade responsável</dt>
          <dd>Ouvidoria Municipal</dd>
          {endereco && (
            <>
              <dt>Endereço</dt>
              <dd>{endereco}</dd>
            </>
          )}
          {horario && (
            <>
              <dt>Horário de atendimento presencial</dt>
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
