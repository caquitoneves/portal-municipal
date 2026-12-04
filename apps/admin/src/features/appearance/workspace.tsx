import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import {
  appearanceSchema,
  brasaoMediaTypeSchema,
  derivarDestaque,
  derivarTons,
  iconesServico,
  linkAparenciaSchema,
  modulosBarra,
  siteMediaTypeSchema,
  type AdminAppearance,
  type AdminMembership,
  type Appearance,
  type Icone as NomeServico,
} from "@portal/contracts";
import { adminApi, errorMessage, isExpired, sessionKey } from "../../lib/api.ts";
import { useConfirmar } from "../../lib/confirmar.tsx";
import { Icone } from "../../lib/icone.tsx";
import type { NomeIcone } from "../../lib/icones-dados.ts";
import { Etiqueta } from "../site/status.tsx";

const nomesIcones: Record<NomeServico, string> = {
  heartbeat: "Saúde",
  "graduation-cap": "Educação",
  receipt: "Imposto ou boleto",
  "house-line": "Casa ou obra",
  "hand-heart": "Assistência",
  briefcase: "Trabalho",
  leaf: "Meio ambiente",
  bus: "Transporte",
  files: "Documentos",
  "calendar-check": "Agendamento",
  "file-text": "Formulário",
  certificate: "Certidão",
  "chat-circle-text": "Atendimento",
  megaphone: "Aviso",
  storefront: "Empresa",
  gavel: "Licitação",
};

