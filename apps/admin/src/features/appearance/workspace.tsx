import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@portal/ui";
import {
  appearanceSchema,
  brasaoMediaTypeSchema,
  derivarTons,
  modulosBarra,
  siteMediaTypeSchema,
  temasProntos,
  type AdminAppearance,
  type Appearance,
} from "@portal/contracts";
import { adminApi, errorMessage, isExpired, sessionKey } from "../../lib/api.ts";

export default function AppearanceWorkspace({ orgId }: { orgId: string }) {
  const client = useQueryClient();
  const queryKey = ["appearance", orgId] as const;
  const result = useQuery({
    queryKey,
    queryFn: () =>
      adminApi.appearance(orgId).catch((error) => {
        if (isExpired(error)) void client.invalidateQueries({ queryKey: sessionKey });
        throw error;
      }),
  });
  return (
    <section className="workspace" aria-labelledby="appearance-title">
      <div className="workspace-heading">
        <div>
          <h1 id="appearance-title">Aparência do portal</h1>
          <p>Configure a identidade visual e os serviços em destaque.</p>
        </div>
      </div>
      {result.isPending && <p role="status">Carregando aparência…</p>}
      {result.error && (
        <p className="notice error" role="alert">
          {errorMessage(result.error)}
        </p>
      )}
      {result.data && <AppearanceForm orgId={orgId} initial={result.data} />}
    </section>
  );
}

