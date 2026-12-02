import {
  gazetteArchiveSchema,
  gazetteKinds,
  gazetteQuerySchema,
  gazetteWarning,
  type GazettePublished,
} from "@portal/contracts";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Interna } from "../../../components/interna.tsx";
import { diaryPath, editionPath, editionTitle, gazetteFetch } from "./gazette-api.ts";

export const metadata: Metadata = { title: "Diário Oficial Eletrônico" };

function LinkEdition({ edition }: { edition: GazettePublished }) {
  return (
    <div>
      <p>
        <a href={editionPath(edition)}>{editionTitle(edition)}</a> ·{" "}
        {edition.date.split("-").reverse().join("/")}
      </p>
      {edition.erratas.length > 0 && <p>Possui errata vinculada</p>}
      <p>{edition.acts.map((act) => act.title).join(" · ")}</p>
    </div>
  );
}

export default async function GazettePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const query = new URLSearchParams();
  for (const name of ["date", "number", "kind", "query", "page"]) {
    if (typeof raw[name] === "string" && raw[name]) query.set(name, raw[name]);
  }
  const filter = gazetteQuerySchema.safeParse(Object.fromEntries(query));
  const response = await gazetteFetch("", filter.success ? query : undefined);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("O acervo do Diário está indisponível.");
  const archive = gazetteArchiveSchema.parse(await response.json());
  const page = filter.success ? filter.data.page : 1;
  const next = (target: number) => {
    const changed = new URLSearchParams(query);
    changed.set("page", String(target));
    return diaryPath + "?" + changed.toString();
  };

  return (
    <Interna
      titulo="Diário Oficial Eletrônico"
      trilha={[]}
      busca={false}
      resumo="Consulte as edições, verifique a integridade dos PDFs e encontre as erratas vinculadas."
      acoes={[{ href: "#diario-archive", rotulo: "Buscar no acervo" }]}
    >
      <div className="leitura conteudo-texto servico-conteudo diario-acervo">
        <p className="selo-demo">{gazetteWarning}</p>
        <section className="servico-destaque" aria-labelledby="diario-latest">
          <h2 id="diario-latest">Edição mais recente</h2>
          {archive.latest ? (
            <LinkEdition edition={archive.latest} />
          ) : (
            <p>Nenhuma edição publicada.</p>
          )}
        </section>
        <section aria-labelledby="diario-archive">
          <h2 id="diario-archive">Buscar no acervo</h2>
          <form method="get" action={diaryPath} className="diario-form">
            <label>
              Data da edição{" "}
              <input
                type="date"
                name="date"
                defaultValue={filter.success ? filter.data.date : undefined}
              />
            </label>
            <label>
              Número da edição{" "}
              <input
                type="number"
                min="1"
                max="2147483647"
                name="number"
                defaultValue={filter.success ? filter.data.number : undefined}
              />
            </label>
            <label>
              Tipo de ato{" "}
              <select name="kind" defaultValue={filter.success ? filter.data.kind : ""}>
                <option value="">Todos os tipos</option>
                {Object.entries(gazetteKinds).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Palavra-chave{" "}
              <input
                name="query"
                type="search"
                maxLength={160}
                defaultValue={filter.success ? filter.data.query : ""}
              />
            </label>
            <div className="servico-filtro-acoes">
              <button type="submit">Buscar edições</button>
              {query.size > 0 && <a href={diaryPath + "#diario-archive"}>Limpar filtros</a>}
            </div>
          </form>
          {!filter.success && <p role="alert">Confira os filtros informados e tente novamente.</p>}
          <h3>Resultados do acervo</h3>
          {archive.editions.length > 0 ? (
            <ul>
              {archive.editions.map((edition) => (
                <li key={edition.id}>
                  <LinkEdition edition={edition} />
                </li>
              ))}
            </ul>
          ) : (
            <p>Nenhuma edição encontrada.</p>
          )}
          {(page > 1 || archive.hasMore) && (
            <nav aria-label="Páginas do acervo">
              {page > 1 && <a href={next(page - 1)}>Página anterior</a>}{" "}
              {archive.hasMore && <a href={next(page + 1)}>Próxima página</a>}
            </nav>
          )}
        </section>
      </div>
    </Interna>
  );
}
