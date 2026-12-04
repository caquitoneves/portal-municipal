import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import type {
  AdminMembership,
  TransparencyLoadPreview,
  TransparencyLoadRejection,
  TransparencyLoadSummary,
  TransparencyPublishResult,
} from "@portal/contracts";
import { adminApi, errorMessage, isExpired, rejectionOf, sessionKey } from "../../lib/api.ts";
import { useConfirmar } from "../../lib/confirmar.tsx";
import { Icone } from "../../lib/icone.tsx";
import {
  competenciaLegivel,
  competencias,
  contagem,
  escoposDeclarados,
  lerCabecalho,
  LIMITE_BASE64,
  paraBase64,
  podeCarregar,
  podePublicar,
  pessoa,
  reais,
  rotuloMudanca,
  rotuloSituacao,
  type LinhaEscopo,
} from "./carga.ts";

interface Arquivo {
  nome: string;
  base64: string;
  tabela: string | null;
  unidade: string | null;
}

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

let proximaChave = 1;
const novaLinha = (unidade = ""): LinhaEscopo => ({ chave: proximaChave++, unidade, mes: "" });

/** Carga de transparência do D1: arquivos SIGA → prévia em staging → publicação. */
export default function TransparencyWorkspace({ org }: { org: AdminMembership }) {
  const client = useQueryClient();
  const { confirmar, elemento: dialogoConfirmacao } = useConfirmar();
  const [novaCarga, setNovaCarga] = useState(false);
  const [arquivos, setArquivos] = useState<Arquivo[]>([]);
  const [linhas, setLinhas] = useState<LinhaEscopo[]>(() => [novaLinha()]);
  const [previa, setPrevia] = useState<TransparencyLoadPreview>();
  const [recusa, setRecusa] = useState<TransparencyLoadRejection>();
  const [resultado, setResultado] = useState<TransparencyPublishResult>();
  /** Carga aberta a partir da lista (quem enviou e quando). */
  const [origem, setOrigem] = useState<TransparencyLoadSummary>();
  const [erro, setErro] = useState("");
  const [lendo, setLendo] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const campoArquivos = useId();
  const roles = org.roles ?? [org.role];
  const carregar = roles.some(podeCarregar);
  const publicar = roles.some(podePublicar);

  const naoAutorizado = (falha: unknown) => {
    if (isExpired(falha)) void client.invalidateQueries({ queryKey: sessionKey });
  };
  const chaveLista = ["transparency-loads", org.orgId] as const;
  const lista = useQuery({
    queryKey: chaveLista,
    queryFn: () =>
      adminApi.transparencyLoads(org.orgId).catch((falha: unknown) => {
        naoAutorizado(falha);
        throw falha;
      }),
  });
  const atualizarLista = () => void client.invalidateQueries({ queryKey: chaveLista });
  const abrir = useMutation({
    mutationFn: (carga: TransparencyLoadSummary) =>
      adminApi.transparencyLoad(org.orgId, carga.loadId),
    onMutate: (carga) => setOrigem(carga),
    onSuccess: setPrevia,
    onError: (falha) => {
      naoAutorizado(falha);
      const relatorio = rejectionOf(falha);
      if (relatorio) setRecusa(relatorio);
      else setErro(errorMessage(falha));
    },
  });
  const conferir = useMutation({
    mutationFn: () => {
      const declarado = escoposDeclarados(linhas);
      if ("erro" in declarado) throw new Error(declarado.erro);
      return adminApi.stageTransparency(org.orgId, {
        files: arquivos.map(({ nome, base64 }) => ({ name: nome, base64 })),
        scopes: declarado.escopos,
      });
    },
    onSuccess: (carga) => {
      setOrigem(undefined);
      setPrevia(carga);
      atualizarLista();
    },
    onError: (falha) => {
      naoAutorizado(falha);
      const relatorio = rejectionOf(falha);
      if (relatorio) setRecusa(relatorio);
      else setErro(errorMessage(falha));
    },
  });
  const confirmarPublicacao = useMutation({
    mutationFn: (carga: TransparencyLoadPreview) =>
      adminApi.publishTransparency(org.orgId, carga.loadId, carga.loadHash),
    onSuccess: (publicado) => {
      setResultado(publicado);
      atualizarLista();
    },
    onError: (falha) => {
      naoAutorizado(falha);
      atualizarLista();
      const relatorio = rejectionOf(falha);
      if (relatorio) {
        setRecusa(relatorio);
        setPrevia(undefined);
      } else setErro(errorMessage(falha));
    },
  });
  const ocupado = lendo || conferir.isPending || confirmarPublicacao.isPending || abrir.isPending;

  const etapa = resultado
    ? "resultado"
    : recusa
      ? "recusa"
      : previa
        ? "previa"
        : novaCarga
          ? "envio"
          : "inicio";
  const etapaAnterior = useRef(etapa);
  useEffect(() => {
    if (etapaAnterior.current === etapa) return;
    etapaAnterior.current = etapa;
    titulo.current?.focus();
  }, [etapa]);

  const aguardando = lista.data?.filter((carga) => carga.status === "staged");
  const publicadas = lista.data?.filter((carga) => carga.status === "published").slice(0, 5);
  const superadas = lista.data?.filter((carga) => carga.status === "rejected") ?? [];

  function abrirCarga(carga: TransparencyLoadSummary) {
    setErro("");
    abrir.mutate(carga);
  }

  function recomecar() {
    setNovaCarga(false);
    setArquivos([]);
    setLinhas([novaLinha()]);
    setPrevia(undefined);
    setRecusa(undefined);
    setResultado(undefined);
    setOrigem(undefined);
    setErro("");
  }

  async function escolher(evento: ChangeEvent<HTMLInputElement>) {
    const lista = [...(evento.target.files ?? [])];
    setErro("");
    setLendo(true);
    try {
      const lidos = await Promise.all(
        lista.map(async (arquivo) => {
          const bytes = new Uint8Array(await arquivo.arrayBuffer());
          const cabecalho = lerCabecalho(bytes);
          return {
            nome: arquivo.name,
            base64: paraBase64(bytes),
            tabela: cabecalho?.tabela ?? null,
            unidade: cabecalho?.unidade ?? null,
          };
        }),
      );
      setArquivos(lidos);
      // Sugere uma linha por unidade gestora encontrada nos cabeçalhos.
      const unidades = [...new Set(lidos.flatMap((a) => (a.unidade ? [a.unidade] : [])))].sort();
      if (unidades.length && linhas.every((linha) => !linha.unidade && !linha.mes)) {
        setLinhas(unidades.map((unidade) => novaLinha(unidade)));
      }
    } catch {
      setErro("Não foi possível ler os arquivos escolhidos.");
    } finally {
      setLendo(false);
    }
  }

  const tamanho = arquivos.reduce((total, arquivo) => total + arquivo.base64.length, 0);
  const grandeDemais = tamanho > LIMITE_BASE64;

  async function publicarCarga(carga: TransparencyLoadPreview) {
    const ok = await confirmar({
      titulo: "Publicar no site?",
      texto:
        "As receitas e despesas desta carga vão aparecer no Portal da Transparência para todas as pessoas. Competências já publicadas ganham uma nova versão; a anterior fica no histórico.",
      confirmar: "Publicar no site",
    });
    if (ok) confirmarPublicacao.mutate(carga);
  }

  return (
    <section
      aria-labelledby="transparencia-titulo"
      className="workspace module-workspace carga-transparencia"
    >
      {dialogoConfirmacao}
      {etapa !== "inicio" && (
        <nav className="conteudo-caminho" aria-label="Caminho da carga">
          <span>Gestão municipal</span>
          <span aria-hidden="true">/</span>
          <button type="button" onClick={recomecar} disabled={ocupado}>
            Transparência
          </button>
        </nav>
      )}
      <header className="gestao-cabecalho">
        <div>
          <h1 id="transparencia-titulo" ref={titulo} tabIndex={-1}>
            {etapa === "resultado"
              ? "Carga publicada"
              : etapa === "recusa"
                ? "Carga recusada"
                : etapa === "previa"
                  ? "Prévia da carga"
                  : etapa === "envio"
                    ? "Nova carga SIGA"
                    : "Transparência"}
          </h1>
          {etapa === "inicio" && <p>Gerencie a publicação de receitas e despesas do município.</p>}
          {etapa === "envio" && (
            <p>
              Selecione os arquivos do SIGA e as competências da remessa. O sistema valida os dados
              e gera a prévia para conferência.
            </p>
          )}
          <p className="gestao-demo">Demonstração. Use apenas arquivos fictícios.</p>
        </div>
        {etapa === "inicio" && carregar && (
          <button
            type="button"
            className="botao principal"
            disabled={ocupado}
            onClick={() => {
              setErro("");
              setNovaCarga(true);
            }}
          >
            <Icone nome="plus" /> Nova carga
          </button>
        )}
      </header>
      {erro && (
        <p className="notice error" role="alert">
          {erro}
        </p>
      )}

      {etapa === "inicio" && (
        <>
          {lista.error && (
            <div className="notice error" role="alert">
              {errorMessage(lista.error)}{" "}
              <button
                type="button"
                className="botao secundario"
                onClick={() => void lista.refetch()}
              >
                Tentar novamente
              </button>
            </div>
          )}
          {lista.isPending && <p role="status">Carregando cargas…</p>}
          {lista.data && (
            <div className="carga-paineis">
              <ListaCargas
                titulo="Aguardando publicação"
                descricao={
                  publicar
                    ? "Abra a prévia para conferir os totais e confirmar a publicação no site."
                    : "Estas cargas já foram conferidas e aguardam a confirmação de quem publica."
                }
                vazio="Nenhuma carga aguardando publicação."
                cargas={aguardando ?? []}
                ocupado={ocupado}
                onAbrir={abrirCarga}
              />
              <section className="carga-painel" aria-labelledby="carga-historico">
                <h2 id="carga-historico">Histórico de cargas</h2>
                <ListaCargas
                  titulo="Publicadas recentemente"
                  vazio="Nenhuma carga publicada ainda."
                  cargas={publicadas ?? []}
                  ocupado={ocupado}
                  noHistorico
                />
                {superadas.length > 0 && (
                  <details className="cargas-superadas">
                    <summary>Cargas superadas ({superadas.length})</summary>
                    <ListaCargas
                      titulo="Cargas que precisam ser reenviadas"
                      descricao="Abra o motivo para saber o que conferir antes de preparar uma nova carga."
                      vazio=""
                      cargas={superadas}
                      ocupado={ocupado}
                      onAbrir={abrirCarga}
                      noHistorico
                    />
                  </details>
                )}
              </section>
            </div>
          )}
        </>
      )}

      {etapa === "envio" && carregar && (
        <div className="carga-painel">
          <form
            className="carga-form"
            onSubmit={(evento) => {
              evento.preventDefault();
              setErro("");
              conferir.mutate();
            }}
          >
            <div className="field">
              <label htmlFor={campoArquivos}>Arquivos da remessa (.txt)</label>
              <input
                id={campoArquivos}
                type="file"
                accept=".txt,text/plain"
                multiple
                required
                disabled={ocupado}
                onChange={(evento) => void escolher(evento)}
              />
            </div>
            {arquivos.length > 0 && (
              <table className="tabela">
                <caption>
                  {contagem(arquivos.length, "arquivo escolhido", "arquivos escolhidos")}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Arquivo</th>
                    <th scope="col">Tabela</th>
                    <th scope="col">Unidade gestora</th>
                  </tr>
                </thead>
                <tbody>
                  {arquivos.map((arquivo) => (
                    <tr key={arquivo.nome}>
                      <th scope="row">{arquivo.nome}</th>
                      <td data-rotulo="Tabela">{arquivo.tabela ?? "Cabeçalho não reconhecido"}</td>
                      <td data-rotulo="Unidade gestora">{arquivo.unidade ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {grandeDemais && (
              <p className="notice error" role="alert">
                Os arquivos passam do limite da demonstração (cerca de 700 KB no total). Envie menos
                arquivos por vez.
              </p>
            )}
            <fieldset className="carga-escopos">
              <legend>Unidades gestoras e competências desta carga</legend>
              <p className="muted">
                Só as competências declaradas são atualizadas no site. As demais continuam como
                estão.
              </p>
              {linhas.map((linha, indice) => (
                <div className="carga-escopo" key={linha.chave}>
                  <div className="field">
                    <label htmlFor={"unidade-" + linha.chave}>Unidade gestora</label>
                    <input
                      id={"unidade-" + linha.chave}
                      inputMode="numeric"
                      pattern="\d{1,4}"
                      maxLength={4}
                      required
                      value={linha.unidade}
                      disabled={ocupado}
                      onChange={(evento) =>
                        setLinhas(
                          linhas.map((l) =>
                            l.chave === linha.chave ? { ...l, unidade: evento.target.value } : l,
                          ),
                        )
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={"competencia-" + linha.chave}>Competência (mês e ano)</label>
                    <input
                      id={"competencia-" + linha.chave}
                      type="month"
                      required
                      value={linha.mes}
                      disabled={ocupado}
                      onChange={(evento) =>
                        setLinhas(
                          linhas.map((l) =>
                            l.chave === linha.chave ? { ...l, mes: evento.target.value } : l,
                          ),
                        )
                      }
                    />
                  </div>
                  {linhas.length > 1 && (
                    <button
                      type="button"
                      className="botao pequeno texto"
                      disabled={ocupado}
                      onClick={() => setLinhas(linhas.filter((l) => l.chave !== linha.chave))}
                    >
                      Remover<span className="sr-only"> a linha {indice + 1}</span>
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                className="botao pequeno texto"
                disabled={ocupado}
                onClick={() => setLinhas([...linhas, novaLinha(linhas.at(-1)?.unidade ?? "")])}
              >
                <Icone nome="plus" />
                Outra competência
              </button>
            </fieldset>
            <button
              type="submit"
              className="botao principal"
              disabled={ocupado || !arquivos.length || grandeDemais}
            >
              <Icone nome="check-circle" />
              {conferir.isPending ? "Conferindo…" : lendo ? "Lendo arquivos…" : "Conferir carga"}
            </button>
          </form>
        </div>
      )}

      {etapa === "recusa" && recusa && (
        <div className="carga-recusa">
          <p className="notice error" role="alert">
            {recusa.message} Nada foi gravado, e o que está publicado no site continua igual.
          </p>
          <table className="tabela">
            <caption>O que corrigir antes de enviar de novo</caption>
            <thead>
              <tr>
                <th scope="col">Arquivo</th>
                <th scope="col">Tabela</th>
                <th scope="col">Registro</th>
                <th scope="col">Motivo</th>
              </tr>
            </thead>
            <tbody>
              {recusa.reasons.map((motivo, indice) => (
                <tr key={indice}>
                  <td data-rotulo="Arquivo">{motivo.file ?? "—"}</td>
                  <td data-rotulo="Tabela">{motivo.table ?? "—"}</td>
                  <td data-rotulo="Registro">{motivo.record ?? "—"}</td>
                  <td data-rotulo="Motivo">{motivo.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {etapa === "previa" && previa && (
        <Previa
          previa={previa}
          origem={origem}
          publicar={publicar}
          ocupado={ocupado}
          onPublicar={() => void publicarCarga(previa)}
        />
      )}

      {etapa === "resultado" && resultado && (
        <div className="carga-resultado">
          <p className="notice success" role="status">
            Publicado em {dataHora.format(new Date(resultado.publishedAt))}. A trilha de auditoria
            registrou a confirmação.
          </p>
          <ul>
            {resultado.published.map((escopo) => (
              <li key={escopo.managementUnit + escopo.period}>
                Unidade {escopo.managementUnit}, {competenciaLegivel(escopo.period)}: versão{" "}
                {escopo.revision} no site
              </li>
            ))}
            {resultado.unchanged.map((escopo) => (
              <li key={escopo.managementUnit + escopo.period}>
                Unidade {escopo.managementUnit}, {competenciaLegivel(escopo.period)}: sem mudança
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Previa({
  previa,
  origem,
  publicar,
  ocupado,
  onPublicar,
}: {
  previa: TransparencyLoadPreview;
  origem?: TransparencyLoadSummary;
  publicar: boolean;
  ocupado: boolean;
  onPublicar: () => void;
}) {
  const jaPublicada = previa.status === "published";
  const nadaMuda = previa.scopes.every((escopo) => escopo.change === "unchanged");
  return (
    <div className="carga-previa">
      <p className="notice" role="status">
        {jaPublicada
          ? `Esta carga já foi publicada em ${dataHora.format(new Date(previa.publishedAt!))}. Nada novo foi gravado.`
          : origem
            ? "Enviada por " +
              pessoa(origem.createdBy) +
              " em " +
              dataHora.format(new Date(previa.createdAt)) +
              ". Nada foi publicado ainda: confira os totais abaixo."
            : previa.reused
              ? `Esta carga já tinha sido conferida em ${dataHora.format(new Date(previa.createdAt))}. Nada novo foi gravado.`
              : "Carga conferida. Nada foi publicado ainda: confira os totais abaixo."}
      </p>
      <table className="tabela">
        <caption>Totais por unidade gestora e competência</caption>
        <thead>
          <tr>
            <th scope="col">Unidade e competência</th>
            <th scope="col">No site</th>
            <th scope="col">Receita prevista atualizada</th>
            <th scope="col">Receita arrecadada</th>
            <th scope="col">Empenhado</th>
            <th scope="col">Liquidado</th>
            <th scope="col">Pago</th>
          </tr>
        </thead>
        <tbody>
          {previa.scopes.map((escopo) => (
            <tr key={escopo.managementUnit + escopo.period}>
              <th scope="row">
                Unidade {escopo.managementUnit}, {competenciaLegivel(escopo.period)}
                <span className="muted">
                  {" "}
                  ({contagem(escopo.revenueItems, "item de receita", "itens de receita")},{" "}
                  {contagem(escopo.expenses, "empenho", "empenhos")})
                </span>
              </th>
              <td data-rotulo="No site">
                {jaPublicada ? "Publicada" : rotuloMudanca[escopo.change]}
              </td>
              <td className="valor" data-rotulo="Receita prevista atualizada">
                {reais(escopo.totals.forecast)}
              </td>
              <td className="valor" data-rotulo="Receita arrecadada">
                {reais(escopo.totals.collected)}
              </td>
              <td className="valor" data-rotulo="Empenhado">
                {reais(escopo.totals.committed)}
              </td>
              <td className="valor" data-rotulo="Liquidado">
                {reais(escopo.totals.settled)}
              </td>
              <td className="valor" data-rotulo="Pago">
                {reais(escopo.totals.paid)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <details>
        <summary>Arquivos recebidos ({previa.files.length})</summary>
        <table className="tabela">
          <caption className="sr-only">Arquivos recebidos</caption>
          <thead>
            <tr>
              <th scope="col">Arquivo</th>
              <th scope="col">Tabela</th>
              <th scope="col">Unidade gestora</th>
              <th scope="col">Registros</th>
            </tr>
          </thead>
          <tbody>
            {previa.files.map((arquivo) => (
              <tr key={arquivo.name}>
                <th scope="row">{arquivo.name}</th>
                <td data-rotulo="Tabela">{arquivo.table}</td>
                <td data-rotulo="Unidade gestora">{arquivo.managementUnit}</td>
                <td data-rotulo="Registros">{arquivo.records}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      {!jaPublicada &&
        (publicar ? (
          <button
            type="button"
            className="botao principal"
            disabled={ocupado || nadaMuda}
            onClick={onPublicar}
          >
            <Icone nome="upload-simple" />
            {ocupado ? "Publicando…" : "Publicar no site"}
          </button>
        ) : (
          <p className="aguardando">
            A carga fica na lista Aguardando publicação. Uma pessoa com papel de publicação ou
            administração confere e publica.
          </p>
        ))}
      {!jaPublicada && nadaMuda && (
        <p className="muted">Tudo nesta carga já está publicado; não há o que confirmar.</p>
      )}
    </div>
  );
}

function ListaCargas({
  titulo,
  descricao,
  vazio,
  cargas,
  ocupado,
  onAbrir,
  noHistorico = false,
}: {
  titulo: string;
  descricao?: string;
  vazio: string;
  cargas: TransparencyLoadSummary[];
  noHistorico?: boolean;
  ocupado: boolean;
  onAbrir?: (carga: TransparencyLoadSummary) => void;
}) {
  const id = useId();
  const quando = onAbrir ? "Enviada em" : "Publicada em";
  return (
    <section
      className={noHistorico ? "carga-lista" : "carga-lista carga-painel"}
      aria-labelledby={id}
    >
      {noHistorico ? <h3 id={id}>{titulo}</h3> : <h2 id={id}>{titulo}</h2>}
      {descricao && <p className="muted">{descricao}</p>}
      {!cargas.length ? (
        <p className="muted carga-vazio">{vazio}</p>
      ) : (
        <table className="tabela">
          <caption className="sr-only">
            {titulo}: {contagem(cargas.length, "carga", "cargas")}, mais recentes primeiro
          </caption>
          <thead>
            <tr>
              <th scope="col">Competências</th>
              <th scope="col">Enviada por</th>
              <th scope="col">{quando}</th>
              <th scope="col">Empenhado</th>
              <th scope="col">Situação</th>
              {onAbrir && (
                <th scope="col">
                  <span className="sr-only">Ação</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {cargas.map((carga) => (
              <tr key={carga.loadId}>
                <th scope="row">{competencias(carga.scopes)}</th>
                <td data-rotulo="Enviada por">{pessoa(carga.createdBy)}</td>
                <td data-rotulo={quando} className="data">
                  {dataHora.format(
                    new Date(onAbrir ? carga.createdAt : (carga.publishedAt ?? carga.createdAt)),
                  )}
                </td>
                <td data-rotulo="Empenhado" className="valor">
                  {reais(carga.totals.committed)}
                </td>
                <td data-rotulo="Situação">
                  <span>
                    {rotuloSituacao[carga.status]}
                    {carga.publishedBy && (
                      <span className="muted"> por {pessoa(carga.publishedBy)}</span>
                    )}
                  </span>
                </td>
                {onAbrir && (
                  <td className="acao">
                    <button
                      type="button"
                      className={
                        "botao pequeno " + (carga.status === "staged" ? "principal" : "texto")
                      }
                      disabled={ocupado}
                      onClick={() => onAbrir(carga)}
                    >
                      {carga.status === "staged" ? "Abrir prévia" : "Ver motivo"}
                      <span className="sr-only"> de {competencias(carga.scopes)}</span>
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
