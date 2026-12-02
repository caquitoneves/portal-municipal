import type { Metadata } from "next";
import { Interna } from "../../../components/interna.tsx";
import { secoesTransparencia } from "../../../components/transparencia.tsx";
import { portalContext } from "../../../portal-context.ts";
import { exigirTransparencia } from "./modulo.ts";

type Props = { params: Promise<{ org: string }> };

export const metadata: Metadata = { title: "Transparência" };

export default async function TransparenciaPage({ params }: Props) {
  const { host } = await portalContext((await params).org);
  await exigirTransparencia(host);
  return (
    <Interna
      titulo="Transparência"
      trilha={[]}
      resumo="Consulte receitas, despesas e empenhos e exporte o recorte que você precisa."
    >
      <div className="leitura conteudo-texto servico-conteudo">
        <p className="selo-demo">
          <strong>Demonstração:</strong> dados fictícios, que não correspondem a nenhuma prefeitura
          real.
        </p>
        <ul className="secoes-transparencia servico-cartoes">
          {Object.entries(secoesTransparencia).map(([secao, s]) => (
            <li key={secao}>
              <a href={"/transparencia/" + secao}>
                {s.titulo} <span aria-hidden="true">→</span>
              </a>
              <p>
                {s.descricao} <span className="criterio">{s.criterio}.</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </Interna>
  );
}
