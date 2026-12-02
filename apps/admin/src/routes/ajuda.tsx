import { useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { Icone } from "../lib/icone.tsx";

const articles = import.meta.glob<string>("../../../../rules/help/*.md", {
  eager: true,
  query: "?raw",
  import: "default",
});
const topics = [
  {
    id: "acesso",
    group: "Acesso e configuração",
    description: "Entre no painel e escolha o órgão em que quer trabalhar.",
  },
  {
    id: "aparencia",
    group: "Acesso e configuração",
    description: "Ajuste a marca, a capa, os atalhos e os contatos do portal.",
  },
  {
    id: "publicacao",
    group: "Conteúdo do site",
    description: "Crie rascunhos, envie para revisão e publique páginas e notícias.",
  },
  {
    id: "menus",
    group: "Conteúdo do site",
    description: "Organize os links que aparecem na navegação do portal.",
  },
  {
    id: "servicos",
    group: "Conteúdo do site",
    description: "Atualize a Carta de Serviços e as unidades da prefeitura.",
  },
  {
    id: "transparencia",
    group: "Gestão municipal",
    description: "Confira e publique os dados contábeis do município.",
  },
  {
    id: "diario",
    group: "Gestão municipal",
    description: "Prepare matérias, feche edições e publique erratas.",
  },
  {
    id: "licitacoes",
    group: "Gestão municipal",
    description: "Valide um pacote de contratação e acompanhe o recibo local.",
  },
  {
    id: "radar",
    group: "Gestão municipal",
    description: "Confira evidências, pendências e o impacto das correções.",
  },
  {
    id: "sic",
    group: "Atendimento ao cidadão",
    description: "Responda aos pedidos de informação e acompanhe os prazos.",
  },
  {
    id: "ouvidoria",
    group: "Atendimento ao cidadão",
    description: "Acompanhe manifestações e registre a resposta.",
  },
  {
    id: "protocolo",
    group: "Atendimento ao cidadão",
    description: "Tramite um requerimento entre setores e registre o despacho.",
  },
] as const;
const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

function articleFor(id: string) {
  const source = articles["../../../../rules/help/" + id + ".md"] ?? "";
  const lines = source.trim().split(/\r?\n/);
  return {
    title: lines[0]?.replace(/^# +/, "") ?? "",
    blocks: lines.slice(1).join("\n").trim().split(/\n\n+/).filter(Boolean),
  };
}

export default function Ajuda({ standalone = false }: { standalone?: boolean }) {
  const { article } = useParams({ strict: false }) as { article?: string };
  const [query, setQuery] = useState("");
  const selected = topics.find((topic) => topic.id === article);
  const content = selected ? articleFor(selected.id) : null;
  const words = fold(query.trim()).split(/\s+/).filter(Boolean);
  const matches = topics.filter((topic) => {
    const body = articleFor(topic.id);
    return words.every((word) =>
      fold([topic.group, topic.description, body.title, ...body.blocks].join(" ")).includes(word),
    );
  });
  const groups = [...new Set(matches.map((topic) => topic.group))];

  return (
    <section className="help-center workspace module-workspace" aria-labelledby="help-title">
      {standalone && (
        <Link className="help-back" to="/">
          Voltar ao painel
        </Link>
      )}
      {content && (
        <Link className="help-back" to="/ajuda">
          ← Central de Ajuda
        </Link>
      )}
      {content ? (
        <>
          <header className="help-hero">
            <p>{selected?.group}</p>
            <h1 id="help-title">{content.title}</h1>
          </header>
          <article className="help-reading">
            {content.blocks.map((block, index) => {
              if (block.startsWith("## ")) return <h2 key={index}>{block.slice(3)}</h2>;
              if (block.startsWith("- "))
                return (
                  <ul key={index}>
                    {block.split("\n").map((line) => (
                      <li key={line}>{line.slice(2)}</li>
                    ))}
                  </ul>
                );
              return <p key={index}>{block}</p>;
            })}
          </article>
        </>
      ) : (
        <>
          <header className="help-hero">
            <h1 id="help-title">Central de Ajuda</h1>
            <p>
              Encontre guias para publicar conteúdo, atender cidadãos e operar os módulos do Portal
              Municipal.
            </p>
            <label className="help-search" htmlFor="help-search-input">
              <span>Buscar na Central de Ajuda</span>
              <span className="help-search-field">
                <Icone nome="magnifying-glass" />
                <input
                  id="help-search-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  type="search"
                  placeholder="Ex.: publicar notícia ou tramitar protocolo"
                />
              </span>
            </label>
          </header>
          {article && (
            <p className="help-status">Artigo indisponível. Encontre o assunto na lista abaixo.</p>
          )}
          {query.trim() && (
            <p role="status" className="help-status">
              {matches.length === 0
                ? "Nenhum guia encontrado. Tente outra palavra."
                : matches.length === 1
                  ? "1 guia encontrado."
                  : matches.length + " guias encontrados."}
            </p>
          )}
          <div className="help-groups">
            {groups.map((group) => (
              <section className="help-group" key={group}>
                <h2>{group}</h2>
                <ul>
                  {matches
                    .filter((topic) => topic.group === group)
                    .map((topic) => (
                      <li key={topic.id}>
                        <Link
                          to="/ajuda/$article"
                          params={{ article: topic.id }}
                          className="help-guide"
                        >
                          <div>
                            <strong>{articleFor(topic.id).title}</strong>
                            <p>{topic.description}</p>
                          </div>
                          <span aria-hidden="true">→</span>
                        </Link>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
