import {
  pncpFilterSchema,
  pncpProfiles,
  pncpPublicSchema,
  pncpWarning,
  type PncpPublicRecord,
} from "@portal/contracts";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Interna } from "../../../components/interna.tsx";
import { procurementPath, publicProcurementFetch } from "./pncp-api.ts";

export const metadata: Metadata = { title: "Licitações e contratos" };
const statuses = {
  upcoming: "Propostas ainda não abertas",
  open: "Propostas abertas",
  closed: "Propostas encerradas",
};
const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 4,
});
const time = (date: string) =>
  date.slice(0, 10).split("-").reverse().join("/") + " às " + date.slice(11, 16);
const publication = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "America/Sao_Paulo",
});

function Process({ process }: { process: PncpPublicRecord }) {
  const profile = pncpProfiles[process.modality];
  const files = procurementPath + "/arquivos/" + process.id;
  return (
    <article className="diario-ato-publicado" aria-labelledby={"contratacao-" + process.id}>
      <h3 id={"contratacao-" + process.id}>
        {profile.label} nº {process.number}/{process.year}
      </h3>
      <p>{process.subject}</p>
      <p>
        {statuses[process.status]} · Processo {process.process} · {profile.legal}
      </p>
      <dl>
        <dt>Publicação local</dt>
        <dd>{publication.format(new Date(process.publishedAt))}</dd>
        <dt>Recebimento de propostas, horário de Brasília</dt>
        <dd>
          {time(process.opening)} a {time(process.closing)}
        </dd>
        <dt>Código de referência simulado</dt>
        <dd>
          <code>{process.receipt.code}</code>
        </dd>
      </dl>
      {process.gazette && (
        <p>
          <a href={"/diario-oficial/" + process.gazette.year + "/" + process.gazette.number}>
            Ver edição de origem no Diário
          </a>
        </p>
      )}
      <ul>
        <li>
          <a href={files + "/notice"}>
            {process.modality === "dispensa" ? "Baixar aviso" : "Baixar edital"} (PDF)
          </a>
        </li>
        <li>
          <a href={files + "/reference"}>Baixar termo de referência (PDF)</a>
        </li>
      </ul>
      <details>
        <summary>Itens e valores estimados</summary>
        <ul>
          {process.items.map((item) => (
            <li key={item.numeroItem}>
              {item.descricao} · {item.quantidade.toLocaleString("pt-BR")} {item.unidadeMedida} ·{" "}
              {money.format(item.valorUnitarioEstimado)} por unidade · total{" "}
              {money.format(item.valorTotal)}
            </li>
          ))}
        </ul>
      </details>
    </article>
  );
}

export default async function ProcurementPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const name of ["modality", "year", "status", "query"])
    if (typeof raw[name] === "string" && raw[name]) params.set(name, raw[name]);
  const filter = pncpFilterSchema.safeParse(Object.fromEntries(params));
  const response = await publicProcurementFetch("", filter.success ? params : undefined);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("O acervo de licitações está indisponível.");
  const records = pncpPublicSchema.parse(await response.json()).processes;
  const query = filter.success ? filter.data : {};
  const exportQuery = filter.success && params.size ? "?" + params.toString() : "";

  return (
    <Interna
      titulo="Licitações e contratos"
      trilha={[]}
      busca={false}
      resumo="Consulte os processos, baixe avisos e editais e exporte os resultados."
      acoes={[{ href: "#procurement-search", rotulo: "Consultar contratações" }]}
    >
      <div className="leitura conteudo-texto servico-conteudo diario-acervo">
        <p className="selo-demo">{pncpWarning} Os processos exibem código local de simulação.</p>
        <section aria-labelledby="procurement-search">
          <h2 id="procurement-search">Consultar contratações</h2>
          <form method="get" action={procurementPath} className="diario-form">
            <label>
              Modalidade{" "}
              <select name="modality" defaultValue={query.modality ?? ""}>
                <option value="">Todas</option>
                {Object.entries(pncpProfiles).map(([id, option]) => (
                  <option value={id} key={id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Ano{" "}
              <input name="year" type="number" min="2021" max="2099" defaultValue={query.year} />
            </label>
            <label>
              Situação das propostas{" "}
              <select name="status" defaultValue={query.status ?? ""}>
                <option value="">Todas</option>
                {Object.entries(statuses).map(([id, label]) => (
                  <option value={id} key={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Palavra-chave{" "}
              <input name="query" type="search" maxLength={160} defaultValue={query.query ?? ""} />
            </label>
            <div className="servico-filtro-acoes">
              <button type="submit">Buscar contratações</button>
              {params.size > 0 && (
                <a href={procurementPath + "#procurement-search"}>Limpar filtros</a>
              )}
            </div>
          </form>
          {!filter.success && <p role="alert">Confira os filtros informados.</p>}
        </section>
        <section aria-labelledby="procurement-results">
          <h2 id="procurement-results">Resultados da consulta</h2>
          <p>
            <a href={procurementPath + "/dados/csv" + exportQuery}>Exportar CSV</a>
            {" · "}
            <a href={procurementPath + "/dados/json" + exportQuery}>Exportar JSON</a>
          </p>
          {records.length === 0 ? (
            <p>Nenhuma contratação encontrada.</p>
          ) : (
            records.map((process) => <Process key={process.id} process={process} />)
          )}
        </section>
      </div>
    </Interna>
  );
}
