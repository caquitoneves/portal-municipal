import { Link, useParams } from "@tanstack/react-router";

const articles = import.meta.glob<string>("../../../../rules/help/*.md", {
  eager: true,
  query: "?raw",
  import: "default",
});
const topics = ["acesso", "publicacao", "menus", "servicos", "aparencia", "transparencia"] as const;
export type HelpTopic = (typeof topics)[number];

function articleFor(topic: HelpTopic) {
  const source = articles["../../../../rules/help/" + topic + ".md"] ?? "";
  const lines = source.trim().split(/\r?\n/);
  return {
    title: lines[0]?.replace(/^# +/, "") ?? "",
    blocks: lines.slice(1).join("\n").trim().split(/\n\n+/),
  };
}

export function HelpLink({ article }: { article: HelpTopic }) {
  return (
    <Link to="/ajuda/$article" params={{ article }}>
      Ajuda desta tela
    </Link>
  );
}

export function Ajuda() {
  const { article } = useParams({ strict: false }) as { article?: string };
  const selected = topics.find((topic) => topic === article);
  const content = selected ? articleFor(selected) : null;
  return (
    <main className="main help-main" id="conteudo">
      <nav aria-label="Navegação da central de ajuda" className="help-nav">
        <Link to="/">Voltar ao painel</Link>
        {article && <Link to="/ajuda">Todos os artigos</Link>}
      </nav>
      <article className="panel padded help-article">
        <h1>{content?.title ?? "Central de ajuda"}</h1>
        {article && !content && <p>Artigo indisponível. Consulte os artigos abaixo.</p>}
        {content ? (
          content.blocks.filter(Boolean).map((block) => {
            if (block.startsWith("## ")) return <h2 key={block}>{block.slice(3)}</h2>;
            if (block.startsWith("- "))
              return (
                <ul key={block}>
                  {block.split("\n").map((line) => (
                    <li key={line}>{line.slice(2)}</li>
                  ))}
                </ul>
              );
            return <p key={block}>{block}</p>;
          })
        ) : (
          <ul>
            {topics.map((topic) => (
              <li key={topic}>
                <Link to="/ajuda/$article" params={{ article: topic }}>
                  {articleFor(topic).title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </article>
    </main>
  );
}
