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
  const carregar = podeCarregar(org.role);
  const publicar = podePublicar(org.role);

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

  // Leva o foco ao título de cada nova etapa, para leitor de tela e teclado.
  const etapa = resultado ? "resultado" : recusa ? "recusa" : previa ? "previa" : "envio";
  useEffect(() => {
    if (etapa !== "envio") titulo.current?.focus();
  }, [etapa]);

  function recomecar() {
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
      <div className="cabeca module-hero">
        <div>
          {etapa !== "envio" && (
            <button type="button" className="voltar" onClick={recomecar} disabled={ocupado}>
              ← Cargas de transparência
            </button>
          )}
          <h1 id="transparencia-titulo" ref={titulo} tabIndex={-1}>
            {etapa === "resultado"
              ? "Carga publicada"
              : etapa === "recusa"
                ? "Carga recusada"
                : etapa === "previa"
                  ? "Prévia da carga"
                  : "Transparência"}
          </h1>
          {etapa === "envio" && (
            <p>
              Os arquivos que o sistema contábil gera para o TCM-BA (SIGA) passam por uma prévia
              antes de ir para o site. Quem edita envia e confere; quem publica abre a prévia e
              confirma.
            </p>
          )}
        </div>
      </div>
      <p className="aviso demo" role="note">
        Demonstração: use apenas arquivos fictícios.
      </p>
      {erro && (
        <p className="notice error" role="alert">
          {erro}
        </p>
      )}

      {etapa === "envio" && (
        <ListaCargas
          titulo="Aguardando publicação"
          vazio="Nenhuma carga aguardando publicação."
          cargas={lista.data?.filter((carga) => carga.status !== "published")}
          carregando={lista.isPending}
          erro={lista.error ? errorMessage(lista.error) : ""}
          onTentar={() => void lista.refetch()}
          ocupado={ocupado}
          onAbrir={(carga) => {
            setErro("");
            abrir.mutate(carga);
          }}
        />
      )}

      {etapa === "envio" &&
        (carregar ? (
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
        ) : (
          <p className="notice" role="status">
            As cargas são enviadas por quem tem papel de edição ou administração. Abra uma carga
            aguardando publicação para conferir os totais e publicar.
          </p>
        ))}

      {etapa === "envio" && (
        <ListaCargas
          titulo="Publicadas recentemente"
          vazio="Nenhuma carga publicada ainda."
          cargas={lista.data?.filter((carga) => carga.status === "published").slice(0, 5)}
          carregando={lista.isPending}
          erro=""
          onTentar={() => void lista.refetch()}
          ocupado={ocupado}
        />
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
  vazio,
  cargas,
  carregando,
  erro,
  onTentar,
  ocupado,
  onAbrir,
}: {
  titulo: string;
  vazio: string;
  cargas: TransparencyLoadSummary[] | undefined;
  carregando: boolean;
  erro: string;
  onTentar: () => void;
  ocupado: boolean;
  onAbrir?: (carga: TransparencyLoadSummary) => void;
}) {
  const id = useId();
  const quando = onAbrir ? "Enviada em" : "Publicada em";
  return (
    <section className="carga-lista" aria-labelledby={id}>
      <h2 id={id}>{titulo}</h2>
      {carregando && <p role="status">Carregando cargas…</p>}
      {erro && (
        <div className="notice error" role="alert">
          {erro}{" "}
          <button type="button" className="botao pequeno texto" onClick={onTentar}>
            Tentar novamente
          </button>
        </div>
      )}
      {cargas && !cargas.length && <p className="muted">{vazio}</p>}
      {cargas && cargas.length > 0 && (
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
