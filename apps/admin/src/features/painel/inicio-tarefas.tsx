import { useQueries } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { AdminMembership, AdminSiteEntry, SiteKind } from "@portal/contracts";
import { adminApi } from "../../lib/api.ts";
import { Icone } from "../../lib/icone.tsx";
import { ordenarPorAtencao, podeEditar, proximaAcao, temPapelDePublicar } from "../site/acoes.ts";
import { displayDate } from "../site/fields.ts";
import { Situacao } from "../site/status.tsx";

const tipos: { kind: SiteKind; nome: string }[] = [
  { kind: "news", nome: "Notícia" },
  { kind: "page", nome: "Página" },
  { kind: "service", nome: "Serviço" },
  { kind: "org-unit", nome: "Secretaria" },
];

type Item = AdminSiteEntry & { tipo: SiteKind; nomeTipo: string };

function Acao({ item, org, userId }: { item: Item; org: AdminMembership; userId: string }) {
  const acao = proximaAcao(item, org.role, userId);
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
    <section className="secao" aria-labelledby={id}>
      <h2 id={id}>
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

/** Tela inicial do painel: o que fazer agora, sem caixas nem destaques decorativos. */
export default function PainelInicio({ org, userId }: { org: AdminMembership; userId: string }) {
  const consultas = useQueries({
    queries: tipos.map(({ kind }) => ({
      queryKey: ["content", org.orgId, kind],
      queryFn: () => adminApi.list(org.orgId, kind),
    })),
  });
  const carregando = consultas.some((c) => c.isPending);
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
  const edita = podeEditar(org.role);
  const publica = temPapelDePublicar(org.role);
  const ultima = publicados[0];
  const resumo =
    publica && revisao.length
      ? (revisao.length === 1 ? "Há 1 conteúdo" : `Há ${revisao.length} conteúdos`) +
        " aguardando a sua revisão."
      : edita
        ? "Tudo o que você salva fica como rascunho até alguém publicar no site."
        : "Nada aguardando revisão no momento.";

  return (
    <section aria-labelledby="titulo-inicio" className="workspace module-workspace">
      <div className="cabeca module-hero">
        <div>
          <h1 id="titulo-inicio">Início</h1>
          <p>{resumo}</p>
        </div>
        {edita && (
          <div className="cabeca-acoes">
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
            <Link
              className="botao principal"
              to="/conteudo/$kind"
              params={{ kind: "news" }}
              search={{ novo: 1 }}
            >
              <Icone nome="plus" />
              Nova notícia
            </Link>
          </div>
        )}
      </div>
      <p className="situacao-site">
        <strong>Site no ar.</strong>{" "}
        {ultima
          ? `Última publicação em ${displayDate.format(new Date(ultima.publishedAt!))}: “${ultima.payload.title}”.`
          : "Nada publicado ainda."}
      </p>
      {carregando ? (
        <p role="status">Carregando…</p>
      ) : (
        <>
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
