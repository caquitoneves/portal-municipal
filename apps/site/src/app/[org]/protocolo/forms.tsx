"use client";

import { useActionState } from "react";
import { openProtocol, complementProtocol } from "./actions.ts";

function Upload({ id }: { id: string }) {
  return (
    <label htmlFor={id}>
      Anexos do requerimento (opcional)
      <input
        id={id}
        name="files"
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        multiple
        aria-describedby={id + "-help"}
      />
      <small id={id + "-help"}>
        Até dois arquivos PDF, PNG, JPEG ou WebP. Limite de 320 KiB por arquivo.
      </small>
    </label>
  );
}

export function OpenForm({
  catalog,
  selected,
}: {
  catalog: { slug: string; title: string }[];
  selected?: string;
}) {
  const [message, action, pending] = useActionState(openProtocol, "");
  return (
    <form className="diario-form protocolo-form" action={action}>
      <label>
        Assunto do requerimento{" "}
        <select name="service" required defaultValue={selected ?? ""}>
          <option value="">Selecione o assunto</option>
          {catalog.map((item) => (
            <option key={item.slug} value={item.slug}>
              {item.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        Nome completo{" "}
        <input name="name" type="text" autoComplete="name" required minLength={2} maxLength={160} />
      </label>
      <label>
        E-mail <input name="email" type="email" autoComplete="email" required maxLength={254} />
      </label>
      <label>
        Descrição do pedido{" "}
        <textarea name="message" required rows={5} minLength={5} maxLength={5000} />
      </label>
      <Upload id="protocol-open-files" />
      {message && <p role="alert">{message}</p>}
      <button disabled={pending}>{pending ? "Protocolando…" : "Protocolar requerimento"}</button>
    </form>
  );
}

export function ComplementForm({ token, revision }: { token: string; revision: number }) {
  const [message, action, pending] = useActionState(
    complementProtocol.bind(null, token, revision),
    "",
  );
  return (
    <form className="diario-form protocolo-form" action={action}>
      <label>
        Informações complementares{" "}
        <textarea name="message" required rows={5} minLength={5} maxLength={5000} />
      </label>
      <Upload id="protocol-extra-files" />
      {message && <p role="alert">{message}</p>}
      <button disabled={pending}>{pending ? "Enviando…" : "Enviar complementação"}</button>
    </form>
  );
}
