import { useState, type FormEvent } from "react";
import { Button } from "@portal/ui";
import type { JSONContent } from "@tiptap/react";
import {
  siteCreateSchema,
  siteMediaTypeSchema,
  sitePayloadSchema,
  type AdminSiteEntry,
  type SiteCreate,
  type SiteKind,
  type SiteMediaType,
} from "@portal/contracts";
import { adminApi, errorMessage } from "../../lib/api.ts";
import { ContentEditor } from "./editor-field.tsx";
import { makeSlug, serviceFields, unitFields } from "./fields.ts";

const emptyDocument = { type: "doc", content: [{ type: "paragraph" }] };

type Props = {
  kind: SiteKind;
  entry?: AdminSiteEntry;
  entries: AdminSiteEntry[];
  orgId: string;
  pending: boolean;
  onSave: (value: SiteCreate) => Promise<void>;
  onCancel: () => void;
  onAuthError: (error: unknown) => void;
};

async function upload(orgId: string, file: File, type: SiteMediaType) {
  const data = new Uint8Array(await file.arrayBuffer());
  let bytes = "";
  for (const byte of data) bytes += String.fromCharCode(byte);
  return await adminApi.media(orgId, type, btoa(bytes));
}

export function DraftForm({
  kind,
  entry,
  entries,
  orgId,
  pending,
  onSave,
  onCancel,
  onAuthError,
}: Props) {
  const existing = entry?.payload;
  const [title, setTitle] = useState(existing?.title ?? "");
  const [slug, setSlug] = useState(entry?.slug ?? "");
  const [changedSlug, setChangedSlug] = useState(false);
  const [body, setBody] = useState<JSONContent>(
    existing?.kind === "news" || existing?.kind === "page" ? existing.body : emptyDocument,
  );
  const [links, setLinks] = useState(existing?.kind === "menu" ? existing.links : []);
  const [file, setFile] = useState<File>();
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const previousImage = existing?.kind === "news" ? existing.image : undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const fields = new FormData(event.currentTarget);
    const read = (name: string) => String(fields.get(name) ?? "").trim();
    let payload: unknown;
    let newImage: { file: File; type: SiteMediaType; alt: string } | undefined;
    if (kind === "page") payload = { kind, title, body };
    if (kind === "news") {
      const alt = read("alt");
      let image = previousImage && !removeImage ? { ...previousImage, alt } : undefined;
      if (file) {
        const type = siteMediaTypeSchema.safeParse(file.type);
        if (!type.success || file.size > 524288 || file.size === 0) {
          setError("Use uma imagem PNG, JPEG ou WebP de até 512 KiB.");
          return;
        }
        newImage = { file, type: type.data, alt };
        image = { assetId: "00000000-0000-4000-8000-000000000001", alt };
      }
      payload = { kind, title, body, category: read("category") || undefined, image };
    }
    if (kind === "menu") payload = { kind, title, links };
    if (kind === "org-unit" || kind === "service") {
      const definition = kind === "org-unit" ? unitFields : serviceFields;
      payload = {
        kind,
        title,
        ...Object.fromEntries(definition.map(({ name }) => [name, read(name)])),
      };
    }
    const checked = siteCreateSchema.safeParse({
      slug,
      parentId: entry?.parentId ?? (read("parent") || undefined),
      payload,
    });
    if (!checked.success) {
      const issue = checked.error.issues[0];
      const text =
        issue?.code === "custom" && issue.message
          ? issue.message
          : "Confira os campos obrigatórios, o endereço e o conteúdo em blocos.";
      setError(text);
      return;
    }
    try {
      setSaving(true);
      let validated = checked.data.payload;
      if (newImage && validated.kind === "news") {
        const media = await upload(orgId, newImage.file, newImage.type);
        validated = sitePayloadSchema.parse({
          ...validated,
          image: { assetId: media.assetId, alt: newImage.alt },
        });
      }
      await onSave({ ...checked.data, payload: validated });
    } catch (failure) {
      onAuthError(failure);
      setError(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="draft" onSubmit={submit}>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <fieldset disabled={pending || saving}>
        <div className="field">
          <label htmlFor="entry-title">Título</label>
          <input
            id="entry-title"
            value={title}
            required
            maxLength={180}
            onChange={(event) => {
              setTitle(event.target.value);
              if (!entry && !changedSlug) setSlug(makeSlug(event.target.value));
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="entry-slug">Endereço</label>
          <input
            id="entry-slug"
            value={slug}
            readOnly={!!entry}
            required
            maxLength={100}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            onChange={(event) => {
              setChangedSlug(true);
              setSlug(event.target.value);
            }}
          />
        </div>
        {!entry && (kind === "page" || kind === "org-unit") && (
          <div className="field">
            <label htmlFor="entry-parent">Item pai</label>
            <select id="entry-parent" name="parent">
              <option value="">Sem item pai</option>
              {entries.map((parent) => (
                <option key={parent.id} value={parent.id}>
                  {parent.payload.title}
                </option>
              ))}
            </select>
          </div>
        )}
        {(kind === "page" || kind === "news") && (
          <ContentEditor initial={body} onChange={setBody} />
        )}
        {kind === "news" && (
          <div className="editor-fields">
            <div className="field">
              <label htmlFor="category">Categoria</label>
              <input
                id="category"
                name="category"
                maxLength={180}
                defaultValue={existing?.kind === "news" ? existing.category : undefined}
              />
            </div>
            <div className="field">
              <label htmlFor="cover">Imagem da notícia</label>
              <input
                id="cover"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-describedby="cover-help"
                onChange={(event) => setFile(event.target.files?.[0])}
              />
              <p className="field-help" id="cover-help">
                PNG, JPEG ou WebP, até 512 KiB.
              </p>
            </div>
            {previousImage && !file && (
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={removeImage}
                  onChange={(event) => setRemoveImage(event.target.checked)}
                />{" "}
                Remover imagem do rascunho
              </label>
            )}
            {(file || (previousImage && !removeImage)) && (
              <div className="field">
                <label htmlFor="cover-alt">Texto alternativo da imagem</label>
                <input
                  id="cover-alt"
                  name="alt"
                  required
                  maxLength={180}
                  defaultValue={previousImage?.alt}
                />
              </div>
            )}
          </div>
        )}
        {kind === "menu" && (
          <div className="editor-fields">
            <h2 className="field-heading">Links do menu</h2>
            {links.map((link, index) => (
              <div className="menu-edit-row" key={index}>
                <div className="field">
                  <label htmlFor={"link-label-" + index}>Rótulo {index + 1}</label>
                  <input
                    id={"link-label-" + index}
                    required
                    maxLength={180}
                    value={link.label}
                    onChange={(event) =>
                      setLinks((items) =>
                        items.map((item, i) =>
                          i === index ? { ...item, label: event.target.value } : item,
                        ),
                      )
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor={"link-url-" + index}>Endereço {index + 1}</label>
                  <input
                    id={"link-url-" + index}
                    required
                    maxLength={2048}
                    value={link.href}
                    onChange={(event) =>
                      setLinks((items) =>
                        items.map((item, i) =>
                          i === index ? { ...item, href: event.target.value } : item,
                        ),
                      )
                    }
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLinks((items) => items.filter((_, i) => i !== index))}
                >
                  Remover link {index + 1}
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              disabled={links.length >= 60}
              onClick={() => setLinks((items) => [...items, { label: "", href: "" }])}
            >
              Adicionar link
            </Button>
          </div>
        )}
        {(kind === "service" || kind === "org-unit") && (
          <div className="editor-fields">
            {(kind === "service" ? serviceFields : unitFields).map((field) => {
              const value =
                existing && field.name in existing
                  ? (existing as unknown as Record<string, string>)[field.name]
                  : undefined;
              return (
                <div className="field" key={field.name}>
                  <label htmlFor={field.name}>{field.label}</label>
                  {field.max > 180 ? (
                    <textarea
                      id={field.name}
                      name={field.name}
                      required
                      rows={3}
                      maxLength={field.max}
                      defaultValue={value}
                    />
                  ) : (
                    <input
                      id={field.name}
                      name={field.name}
                      required
                      maxLength={field.max}
                      defaultValue={value}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </fieldset>
      <div className="action-row">
        <Button type="submit" disabled={pending || saving}>
          {saving ? "Salvando…" : "Salvar rascunho"}
        </Button>
        <Button type="button" variant="outline" disabled={pending || saving} onClick={onCancel}>
          Cancelar edição
        </Button>
      </div>
    </form>
  );
}