async function encodeFile(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function mover<T>(lista: T[], de: number, para: number): T[] {
  if (para < 0 || para >= lista.length) return lista;
  const copia = [...lista];
  const [item] = copia.splice(de, 1);
  copia.splice(para, 0, item!);
  return copia;
}

/** Erro de link em linguagem simples (interno começa com /, externo só https). */
export function erroDeLink(valor: string) {
  if (!valor) return "";
  return linkAparenciaSchema.safeParse(valor).success
    ? ""
    : "Use um endereço do site começando com / ou um endereço que começa com https://.";
}

function CampoLink({
  id,
  rotulo,
  valor,
  onChange,
}: {
  id: string;
  rotulo: string;
  valor: string;
  onChange: (valor: string) => void;
}) {
  const erro = erroDeLink(valor);
  return (
    <div className="field">
      <label htmlFor={id}>{rotulo}</label>
      <input
        id={id}
        value={valor}
        inputMode="url"
        aria-invalid={!!erro || undefined}
        aria-describedby={erro ? id + "-erro" : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {erro && (
        <p className="erro-campo" id={id + "-erro"}>
          {erro}
        </p>
      )}
    </div>
  );
}

/** Botões de ordem: funcionam por teclado (subir e descer), além de remover. */
function Ordem({
  nome,
  indice,
  total,
  minimo,
  onMover,
  onRemover,
}: {
  nome: string;
  indice: number;
  total: number;
  minimo: number;
  onMover: (para: number) => void;
  onRemover: () => void;
}) {
  const quem = nome || "item " + (indice + 1);
  return (
    <div className="ordem" role="group" aria-label={"Ordem de " + quem}>
      <button
        type="button"
        aria-label={"Subir " + quem}
        title="Subir"
        disabled={indice === 0}
        onClick={() => onMover(indice - 1)}
      >
        <Icone nome="caret-up" />
      </button>
      <button
        type="button"
        aria-label={"Descer " + quem}
        title="Descer"
        disabled={indice === total - 1}
        onClick={() => onMover(indice + 1)}
      >
        <Icone nome="caret-down" />
      </button>
      <button
        type="button"
        aria-label={"Remover " + quem}
        title="Remover"
        disabled={total <= minimo}
        onClick={onRemover}
      >
        <Icone nome="trash" />
      </button>
    </div>
  );
}

function SeletorIcone({
  id,
  valor,
  onChange,
}: {
  id: string;
  valor: NomeServico;
  onChange: (valor: NomeServico) => void;
}) {
  return (
    <div className="field icone-campo">
      <label htmlFor={id}>Ícone</label>
      <span className="icone-escolha" aria-hidden="true">
        <Icone nome={valor} />
      </span>
      <select id={id} value={valor} onChange={(e) => onChange(e.target.value as NomeServico)}>
        {iconesServico.map((nome) => (
          <option key={nome} value={nome}>
            {nomesIcones[nome]}
          </option>
        ))}
      </select>
    </div>
  );
}

function Secao({
  titulo,
  icone,
  children,
}: {
  titulo: string;
  icone: NomeIcone;
  children: ReactNode;
}) {
  const id = "secao-" + icone + "-" + titulo.length;
  return (
    <section className="cartao secao-aparencia" aria-labelledby={id}>
      <h2 id={id}>{titulo}</h2>
      <div className="secao-corpo">{children}</div>
    </section>
  );
}

const DESENHO_CIDADE =
  "M0 75Q135 19 257 54T650 38M0 185V136l32-23 31 23v49m7 0v-80h38v80m14 0v-67l31-26 29 26v67m-29-93V68m-7 8h14m41 176v-85l30-23 34 23v18m18 0V92h17V73h22v19h17v93m18 0v-55l29-21 28 21v55m17 0v-48l16-19h55l16 19v48m22 0v-75l27-22 30 22v75m17 0v-92l11-16 12 16v92m14 0v-56l27-20 27 20v56M0 185h650";

/** Prévia ao vivo do topo da home, com as cores e a capa do rascunho. */
function Previa({ draft }: { draft: Appearance }) {
  const tons = derivarTons(draft.corPrincipal);
  const destaque = derivarDestaque(draft.corDestaque);
  const estilo = {
    "--p1": tons.tom1,
    "--p2": tons.tom2,
    "--p3": tons.tom3,
    "--p4": tons.tom4,
    "--pd": destaque.fundo,
    "--ps": destaque.texto,
  } as Record<string, string>;
  return (
    <div className="previa-home" aria-hidden="true" style={estilo}>
      <div className="pv-barra" />
      <div className="pv-cabecalho">
        {draft.marca ? <img src={"/api/admin/site/media/" + draft.marca.assetId} alt="" /> : null}
      </div>
      <div className={"pv-capa pv-" + draft.capa}>
        {draft.capa === "foto" && draft.fotoCapa && (
          <img className="pv-foto" src={"/api/admin/site/media/" + draft.fotoCapa.assetId} alt="" />
        )}
        {draft.capa === "ilustracao" && (
          <svg className="pv-ilustracao" viewBox="0 0 650 190" fill="none" stroke="currentColor">
            <path d={DESENHO_CIDADE} />
          </svg>
        )}
        <div className="pv-busca">
          <span>Encontre os serviços da Prefeitura</span>
          <i />
        </div>
      </div>
      <ul className="pv-mosaico">
        {draft.atalhos.map((a, i) => (
          <li key={i}>
            <Icone nome={a.icone} />
            {a.rotulo}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function AppearanceWorkspace({ org }: { org: AdminMembership }) {
  const client = useQueryClient();
  const result = useQuery({
    queryKey: ["appearance", org.orgId],
    queryFn: () =>
      adminApi.appearance(org.orgId).catch((error) => {
        if (isExpired(error)) void client.invalidateQueries({ queryKey: sessionKey });
        throw error;
      }),
  });
  return (
    <section className="workspace module-workspace" aria-labelledby="appearance-title">
      <div className="cabeca module-hero">
        <div>
          <h1 id="appearance-title">Aparência do site</h1>
          <p>
            Troque a capa, os serviços em destaque e os contatos. As mudanças só aparecem no site
            depois de publicar.
          </p>
        </div>
      </div>
      {result.isPending && <p role="status">Carregando…</p>}
      {result.error && (
        <p className="notice error" role="alert">
          {errorMessage(result.error)}
        </p>
      )}
      {result.data && <AppearanceForm org={org} initial={result.data} />}
    </section>
  );
}

type CampoArquivo = "marca" | "marcaEscura" | "brasao" | "fotoCapa";

function AppearanceForm({ org, initial }: { org: AdminMembership; initial: AdminAppearance }) {
  const client = useQueryClient();
  const orgId = org.orgId;
  const mencer = (org.roles ?? [org.role]).includes("implantacao");
  const [draft, setDraft] = useState(initial.draft);
  const [revision, setRevision] = useState(initial.revision);
  const [dirty, setDirty] = useState(false);
  const [publicado, setPublicado] = useState(
    initial.published !== null &&
      JSON.stringify(initial.published) === JSON.stringify(initial.draft),
  );
  const [issue, setIssue] = useState("");
  const [feedback, setFeedback] = useState("");
  const { confirmar, elemento: dialogo } = useConfirmar();
  const tons = derivarTons(draft.corPrincipal);
  const destaque = derivarDestaque(draft.corDestaque);
  function edit(patch: Partial<Appearance>) {
    setDraft((previous) => ({ ...previous, ...patch }));
    setDirty(true);
    setPublicado(false);
    setFeedback("");
    setIssue("");
  }
  function report(error: unknown) {
    setIssue(errorMessage(error));
    if (isExpired(error)) void client.invalidateQueries({ queryKey: sessionKey });
  }
  const save = useMutation({
    mutationFn: async () => {
      const validated = appearanceSchema.safeParse(draft);
      if (!validated.success)
        throw new Error(validated.error.issues[0]?.message ?? "Confira os campos destacados.");
      return adminApi.saveAppearance(orgId, revision, validated.data);
    },
    onSuccess: (result) => {
      setRevision(result.revision);
      setDraft(result.draft);
      setDirty(false);
      setFeedback("Rascunho salvo. O site só muda depois de publicar.");
      void client.invalidateQueries({ queryKey: ["appearance", orgId] });
    },
    onError: report,
  });
  const publish = useMutation({
    mutationFn: () => adminApi.publishAppearance(orgId, revision),
    onSuccess: (result) => {
      setRevision(result.revision);
      setPublicado(true);
      setFeedback("Aparência publicada no site.");
      void client.invalidateQueries({ queryKey: ["appearance", orgId] });
    },
    onError: report,
  });
  const upload = useMutation({
    mutationFn: async ({ file, campo }: { file: File; campo: CampoArquivo }) => {
      if (file.size === 0 || file.size > 524288)
        throw new Error("Escolha um arquivo de até 512 KiB.");
      if (campo !== "fotoCapa") {
        const tipo = brasaoMediaTypeSchema.safeParse(file.type);
        if (!tipo.success) throw new Error("Envie SVG ou PNG com fundo transparente.");
        return adminApi.uploadCrest(orgId, tipo.data, await encodeFile(file), campo);
      }
      const tipo = siteMediaTypeSchema.safeParse(file.type);
      if (!tipo.success) throw new Error("Envie uma foto JPEG, PNG ou WebP.");
      return adminApi.media(orgId, tipo.data, await encodeFile(file));
    },
    onSuccess: (resultado, { campo }) => edit({ [campo]: resultado }),
    onError: report,
  });
  const pending = save.isPending || publish.isPending || upload.isPending;

  async function publicar() {
    const ok = await confirmar({
      titulo: "Publicar a aparência no site?",
      texto: "A capa, os serviços em destaque e os contatos mudam no site para todas as pessoas.",
      confirmar: "Publicar no site",
    });
    if (ok) publish.mutate();
  }

  const arquivo = (id: string, rotulo: string, campo: CampoArquivo, aceita: string) => (
    <div className="arquivo">
      <input
        id={id}
        className="sr-only"
        type="file"
        accept={aceita}
        disabled={pending}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload.mutate({ file, campo });
          e.target.value = "";
        }}
      />
      <label htmlFor={id} className="botao secundario pequeno">
        <Icone nome="upload-simple" />
        {rotulo}
      </label>
    </div>
  );

  const temas = (publico: "cidadao" | "empresa") =>
    draft.temas.filter((t) => t.publico === publico);
  const editarTemas = (publico: "cidadao" | "empresa", lista: Appearance["temas"]) =>
    edit({
      temas:
        publico === "cidadao" ? [...lista, ...temas("empresa")] : [...temas("cidadao"), ...lista],
    });
  const mudarAtalho = (i: number, patch: Partial<Appearance["atalhos"][number]>) =>
    edit({ atalhos: draft.atalhos.map((a, j) => (j === i ? { ...a, ...patch } : a)) });

  return (
    <div className="editor-aparencia">
      {dialogo}
      <div className="pilha">
        {feedback && (
          <p className="notice success" role="status">
            {feedback}
          </p>
        )}
        {issue && (
          <p className="notice error" role="alert">
            {issue}
          </p>
        )}
        <Secao titulo="Identidade da prefeitura" icone="certificate">
          <div className="identidade">
            {draft.marca ? (
              <img
                className="identidade-marca"
                src={"/api/admin/site/media/" + draft.marca.assetId}
                alt={"Marca de " + org.name}
              />
            ) : (
              <strong>{org.name}</strong>
            )}
            <div>
              <div className="amostras" role="img" aria-label="Cores oficiais da prefeitura">
                {[tons.tom1, tons.tom2, tons.tom3, tons.tom4, destaque.fundo].map((cor, i) => (
                  <span key={i} style={{ background: cor }} />
                ))}
              </div>
              {!mencer && (
                <p className="cadeado">
                  Marca e cores oficiais definidas pela Mencer na implantação. Para mudar, fale com
                  o suporte.
                </p>
              )}
            </div>
          </div>
          {mencer && (
            <fieldset className="mencer" disabled={pending}>
              <legend>Só para a implantação (Mencer)</legend>
              <div className="grade-campos">
                <div className="field">
                  <label htmlFor="cor-principal">Cor principal</label>
                  <input
                    id="cor-principal"
                    type="color"
                    value={draft.corPrincipal}
                    onChange={(e) => edit({ corPrincipal: e.target.value })}
                  />
                  {tons.ajustada && (
                    <p className="aviso">Ajustamos a cor para garantir a leitura ({tons.tom3}).</p>
                  )}
                </div>
                <div className="field">
                  <label htmlFor="cor-destaque">Cor de destaque (botões e faixas)</label>
                  <input
                    id="cor-destaque"
                    type="color"
                    value={draft.corDestaque}
                    onChange={(e) => edit({ corDestaque: e.target.value })}
                  />
                  {destaque.ajustada && (
                    <p className="aviso">
                      Ajustamos a cor para garantir a leitura ({destaque.fundo}).
                    </p>
                  )}
                </div>
              </div>
              <div className="grade-campos">
                {arquivo("marca", "Enviar marca", "marca", "image/svg+xml,image/png")}
                {arquivo(
                  "marca-escura",
                  "Enviar marca para fundo escuro",
                  "marcaEscura",
                  "image/svg+xml,image/png",
                )}
                {arquivo("brasao", "Enviar só o brasão", "brasao", "image/svg+xml,image/png")}
              </div>
              <p className="field-help">
                SVG feito só de formas ou PNG com fundo transparente. Marca: no mínimo 512 px de
                largura. Brasão: no mínimo 512 px no menor lado.
              </p>
              <h3>Links da barra de acesso à informação</h3>
              <div className="grade-campos">
                {modulosBarra.map(({ modulo, rotulo }) => (
                  <CampoLink
                    key={modulo}
                    id={"link-" + modulo}
                    rotulo={rotulo}
                    valor={draft.links[modulo] ?? ""}
                    onChange={(valor) =>
                      edit({ links: { ...draft.links, [modulo]: valor.trim() || undefined } })
                    }
                  />
                ))}
              </div>
            </fieldset>
          )}
        </Secao>

        <Secao titulo="Capa do site" icone="image">
          <fieldset className="opcoes-capa">
            <legend className="sr-only">Tipo de capa</legend>
            {(
              [
                ["tons", "Faixas de cor", "Planos nas cores da prefeitura."],
                [
                  "foto",
                  "Foto da cidade",
                  "Aplicamos as cores da prefeitura na foto para o texto continuar legível.",
                ],
                [
                  "ilustracao",
                  "Ilustração",
                  "Desenho em traço de uma cidade, nas cores da prefeitura.",
                ],
              ] as const
            ).map(([valor, titulo, texto]) => (
              <label key={valor} className="opcao">
                <input
                  type="radio"
                  name="capa"
                  value={valor}
                  checked={draft.capa === valor}
                  onChange={() => edit({ capa: valor })}
                />
                <span
                  className={"opcao-amostra amostra-" + valor}
                  style={
                    { "--p1": tons.tom1, "--p2": tons.tom2, "--p4": tons.tom4 } as Record<
                      string,
                      string
                    >
                  }
                  aria-hidden="true"
                >
                  {valor === "foto" && draft.fotoCapa && (
                    <img src={"/api/admin/site/media/" + draft.fotoCapa.assetId} alt="" />
                  )}
                  {valor === "ilustracao" && (
                    <svg viewBox="0 0 650 190" fill="none" stroke="currentColor" strokeWidth="4">
                      <path d={DESENHO_CIDADE} />
                    </svg>
                  )}
                </span>
                <strong>{titulo}</strong>
                <span>{texto}</span>
              </label>
            ))}
          </fieldset>
          {draft.capa === "foto" &&
            arquivo(
              "foto-capa",
              draft.fotoCapa ? "Trocar foto" : "Escolher foto",
              "fotoCapa",
              "image/png,image/jpeg,image/webp",
            )}
        </Secao>

        <Secao titulo="Serviços mais procurados (de 3 a 6)" icone="list-checks">
          <ol className="linhas-edicao">
            {draft.atalhos.map((atalho, i) => (
              <li key={i}>
                <SeletorIcone
                  id={"atalho-icone-" + i}
                  valor={atalho.icone}
                  onChange={(icone) => mudarAtalho(i, { icone })}
                />
                <div className="field">
                  <label htmlFor={"atalho-nome-" + i}>Nome do serviço</label>
                  <input
                    id={"atalho-nome-" + i}
                    value={atalho.rotulo}
                    maxLength={40}
                    onChange={(e) => mudarAtalho(i, { rotulo: e.target.value })}
                  />
                </div>
                <CampoLink
                  id={"atalho-link-" + i}
                  rotulo="Endereço"
                  valor={atalho.href}
                  onChange={(href) => mudarAtalho(i, { href })}
                />
                <Ordem
                  nome={atalho.rotulo}
                  indice={i}
                  total={draft.atalhos.length}
                  minimo={3}
                  onMover={(para) => edit({ atalhos: mover(draft.atalhos, i, para) })}
                  onRemover={() => edit({ atalhos: draft.atalhos.filter((_, j) => j !== i) })}
                />
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="botao secundario pequeno"
            disabled={draft.atalhos.length >= 6}
            onClick={() =>
              edit({ atalhos: [...draft.atalhos, { rotulo: "", href: "/", icone: "file-text" }] })
            }
          >
            <Icone nome="plus" />
            Adicionar serviço
          </button>
        </Secao>

        {(["cidadao", "empresa"] as const).map((publico) => {
          const lista = temas(publico);
          const [minimo, maximo] = publico === "cidadao" ? [6, 9] : [0, 6];
          return (
            <Secao
              key={publico}
              titulo={
                (publico === "cidadao" ? "Serviços para o cidadão" : "Serviços para a empresa") +
                ` (de ${minimo} a ${maximo})`
              }
              icone={publico === "cidadao" ? "users-three" : "briefcase"}
            >
              <ol className="linhas-edicao">
                {lista.map((tema, i) => {
                  const muda = (patch: Partial<typeof tema>) =>
                    editarTemas(
                      publico,
                      lista.map((t, j) => (j === i ? { ...t, ...patch } : t)),
                    );
                  const base = `tema-${publico}-${i}`;
                  return (
                    <li key={i}>
                      <SeletorIcone
                        id={base + "-icone"}
                        valor={tema.icone}
                        onChange={(icone) => muda({ icone })}
                      />
                      <div className="field">
                        <label htmlFor={base + "-nome"}>Assunto</label>
                        <input
                          id={base + "-nome"}
                          value={tema.nome}
                          maxLength={40}
                          onChange={(e) => muda({ nome: e.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={base + "-palavras"}>
                          Palavras para a busca (4 a 6, separadas por vírgula)
                        </label>
                        <input
                          id={base + "-palavras"}
                          value={tema.palavras.join(", ")}
                          onChange={(e) =>
                            muda({
                              palavras: e.target.value
                                .split(",")
                                .map((p) => p.trim())
                                .filter(Boolean),
                            })
                          }
                        />
                      </div>
                      <CampoLink
                        id={base + "-link"}
                        rotulo="Endereço"
                        valor={tema.href}
                        onChange={(href) => muda({ href })}
                      />
                      <Ordem
                        nome={tema.nome}
                        indice={i}
                        total={lista.length}
                        minimo={minimo}
                        onMover={(para) => editarTemas(publico, mover(lista, i, para))}
                        onRemover={() =>
                          editarTemas(
                            publico,
                            lista.filter((_, j) => j !== i),
                          )
                        }
                      />
                    </li>
                  );
                })}
              </ol>
              <button
                type="button"
                className="botao secundario pequeno"
                disabled={lista.length >= maximo}
                onClick={() =>
                  editarTemas(publico, [
                    ...lista,
                    { nome: "", icone: "file-text", publico, palavras: [], href: "/" },
                  ])
                }
              >
                <Icone nome="plus" />
                Adicionar assunto
              </button>
            </Secao>
          );
        })}

        <Secao titulo="Contatos do rodapé" icone="map-pin">
          <div className="grade-campos">
            {(
              [
                ["endereco", "Endereço", 200],
                ["horario", "Horário de atendimento", 60],
                ["telefone", "Telefone", 60],
                ["email", "E-mail", 254],
              ] as const
            ).map(([campo, rotulo, max]) => (
              <div className="field" key={campo}>
                <label htmlFor={"perfil-" + campo}>{rotulo}</label>
                <input
                  id={"perfil-" + campo}
                  type={campo === "email" ? "email" : "text"}
                  maxLength={max}
                  value={draft.perfil[campo] ?? ""}
                  onChange={(e) =>
                    edit({ perfil: { ...draft.perfil, [campo]: e.target.value || undefined } })
                  }
                />
              </div>
            ))}
          </div>
        </Secao>
      </div>

      <aside className="lado" aria-label="Prévia e publicação">
        <section className="cartao lado-bloco">
          <h2>Prévia ao vivo</h2>
          <Previa draft={draft} />
          <p className="aviso">É assim que o topo da página inicial vai ficar.</p>
        </section>
        <section className="cartao lado-bloco acoes">
          {publicado && !dirty ? (
            <Etiqueta texto="Igual ao site" icone="globe" />
          ) : (
            <Etiqueta texto={dirty ? "Mudanças não salvas" : "Mudanças não publicadas"} />
          )}
          <button
            type="button"
            className="botao secundario"
            disabled={pending || !dirty}
            onClick={() => save.mutate()}
          >
            {save.isPending ? "Salvando…" : "Salvar rascunho"}
          </button>
          <button
            type="button"
            className="botao principal"
            disabled={pending || dirty || publicado || revision === 0}
            onClick={() => void publicar()}
          >
            Publicar no site
          </button>
          <p className="aviso">Salve antes de publicar. O painel pede confirmação.</p>
        </section>
      </aside>
    </div>
  );
}
