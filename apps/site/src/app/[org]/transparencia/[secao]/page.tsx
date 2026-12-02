import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { transparencySectionSchema, type TransparencySection } from "@portal/contracts";
import { Interna } from "../../../../components/interna.tsx";
import {
  Exportar,
  Filtros,
  Paginacao,
  Recorte,
  Tabela,
  secoesTransparencia,
} from "../../../../components/transparencia.tsx";
import { portalContext } from "../../../../portal-context.ts";
import { filtrosTransparencia, transparencyQuery } from "../../../../site-api.ts";
import { exigirTransparencia } from "../modulo.ts";

type Props = {
  params: Promise<{ org: string; secao: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function secaoValida(secao: string): TransparencySection {
  const parsed = transparencySectionSchema.safeParse(secao);
  if (!parsed.success) notFound();
  return parsed.data;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const secao = transparencySectionSchema.safeParse((await params).secao);
  return {
    title: secao.success ? secoesTransparencia[secao.data].titulo + " · Transparência" : undefined,
  };
}

export default async function ConsultaPage({ params, searchParams }: Props) {
  const { org, secao: bruta } = await params;
  const secao = secaoValida(bruta);
  const { host } = await portalContext(org);
  await exigirTransparencia(host);
  const recebidos = await searchParams;
  const busca = new URLSearchParams();
  for (const chave of [...filtrosTransparencia, "pagina"]) {
    const valor = recebidos[chave];
    const texto = Array.isArray(valor) ? valor[0] : valor;
    if (texto) busca.set(chave, texto);
  }
  const consulta = await transparencyQuery(host, secao, busca);
  // Filtro recusado (ex.: CPF completo na busca): mostra o motivo e o recorte sem esse filtro.
  const semFiltro = new URLSearchParams(busca);
  if ("erro" in consulta) {
    semFiltro.delete("credor");
    semFiltro.delete("pagina");
  }
  const final = "erro" in consulta ? await transparencyQuery(host, secao, semFiltro) : consulta;
  if ("erro" in final) notFound();
  const { resposta } = final;
  const base = "/transparencia/" + secao;
  const info = secoesTransparencia[secao];
  return (
    <Interna
      titulo={info.titulo}
      trilha={[{ href: "/transparencia", rotulo: "Transparência" }]}
      meta={info.criterio}
      resumo={info.descricao}
      acoes={[
        { href: "#filtros-transparencia", rotulo: "Ir aos filtros" },
        { href: "#resultado-transparencia", rotulo: "Ver resultados" },
      ]}
      busca={false}
    >
      <div className="consulta">
        <Recorte meta={resposta.meta} />
        <nav className="secoes-nav" aria-label="Seções da transparência">
          <ul>
            {Object.entries(secoesTransparencia).map(([chave, s]) => (
              <li key={chave}>
                <a
                  href={"/transparencia/" + chave}
                  aria-current={chave === secao ? "page" : undefined}
                >
                  {s.titulo}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        {"erro" in consulta && (
          <p className="aviso-filtro" role="alert">
            {consulta.erro} A consulta abaixo está sem o filtro de credor.
          </p>
        )}
        <section aria-labelledby="filtros-transparencia">
          <h2 id="filtros-transparencia" className="consulta-subtitulo">
            Filtros da consulta
          </h2>
          <Filtros
            secao={secao}
            meta={resposta.meta}
            busca={"erro" in consulta ? semFiltro : busca}
          />
        </section>
        <section aria-labelledby="resultado-transparencia">
          <h2 id="resultado-transparencia" className="consulta-subtitulo">
            Resultados da consulta
          </h2>
          <Tabela resposta={resposta} />
        </section>
        <Paginacao
          meta={resposta.meta}
          base={base}
          busca={"erro" in consulta ? semFiltro : busca}
        />
        {resposta.meta.total > 0 && (
          <Exportar
            secao={secao}
            busca={"erro" in consulta ? semFiltro : busca}
            total={resposta.meta.total}
          />
        )}
      </div>
    </Interna>
  );
}
