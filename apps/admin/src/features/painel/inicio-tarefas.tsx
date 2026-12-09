import { useQueries } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { AdminMembership, AdminSiteEntry, SiteKind } from "@portal/contracts";
import { ModuleLoading } from "../module-header.tsx";
import { adminApi, errorMessage } from "../../lib/api.ts";
import { Icone } from "../../lib/icone.tsx";
import { ordenarPorAtencao, podeEditar, proximaAcao, temPapelDePublicar } from "../site/acoes.ts";
import { displayDate } from "../site/fields.ts";
import { Situacao } from "../site/status.tsx";
import { InicioGestao } from "./inicio-gestao.tsx";

const tipos: { kind: SiteKind; nome: string }[] = [
  { kind: "news", nome: "Notícia" },
  { kind: "page", nome: "Página" },
  { kind: "service", nome: "Serviço" },
  { kind: "org-unit", nome: "Secretaria" },
];

type Item = AdminSiteEntry & { tipo: SiteKind; nomeTipo: string };

function Acao({ item, org, userId }: { item: Item; org: AdminMembership; userId: string }) {
  const acao = proximaAcao(item, org.roles ?? org.role, userId);
  if (acao.tipo === "aguardando") return <span className="aguardando">{acao.rotulo}</span>;
  return (
    <Link
      className={"botao pequeno " + (acao.tipo === "revisar" ? "principal" : "texto")}
      to="/conteudo/$kind"
      params={{ kind: item.tipo }}
      search={{ item: item.id }}
    >
      {acao.rotulo}
    </Link>
  );
}

