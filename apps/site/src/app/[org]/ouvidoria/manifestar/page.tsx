import type { Metadata } from "next";
import { Interna } from "../../../../components/interna.tsx";
import { ombudsmanHost, ombudsmanPath } from "../ombudsman-api.ts";
import { ManifestationForm } from "./form.tsx";

export const metadata: Metadata = { title: "Registrar uma manifestação", referrer: "no-referrer" };

export default async function ManifestationPage() {
  await ombudsmanHost();
  return (
    <Interna
      titulo="Registrar uma manifestação"
      trilha={[{ href: ombudsmanPath, rotulo: "Ouvidoria" }]}
      busca={false}
    >
      <div className="leitura conteudo-texto servico-conteudo">
        <p className="selo-demo">Demonstração. Preencha com dados fictícios.</p>
        <p>
          O nome é opcional para denúncias. O e-mail recebe os avisos de teste, e a resposta fica no
          link privado de acompanhamento.
        </p>
        <ManifestationForm />
      </div>
    </Interna>
  );
}