async function encodeFile(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function AppearanceForm({ orgId, initial }: { orgId: string; initial: AdminAppearance }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState(initial.draft);
  const [revision, setRevision] = useState(initial.revision);
  const [dirty, setDirty] = useState(false);
  const [issue, setIssue] = useState("");
  const [feedback, setFeedback] = useState(
    initial.publishedAt ? "Aparência publicada." : "Aparência padrão em uso.",
  );
  const palette = derivarTons(draft.corPrincipal);
  function edit(patch: Partial<Appearance>) {
    setDraft((previous) => ({ ...previous, ...patch }));
    setDirty(true);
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
        throw new Error(validated.error.issues[0]?.message ?? "Confira a aparência.");
      return adminApi.saveAppearance(orgId, revision, validated.data);
    },
    onSuccess: (result) => {
      setRevision(result.revision);
      setDraft(result.draft);
      setDirty(false);
      setFeedback("Rascunho salvo.");
    },
    onError: report,
  });
  const publish = useMutation({
    mutationFn: () => adminApi.publishAppearance(orgId, revision),
    onSuccess: (result) => {
      setRevision(result.revision);
      setFeedback("Aparência publicada.");
    },
    onError: report,
  });
  const upload = useMutation({
    mutationFn: async ({ file, kind }: { file: File; kind: "brasao" | "fotoCapa" }) => {
      if (file.size === 0 || file.size > 524288)
        throw new Error("Escolha um arquivo de até 512 KiB.");
      if (kind === "brasao") {
        const type = brasaoMediaTypeSchema.parse(file.type);
        return adminApi.uploadCrest(orgId, type, await encodeFile(file));
      }
      const type = siteMediaTypeSchema.parse(file.type);
      return adminApi.media(orgId, type, await encodeFile(file));
    },
    onSuccess: (result, { kind }) => edit({ [kind]: result }),
    onError: report,
  });
  const pending = save.isPending || publish.isPending || upload.isPending;

  return (
    <div className="panel padded appearance-form">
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
      <fieldset disabled={pending}>
        <legend>Temas</legend>
        <div className="appearance-themes">
          {Object.entries(temasProntos).map(([value, preset]) => (
            <button
              type="button"
              key={value}
              aria-pressed={draft.tema === value}
              onClick={() => {
                const tema = value as Appearance["tema"];
                edit({
                  tema,
                  corPrincipal: preset.corPrincipal,
                  capa: preset.capa,
                  cantos: preset.cantos,
                });
              }}
            >
              <span
                className="appearance-swatch"
                style={{ background: derivarTons(preset.corPrincipal).tom2 }}
                aria-hidden="true"
              />
              {preset.nome}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="appearance-fields" disabled={pending}>
        <legend>Capa e identidade</legend>
        <div className="field">
          <label htmlFor="appearance-color">Cor principal</label>
          <input
            id="appearance-color"
            type="color"
            value={draft.corPrincipal}
            onChange={(e) => edit({ corPrincipal: e.target.value })}
          />
          {palette.ajustada && (
            <p className="field-help">Ajustamos sua cor para garantir a leitura.</p>
          )}
        </div>
        <div className="field">
          <label htmlFor="appearance-cover">Tipo de capa</label>
          <select
            id="appearance-cover"
            value={draft.capa}
            onChange={(e) => edit({ capa: e.target.value as Appearance["capa"] })}
          >
            <option value="tons">Geometria</option>
            <option value="ilustracao">Silhueta urbana</option>
            <option value="foto">Foto</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="appearance-corners">Cantos</label>
          <select
            id="appearance-corners"
            value={draft.cantos}
            onChange={(e) => edit({ cantos: e.target.value as Appearance["cantos"] })}
          >
            <option value="retos">Retos</option>
            <option value="arredondados">Arredondados</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="appearance-crest">Brasão</label>
          <input
            id="appearance-crest"
            type="file"
            accept="image/svg+xml,image/png"
            aria-describedby="crest-help"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) upload.mutate({ file, kind: "brasao" });
            }}
          />
          <p id="crest-help" className="field-help">
            SVG simples ou PNG com fundo transparente, de 512 a 2048 px.
          </p>
          {draft.brasao && (
            <Button type="button" variant="outline" onClick={() => edit({ brasao: undefined })}>
              Remover brasão
            </Button>
          )}
        </div>
        {draft.capa === "foto" && (
          <div className="field">
            <label htmlFor="appearance-photo">Foto da capa</label>
            <input
              id="appearance-photo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) upload.mutate({ file, kind: "fotoCapa" });
              }}
            />
            {draft.fotoCapa && (
              <Button
                type="button"
                variant="outline"
                onClick={() => edit({ fotoCapa: undefined, capa: "tons" })}
              >
                Remover foto
              </Button>
            )}
          </div>
        )}
        <label className="check-line">
          <input
            type="checkbox"
            checked={draft.textura}
            onChange={(e) => edit({ textura: e.target.checked })}
          />
          Textura no fundo
        </label>
      </fieldset>

      <details>
        <summary>Serviços mais procurados</summary>
        <fieldset className="appearance-fields" disabled={pending}>
          {draft.atalhos.map((item, i) => (
            <div key={i} className="appearance-entry">
              <div className="field">
                <label htmlFor={"shortcut-" + i}>Atalho {i + 1}</label>
                <input
                  id={"shortcut-" + i}
                  value={item.rotulo}
                  maxLength={40}
                  onChange={(e) =>
                    edit({
                      atalhos: draft.atalhos.map((a, j) =>
                        i === j ? { ...a, rotulo: e.target.value } : a,
                      ),
                    })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor={"shortcut-url-" + i}>Endereço do atalho {i + 1}</label>
                <input
                  id={"shortcut-url-" + i}
                  value={item.href}
                  onChange={(e) =>
                    edit({
                      atalhos: draft.atalhos.map((a, j) =>
                        i === j ? { ...a, href: e.target.value } : a,
                      ),
                    })
                  }
                />
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={draft.atalhos.length <= 3}
                onClick={() => edit({ atalhos: draft.atalhos.filter((_a, j) => i !== j) })}
              >
                Remover atalho {i + 1}
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            disabled={draft.atalhos.length >= 6}
            onClick={() =>
              edit({ atalhos: [...draft.atalhos, { rotulo: "", href: "", icone: "file-text" }] })
            }
          >
            Adicionar atalho
          </Button>
        </fieldset>
      </details>
      <details>
        <summary>Serviços por assunto</summary>
        <fieldset className="appearance-fields" disabled={pending}>
          {draft.temas.map((item, i) => (
            <div key={i} className="appearance-entry">
              <div className="field">
                <label htmlFor={"topic-" + i}>Assunto {i + 1}</label>
                <input
                  id={"topic-" + i}
                  value={item.nome}
                  maxLength={40}
                  onChange={(e) =>
                    edit({
                      temas: draft.temas.map((a, j) =>
                        i === j ? { ...a, nome: e.target.value } : a,
                      ),
                    })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor={"topic-terms-" + i}>
                  Palavras-chave {i + 1} (separe por vírgulas)
                </label>
                <input
                  id={"topic-terms-" + i}
                  defaultValue={item.palavras.join(", ")}
                  onChange={(e) => {
                    const palavras = e.target.value
                      .split(",")
                      .map((word) => word.trim())
                      .filter(Boolean);
                    edit({ temas: draft.temas.map((a, j) => (i === j ? { ...a, palavras } : a)) });
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor={"topic-url-" + i}>Endereço do assunto {i + 1}</label>
                <input
                  id={"topic-url-" + i}
                  value={item.href}
                  onChange={(e) =>
                    edit({
                      temas: draft.temas.map((a, j) =>
                        i === j ? { ...a, href: e.target.value } : a,
                      ),
                    })
                  }
                />
              </div>
            </div>
          ))}
        </fieldset>
      </details>
      <details>
        <summary>Contatos e links públicos</summary>
        <fieldset className="appearance-fields" disabled={pending}>
          {(
            [
              ["endereco", "Endereço"],
              ["horario", "Horário"],
              ["telefone", "Telefone"],
              ["email", "E-mail"],
            ] as const
          ).map(([field, label]) => (
            <div className="field" key={field}>
              <label htmlFor={"profile-" + field}>{label}</label>
              <input
                id={"profile-" + field}
                value={draft.perfil[field] ?? ""}
                onChange={(e) =>
                  edit({ perfil: { ...draft.perfil, [field]: e.target.value || undefined } })
                }
              />
            </div>
          ))}
          {modulosBarra.map(({ modulo, rotulo }) => (
            <div className="field" key={modulo}>
              <label htmlFor={"public-" + modulo}>{rotulo}</label>
              <input
                id={"public-" + modulo}
                value={draft.links[modulo] ?? ""}
                onChange={(e) => {
                  const links = { ...draft.links };
                  if (e.target.value) links[modulo] = e.target.value;
                  else delete links[modulo];
                  edit({ links });
                }}
              />
            </div>
          ))}
        </fieldset>
      </details>
      <div className="action-row">
        <Button
          type="button"
          disabled={pending || !dirty}
          onClick={() => {
            setIssue("");
            save.mutate();
          }}
        >
          Salvar rascunho
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending || dirty || revision === 0}
          onClick={() => {
            setIssue("");
            publish.mutate();
          }}
        >
          Publicar aparência
        </Button>
      </div>
    </div>
  );
}
