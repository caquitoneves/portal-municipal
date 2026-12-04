import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearch } from "@tanstack/react-router";
import { SearchEmpty } from "@portal/ui";
import { Icone } from "../lib/icone.tsx";
import type { NomeIcone } from "../lib/icones-dados.ts";

const articles = import.meta.glob<string>("../../../../rules/help/*.md", {
  eager: true,
  query: "?raw",
  import: "default",
});
const topics = [
  {
    id: "acesso",
    group: "Acesso e configuração",
    description: "Acesse o painel da sua prefeitura e consulte como liberar sua conta.",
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
const categories: Record<(typeof topics)[number]["group"], { id: string; icon: NomeIcone }> = {
  "Acesso e configuração": { id: "acesso", icon: "house-line" },
  "Conteúdo do site": { id: "conteudo", icon: "file-text" },
  "Gestão municipal": { id: "gestao", icon: "briefcase" },
  "Atendimento ao cidadão": { id: "atendimento", icon: "chat-circle-text" },
};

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

function inlineText(text: string) {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part, index) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <strong key={index}>{part.slice(2, -2)}</strong>
      ) : (
        part
      ),
    );
}

export default function Ajuda({ standalone = false }: { standalone?: boolean }) {
  const { article } = useParams({ strict: false }) as { article?: string };
  const { q } = useSearch({ strict: false }) as { q?: string };
  const [query, setQuery] = useState(q ?? "");
  const searchInput = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const selected = topics.find((topic) => topic.id === article);
  const content = selected ? articleFor(selected.id) : null;
  const related = selected
    ? topics.filter((topic) => topic.group === selected.group && topic.id !== selected.id)
    : [];
  const terms = fold(query.trim()).split(/\s+/).filter(Boolean);
  const matches = topics.filter((topic) => {
    const body = articleFor(topic.id);
    const text = fold([topic.group, topic.description, body.title, ...body.blocks].join(" "));
    return terms.every((term) => text.includes(term));
  });
  const groups = [...new Set(matches.map((topic) => topic.group))];

  useEffect(() => {
    if (article) heading.current?.focus({ preventScroll: true });
  }, [article]);

  return (
    <section className="help-center workspace module-workspace" aria-labelledby="help-title">
      {(standalone || content) && (
        <nav className="help-path" aria-label="Navegação da Central de Ajuda">
          {standalone && <Link to="/">Voltar ao painel</Link>}
          {content && (
            <>
              {standalone && <span aria-hidden="true">/</span>}
              <Link to="/ajuda" search={{ q }}>
                Central de Ajuda
              </Link>
              <span aria-hidden="true">/</span>
              <span>{selected?.group}</span>
            </>
          )}
        </nav>
      )}
      {content ? (
        <>
          <header className="help-article-heading">
            <h1 id="help-title" ref={heading} tabIndex={-1}>
              {content.title}
            </h1>
          </header>
          <div className="help-article-layout">
            <article className="help-reading" aria-labelledby="help-title">
              {content.blocks.map((block, index) => {
                if (block.startsWith("## ")) return <h2 key={index}>{block.slice(3)}</h2>;
                if (block.startsWith("- "))
                  return (
                    <ul key={index}>
                      {block.split("\n").map((line) => (
                        <li key={line}>{inlineText(line.slice(2))}</li>
                      ))}
                    </ul>
                  );
                return <p key={index}>{inlineText(block)}</p>;
              })}
            </article>
            <aside className="help-related" aria-labelledby="help-related-title">
              <h2 id="help-related-title">Guias relacionados</h2>
              <ul>
                {related.map((topic) => (
                  <li key={topic.id}>
                    <Link to="/ajuda/$article" params={{ article: topic.id }} search={{ q }}>
                      {articleFor(topic.id).title}
                    </Link>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        </>
      ) : (
        <>
          <header className="help-hero">
            <h1 id="help-title" ref={heading} tabIndex={-1}>
              Central de Ajuda
            </h1>
            <p>
              Consulte os guias do Portal Municipal, do acesso ao painel à publicação e ao
              atendimento.
            </p>
            <div className="help-search">
              <label htmlFor="help-search-input">Buscar na Central de Ajuda</label>
              <div className="help-search-field">
                <Icone nome="magnifying-glass" />
                <input
                  id="help-search-input"
                  ref={searchInput}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  type="search"
                  placeholder="Ex.: publicar notícia"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      searchInput.current?.focus();
                    }}
                  >
                    Limpar
                  </button>
                )}
              </div>
            </div>
          </header>
          {article && (
            <p className="help-status">
              Guia indisponível. Busque pelo assunto ou consulte as categorias abaixo.
            </p>
          )}
          <div role="status" className="help-status">
            {terms.length > 0 &&
              (matches.length === 0 ? (
                <SearchEmpty message="Nenhum guia encontrado. Tente outra palavra." />
              ) : matches.length === 1 ? (
                "1 guia encontrado."
              ) : (
                matches.length + " guias encontrados."
              ))}
          </div>
          <div className="help-groups">
            {groups.map((group) => {
              const category = categories[group];
              return (
                <section
                  className="help-group"
                  key={group}
                  aria-labelledby={"help-group-" + category.id}
                >
                  <header className="help-group-heading">
                    <span>
                      <Icone nome={category.icon} />
                    </span>
                    <h2 id={"help-group-" + category.id}>{group}</h2>
                  </header>
                  <ul>
                    {matches
                      .filter((topic) => topic.group === group)
                      .map((topic) => (
                        <li key={topic.id}>
                          <Link
                            to="/ajuda/$article"
                            params={{ article: topic.id }}
                            search={{ q: query.trim() || undefined }}
                            className="help-guide"
                          >
                            <div>
                              <strong>{articleFor(topic.id).title}</strong>
                              <p>{topic.description}</p>
                            </div>
                            <span className="help-chevron" aria-hidden="true" />
                          </Link>
                        </li>
                      ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
