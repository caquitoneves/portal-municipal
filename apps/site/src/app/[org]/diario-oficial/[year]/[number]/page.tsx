import {
  gazetteHashSchema,
  gazetteKinds,
  gazetteVerificationSchema,
  gazetteWarning,
} from "@portal/contracts";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Interna } from "../../../../../components/interna.tsx";
import { diaryPath, editionPath, editionTitle, gazetteFetch } from "../../gazette-api.ts";

export const metadata: Metadata = { title: "Verificar edição do Diário" };

export default async function GazetteEdition({
  params,
  searchParams,
}: {
  params: Promise<{ year: string; number: string }>;
  searchParams: Promise<{ hash?: string | string[] }>;
}) {
  const { year, number } = await params;
  if (!/^20\d{2}$/.test(year) || !/^[1-9]\d{0,8}$/.test(number)) notFound();
  const raw = (await searchParams).hash;
  const hash =
    typeof raw === "string" ? gazetteHashSchema.safeParse(raw.trim().toLowerCase()) : null;
  const response = await gazetteFetch(
    "/edition/" + year + "/" + number,
    hash?.success ? new URLSearchParams({ hash: hash.data }) : undefined,
  );
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("A edição do Diário está indisponível.");
  const { edition, intact, matches } = gazetteVerificationSchema.parse(await response.json());
  return (
    <Interna
      titulo={editionTitle(edition)}
      trilha={[{ href: diaryPath, rotulo: "Diário Oficial" }]}
      busca={false}
    >
      <div className="leitura conteudo-texto servico-conteudo diario-acervo">
        <p className="selo-demo">{gazetteWarning}</p>
        <p>
          {edition.organization} · {edition.date.split("-").reverse().join("/")}
        </p>
        {intact && (
          <p>
            <a href={editionPath(edition) + "/pdf"}>Baixar PDF da edição</a>
          </p>
        )}
        {edition.erratas.length > 0 && (
          <section aria-labelledby="diario-erratas">
            <h2 id="diario-erratas">Erratas vinculadas</h2>
            <ul>
              {edition.erratas.map((ref) => (
                <li key={ref.id}>
                  <a href={editionPath(ref)}>{editionTitle(ref)}</a>
                </li>
              ))}
            </ul>
          </section>
        )}
        {edition.originals.length > 0 && (
          <section aria-labelledby="diario-originais">
            <h2 id="diario-originais">Edições corrigidas nesta edição</h2>
            <ul>
              {edition.originals.map((ref) => (
                <li key={ref.id}>
                  <a href={editionPath(ref)}>{editionTitle(ref)}</a>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section aria-labelledby="diario-verificar">
          <h2 id="diario-verificar">Verificar integridade</h2>
          <p role="status">
            {intact
              ? "Os bytes do PDF armazenado conferem com a impressão digital registrada."
              : "Não foi possível confirmar a integridade do PDF armazenado."}
          </p>
          <p>
            <strong>SHA-256</strong> <code>{edition.hash}</code>
          </p>
          <form method="get" action={editionPath(edition)} className="diario-form">
            <label>
              SHA-256 para comparar{" "}
              <input
                name="hash"
                maxLength={64}
                minLength={64}
                required
                defaultValue={typeof raw === "string" ? raw.slice(0, 64) : ""}
              />
            </label>
            <button type="submit">Conferir SHA-256</button>
          </form>
          {raw !== undefined && !hash?.success && (
            <p role="alert">Informe um SHA-256 de 64 caracteres hexadecimais.</p>
          )}
          {matches !== null && (
            <p role="status">
              {matches
                ? "O SHA-256 informado confere com a edição."
                : "O SHA-256 informado não pôde ser confirmado."}
            </p>
          )}
        </section>
        <section aria-labelledby="diario-atos">
          <h2 id="diario-atos">Atos da edição</h2>
          {edition.acts.map((act) => (
            <article key={act.id}>
              <h3>{act.title}</h3>
              <p>
                {gazetteKinds[act.kind]} · {act.department}
              </p>
              <p className="diario-ato">{act.body}</p>
            </article>
          ))}
        </section>
      </div>
    </Interna>
  );
}