/** Uma seção da tela inicial: título com a contagem e uma tabela curta (até 5 itens). */
function Secao({
  titulo,
  id,
  itens,
  vazio,
  org,
  userId,
  comData = false,
}: {
  titulo: string;
  id: string;
  itens: Item[];
  vazio: string;
  org: AdminMembership;
  userId: string;
  comData?: boolean;
}) {
  return (
    <section id={id} tabIndex={-1} className="secao" aria-labelledby={id + "-title"}>
      <h2 id={id + "-title"}>
        {titulo} <span className="contagem">({itens.length})</span>
      </h2>
      {itens.length ? (
        <table className="tabela">
          <thead>
            <tr>
              <th scope="col">Título</th>
              <th scope="col">Tipo</th>
              <th scope="col">{comData ? "Publicação" : "Situação"}</th>
              <th scope="col">
                <span className="sr-only">Ação</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {itens.slice(0, 5).map((item) => (
              <tr key={item.tipo + item.id}>
                <th scope="row">{item.payload.title}</th>
                <td>{item.nomeTipo}</td>
                <td className={comData ? "data" : undefined}>
                  {comData && item.publishedAt ? (
                    displayDate.format(new Date(item.publishedAt))
                  ) : (
                    <Situacao state={item.state} />
                  )}
                </td>
                <td className="acao">
                  <Acao item={item} org={org} userId={userId} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="vazio">{vazio}</p>
      )}
    </section>
  );
}

/** Fila editorial do órgão e atalhos para as tarefas mais frequentes. */
export default function PainelInicio({ org, userId }: { org: AdminMembership; userId: string }) {
  const consultas = useQueries({
    queries: tipos.map(({ kind }) => ({
      queryKey: ["content", org.orgId, kind],
      queryFn: () => adminApi.list(org.orgId, kind),
    })),
  });
  const carregando = consultas.some((c) => c.isPending);
  const erro = consultas.find((consulta) => consulta.isError)?.error;
  const todos: Item[] = ordenarPorAtencao(
    consultas.flatMap((c, i) =>
      (c.data ?? []).map((entry) => ({ ...entry, tipo: tipos[i]!.kind, nomeTipo: tipos[i]!.nome })),
    ),
  );
  const revisao = todos.filter((item) => item.state === "review");
  const rascunhos = todos.filter((item) => item.state === "draft");
  const publicados = todos
    .filter((item) => item.publishedAt)
    .sort((a, b) => b.publishedAt!.localeCompare(a.publishedAt!));
  const edita = podeEditar(org.roles ?? org.role);
  const publica = temPapelDePublicar(org.roles ?? org.role);
  const ultima = publicados[0];
  // A Administração vê também o que pede atenção nos módulos de gestão.
  const administra = (org.roles ?? [org.role]).includes("admin");
  const resumo =
    publica && revisao.length
      ? (revisao.length === 1 ? "Há 1 conteúdo" : `Há ${revisao.length} conteúdos`) +
        " aguardando a sua revisão."
      : edita
        ? "Tudo o que você salva fica como rascunho até alguém publicar no site."
        : "Acompanhe as publicações e a fila de revisão.";

  return (
    <section
      aria-labelledby="titulo-inicio"
      className="workspace module-workspace inicio-workspace"
    >
      <header className="inicio-hero">
        <div className="inicio-intro">
          <h1 id="titulo-inicio">Início</h1>
          <p>
            {carregando
              ? "Consultando a fila editorial…"
              : erro
                ? "A fila editorial está indisponível."
                : resumo}
          </p>
          {edita && (
            <div className="cabeca-acoes">
              <Link
                className="botao principal"
                to="/conteudo/$kind"
                params={{ kind: "news" }}
                search={{ novo: 1 }}
              >
                <Icone nome="plus" /> Nova notícia
              </Link>
              <Link
                className="botao secundario"
                to="/conteudo/$kind"
                params={{ kind: "page" }}
                search={{}}
              >
                Editar página
              </Link>
              <Link
                className="botao secundario"
                to="/conteudo/$kind"
                params={{ kind: "service" }}
                search={{}}
              >
                Atualizar serviço
              </Link>
            </div>
          )}
        </div>
        {!carregando && !erro && (
          <aside className="inicio-publicacao" aria-labelledby="ultima-publicacao">
            <h2 id="ultima-publicacao">Última publicação</h2>
            {ultima?.publishedAt ? (
              <>
                <p>{ultima.payload.title}</p>
                <time dateTime={ultima.publishedAt}>
                  {ultima.nomeTipo} · {displayDate.format(new Date(ultima.publishedAt))}
                </time>
              </>
            ) : (
              <p>Nenhum conteúdo publicado.</p>
            )}
          </aside>
        )}
      </header>
      {administra && <InicioGestao org={org} />}
      {carregando && <ModuleLoading>Carregando a fila editorial…</ModuleLoading>}
      {erro && (
        <div className="notice error">
          <p role="alert">{errorMessage(erro)}</p>
          <button
            className="botao secundario"
            onClick={() => {
              for (const consulta of consultas) if (consulta.isError) void consulta.refetch();
            }}
          >
            Tentar novamente
          </button>
        </div>
      )}
      {!carregando && !erro && (
        <>
          {administra && (
            <div className="secao inicio-conteudo-titulo">
              <h2>Conteúdo do site</h2>
            </div>
          )}
          <nav aria-label="Resumo da fila editorial" className="inicio-resumo">
            <a
              href="#fila-revisao"
              className={publica && revisao.length ? "inicio-prioridade" : undefined}
            >
              <span>{publica ? "Aguardando revisão" : "Enviados para revisão"}</span>
              <strong>{revisao.length}</strong>
            </a>
            {edita && (
              <a href="#fila-rascunhos">
                <span>Rascunhos</span>
                <strong>{rascunhos.length}</strong>
              </a>
            )}
            <a href="#publicacoes-recentes">
              <span>Publicados</span>
              <strong>{publicados.length}</strong>
            </a>
          </nav>
          <Secao
            titulo={publica ? "Aguardando revisão" : "Enviados para revisão"}
            id="fila-revisao"
            itens={revisao}
            vazio="Nada aguardando revisão."
            org={org}
            userId={userId}
          />
          {edita && (
            <Secao
              titulo="Rascunhos"
              id="fila-rascunhos"
              itens={rascunhos}
              vazio="Nenhum rascunho."
              org={org}
              userId={userId}
            />
          )}
          <Secao
            titulo="Publicado recentemente"
            id="publicacoes-recentes"
            itens={publicados}
            vazio="Nada publicado ainda."
            org={org}
            userId={userId}
            comData
          />
        </>
      )}
    </section>
  );
}
