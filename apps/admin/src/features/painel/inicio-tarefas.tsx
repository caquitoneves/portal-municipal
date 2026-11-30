import { useQueries } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { AdminMembership, AdminSiteEntry, SiteKind } from "@portal/contracts";
import { adminApi } from "../../lib/api.ts";
import { Icone } from "../../lib/icone.tsx";
import type { NomeIcone } from "../../lib/icones-dados.ts";
import { podeEditar, proximaAcao, temPapelDePublicar } from "../site/acoes.ts";
import { displayDate } from "../site/fields.ts";
import { Situacao } from "../site/status.tsx";

const tipos: { kind: SiteKind; nome: string }[] = [
  { kind: "news", nome: "Notícia" },
  { kind: "page", nome: "Página" },
  { kind: "service", nome: "Serviço" },
  { kind: "org-unit", nome: "Secretaria" },
];

type Item = AdminSiteEntry & { tipo: SiteKind; nomeTipo: string };

function Linha({ item, org, userId }: { item: Item; org: AdminMembership; userId: string }) {
  const acao = proximaAcao(item, org.role, userId);
  const quando = item.publishedAt
    ? "publicado em " + displayDate.format(new Date(item.publishedAt))
    : "";
  return (
    <li>
      <span className="titulo">
        {item.payload.title}
        <span className="meta">
          {item.nomeTipo}
          {quando && " · " + quando}
        </span>
      </span>
      <Situacao state={item.state} />
      {acao.tipo === "aguardando" ? (
        <span className="aguardando">{acao.rotulo}</span>
      ) : (
        <Link
          className={"botao pequeno " + (acao.tipo === "revisar" ? "principal" : "secundario")}
          to="/conteudo/$kind"
          params={{ kind: item.tipo }}
          search={{ item: item.id }}
        >
          {acao.rotulo}
        </Link>
      )}
    </li>
  );
}

function Bloco({
  titulo,
  icone,
  itens,
  vazio,
  org,
  userId,
}: {
  titulo: string;
  icone: NomeIcone;
  itens: Item[];
  vazio: string;
  org: AdminMembership;
  userId: string;
}) {
  const id = "bloco-" + icone;
  return (
    <section className="cartao" aria-labelledby={id}>
      <h2 id={id}>
        <Icone nome={icone} />
        {titulo}
        {itens.length > 0 && <span className="contador">{itens.length}</span>}
      </h2>
      {itens.length ? (
        <ul className="lista">
          {itens.slice(0, 5).map((item) => (
            <Linha key={item.id} item={item} org={org} userId={userId} />
          ))}
        </ul>
      ) : (
        <p className="vazio">{vazio}</p>
      )}
    </section>
  );
}

/** Tela inicial do painel (V8): tarefas mais comuns e o que espera revisão. */
export default function PainelInicio({ org, userId }: { org: AdminMembership; userId: string }) {
  const consultas = useQueries({
    queries: tipos.map(({ kind }) => ({
      queryKey: ["content", org.orgId, kind],
      queryFn: () => adminApi.list(org.orgId, kind),
    })),
  });
  const carregando = consultas.some((c) => c.isPending);
  const todos: Item[] = consultas.flatMap((c, i) =>
    (c.data ?? []).map((entry) => ({ ...entry, tipo: tipos[i]!.kind, nomeTipo: tipos[i]!.nome })),
  );
  const revisao = todos.filter((item) => item.state === "review");
  const rascunhos = todos.filter((item) => item.state === "draft");
  const publicados = todos
    .filter((item) => item.publishedAt)
    .sort((a, b) => b.publishedAt!.localeCompare(a.publishedAt!));
  const edita = podeEditar(org.role);
  const ultima = publicados[0];

  return (
    <section aria-labelledby="titulo-inicio">
      <div className="cabeca">
        <div>
          <h1 id="titulo-inicio">O que você quer fazer hoje?</h1>
          <p>
            {edita
              ? "Tudo o que você salva fica como rascunho até alguém publicar no site."
              : "Revise o que a equipe enviou e publique no site."}
          </p>
        </div>
      </div>
      {edita && (
        <ul className="tarefas">
          <li>
            <Link
              className="tarefa"
              to="/conteudo/$kind"
              params={{ kind: "news" }}
              search={{ novo: 1 }}
            >
              <Icone nome="newspaper" />
              <strong>Publicar notícia</strong>
              <span>Escrever uma notícia com foto e enviar para revisão.</span>
            </Link>
          </li>
          <li>
            <Link className="tarefa" to="/conteudo/$kind" params={{ kind: "page" }} search={{}}>
              <Icone nome="pencil-simple" />
              <strong>Editar página</strong>
              <span>Atualizar textos como História, Secretarias e Contatos.</span>
            </Link>
          </li>
          <li>
            <Link className="tarefa" to="/conteudo/$kind" params={{ kind: "service" }} search={{}}>
              <Icone nome="list-checks" />
              <strong>Atualizar serviço</strong>
              <span>Mudar prazo, documentos ou local de um serviço da Carta.</span>
            </Link>
          </li>
        </ul>
      )}
      {carregando ? (
        <p role="status">Carregando…</p>
      ) : (
        <div className="duas">
          <div className="pilha">
            <Bloco
              titulo={temPapelDePublicar(org.role) ? "Aguardando revisão" : "Enviados para revisão"}
              icone="clock"
              itens={revisao}
              vazio="Nada aguardando revisão."
              org={org}
              userId={userId}
            />
            {edita && (
              <Bloco
                titulo="Rascunhos"
                icone="pencil-simple"
                itens={rascunhos}
                vazio="Nenhum rascunho."
                org={org}
                userId={userId}
              />
            )}
          </div>
          <div className="pilha">
            <section className="cartao" aria-labelledby="titulo-site">
              <h2 id="titulo-site">
                <Icone nome="eye" />
                Seu site hoje
              </h2>
              <div className="site-hoje">
                <p className="no-ar">No ar</p>
                {ultima && (
                  <p>
                    Última publicação: {displayDate.format(new Date(ultima.publishedAt!))}, “
                    {ultima.payload.title}”.
                  </p>
                )}
              </div>
            </section>
            <Bloco
              titulo="Publicado recentemente"
              icone="check-circle"
              itens={publicados}
              vazio="Nada publicado ainda."
              org={org}
              userId={userId}
            />
          </div>
        </div>
      )}
    </section>
  );
}
