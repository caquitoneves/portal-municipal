import type { Metadata } from "next";
import { visibleAppearance } from "../../../appearance.ts";
import { Interna } from "../../../components/interna.tsx";
import { competencia, secoesTransparencia } from "../../../components/transparencia.tsx";
import { linksDosModulos } from "../../../modulos.ts";
import { portalContext } from "../../../portal-context.ts";
import { transparencyQuery } from "../../../site-api.ts";
import { exigirTransparencia } from "./modulo.ts";

type Props = { params: Promise<{ org: string }> };

export const metadata: Metadata = { title: "Transparência" };

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/** Outras áreas que o cidadão e o avaliador procuram a partir da Transparência. */
const relacionados: Partial<Record<string, string>> = {
  "acesso-informacao": "Pedido de informação pelo e-SIC e atendimento do SIC.",
  "diario-oficial": "Edições com busca por data, número, tipo ou palavra-chave.",
  "licitacoes-e-contratos": "Processos de contratação com aviso ou edital e Termo de Referência.",
  legislacao: "Leis e atos normativos do município.",
  ouvidoria: "Reclamações, sugestões, elogios, solicitações e denúncias.",
};

export default async function TransparenciaPage({ params }: Props) {
  const { host } = await portalContext((await params).org);
  await exigirTransparencia(host);
  const [visivel, consulta] = await Promise.all([
    visibleAppearance(host),
    // Sem filtros, a consulta usa o exercício mais recente com dados publicados.
    transparencyQuery(host, "despesas", new URLSearchParams()).catch(() => null),
  ]);
  const meta = consulta?.resposta?.meta ?? null;
  const recente = meta?.competencias.toSorted().at(-1);
  const outros = linksDosModulos(visivel).filter(({ modulo }) => relacionados[modulo]);

  return (
    <Interna
      titulo="Transparência"
      trilha={[]}
      resumo="Consulte receitas, despesas e empenhos e exporte o recorte que você precisa."
      busca={false}
    >
      <div className="leitura conteudo-texto servico-conteudo transparencia-indice">
        <p className="selo-demo">
          <strong>Demonstração:</strong> dados fictícios, que não correspondem a nenhuma prefeitura
          real.
        </p>
        {meta && (
          <dl className="recorte-dados">
            <div>
              <dt>Competência mais recente</dt>
              <dd>{recente ? competencia(recente) : "Nenhuma publicada"}</dd>
            </div>
            <div>
              <dt>Última publicação</dt>
              <dd>
                {meta.publicadoEm ? dataHora.format(new Date(meta.publicadoEm)) : "Sem publicação"}
              </dd>
            </div>
            <div>
              <dt>Origem</dt>
              <dd>{meta.origem}</dd>
            </div>
          </dl>
        )}
        <h2>Receitas e despesas</h2>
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
        {outros.length > 0 && (
          <>
            <h2>Outras informações públicas</h2>
            <ul className="secoes-transparencia servico-cartoes">
              {outros.map(({ modulo, href, rotulo }) => (
                <li key={modulo}>
                  <a href={href}>
                    {rotulo} <span aria-hidden="true">→</span>
                  </a>
                  <p>{relacionados[modulo]}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Interna>
  );
}
