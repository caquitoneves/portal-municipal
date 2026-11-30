import { useState } from "react";
import { EditorContent, useEditor, useEditorState, type JSONContent } from "@tiptap/react";
import { TableKit } from "@tiptap/extension-table";
import { StarterKit } from "@tiptap/starter-kit";
import { siteLinkSchema } from "@portal/contracts";

const extensions = [
  StarterKit.configure({
    blockquote: false,
    codeBlock: false,
    hardBreak: false,
    horizontalRule: false,
    code: false,
    strike: false,
    underline: false,
    trailingNode: false,
    heading: { levels: [2, 3, 4, 5, 6] },
    link: {
      openOnClick: false,
      autolink: false,
      linkOnPaste: false,
      isAllowedUri: (url) => siteLinkSchema.safeParse(url).success,
    },
  }),
  TableKit,
];

export type ContentEditorProps = {
  initial: JSONContent;
  onChange?: (body: JSONContent) => void;
  readOnly?: boolean;
};

export default function Editor({ initial, onChange, readOnly = false }: ContentEditorProps) {
  const [link, setLink] = useState("");
  const [notice, setNotice] = useState("");
  const editor = useEditor({
    extensions,
    content: initial,
    editable: !readOnly,
    editorProps: {
      attributes: {
        class: "editor-surface",
        role: readOnly ? "region" : "textbox",
        "aria-label": "Corpo do conteúdo",
        ...(readOnly ? {} : { "aria-multiline": "true", "aria-describedby": "body-help" }),
      },
    },
    onUpdate: ({ editor }) => onChange?.(editor.getJSON()),
  });
  const formats = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor
        ? {
            bold: editor.isActive("bold"),
            italic: editor.isActive("italic"),
            bulletList: editor.isActive("bulletList"),
            orderedList: editor.isActive("orderedList"),
            table: editor.isActive("table"),
            heading: Number(editor.getAttributes("heading").level ?? 0),
          }
        : null,
  });
  if (!editor || !formats) return <p role="status">Carregando editor…</p>;
  if (readOnly) return <EditorContent editor={editor} className="read-only" />;
  function applyLink() {
    const url = siteLinkSchema.safeParse(link.trim());
    if (!url.success) {
      setNotice("Use um endereço HTTP(S) ou um caminho local.");
      return;
    }
    if (!editor!.isActive("link") && editor!.state.selection.empty) {
      setNotice("Selecione um trecho do texto para vincular.");
      return;
    }
    editor!.chain().focus().extendMarkRange("link").setLink({ href: url.data }).run();
    setNotice("");
    setLink("");
  }
  return (
    <div>
      <h2 className="field-heading">Corpo do conteúdo</h2>
      <p id="body-help" className="field-help">
        Use títulos em sequência e preencha o cabeçalho das tabelas.
      </p>
      <div className="editor">
        <div className="editor-tools" role="group" aria-label="Formatação">
          <label htmlFor="heading-level" className="rotulo-estilo">
            Estilo do texto
          </label>
          <select
            id="heading-level"
            value={formats.heading}
            title="Texto normal ou subtítulos, em ordem (Subtítulo antes de Subtítulo menor)"
            onChange={(event) => {
              const level = Number(event.currentTarget.value) as 0 | 2 | 3 | 4 | 5 | 6;
              const chain = editor.chain().focus();
              if (level === 0) chain.setParagraph().run();
              else chain.setHeading({ level }).run();
            }}
          >
            <option value={0}>Texto normal</option>
            {(
              [
                [2, "Subtítulo"],
                [3, "Subtítulo menor"],
                [4, "Tópico"],
                [5, "Tópico menor"],
                [6, "Detalhe"],
              ] as const
            ).map(([level, nome]) => (
              <option value={level} key={level}>
                {nome}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-pressed={formats.bold}
            title="Negrito (Ctrl+B)"
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            Negrito
          </button>
          <button
            type="button"
            aria-pressed={formats.italic}
            title="Itálico (Ctrl+I)"
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            Itálico
          </button>
          <button
            type="button"
            aria-pressed={formats.bulletList}
            title="Lista com marcadores"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            Marcadores
          </button>
          <button
            type="button"
            aria-pressed={formats.orderedList}
            title="Lista numerada"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            Lista numerada
          </button>
          <button
            type="button"
            disabled={formats.table}
            title="Inserir uma tabela com linha de cabeçalho"
            onClick={() =>
              editor.chain().focus().insertTable({ rows: 2, cols: 2, withHeaderRow: true }).run()
            }
          >
            Inserir tabela
          </button>
          {formats.table && (
            <>
              <button
                type="button"
                title="Adicionar uma linha abaixo"
                onClick={() => editor.chain().focus().addRowAfter().run()}
              >
                Adicionar linha
              </button>
              <button
                type="button"
                title="Remover a tabela inteira"
                onClick={() => editor.chain().focus().deleteTable().run()}
              >
                Remover tabela
              </button>
            </>
          )}
        </div>
        <div className="editor-tools">
          <label className="sr-only" htmlFor="editor-link">
            Endereço do link
          </label>
          <input
            id="editor-link"
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder="Endereço do link"
            maxLength={2048}
          />
          <button
            type="button"
            title="Transformar o trecho selecionado em link"
            onClick={applyLink}
          >
            Aplicar link
          </button>
          <button
            type="button"
            title="Tirar o link do trecho selecionado"
            onClick={() => editor.chain().focus().extendMarkRange("link").unsetLink().run()}
          >
            Remover link
          </button>
        </div>
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
