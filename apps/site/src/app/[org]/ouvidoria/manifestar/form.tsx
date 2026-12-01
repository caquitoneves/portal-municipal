"use client";

import { useActionState, useState } from "react";
import {
  manifestationKindSchema,
  manifestationLabels,
  type ManifestationKind,
} from "@portal/contracts";
import { submitManifestation } from "./actions.ts";

export function ManifestationForm() {
  const [kind, setKind] = useState<ManifestationKind>("complaint");
  const [error, action, pending] = useActionState(submitManifestation, "");
  return (
    <form className="sic-form" action={action}>
      {error && (
        <p role="alert" className="aviso-filtro">
          {error}
        </p>
      )}
      <label htmlFor="omb-kind">Tipo de manifestação</label>
      <select
        id="omb-kind"
        name="kind"
        value={kind}
        onChange={(event) => setKind(manifestationKindSchema.parse(event.target.value))}
      >
        {manifestationKindSchema.options.map((option) => (
          <option key={option} value={option}>
            {manifestationLabels[option]}
          </option>
        ))}
      </select>
      <label htmlFor="omb-name">{kind === "report" ? "Nome (opcional)" : "Nome"}</label>
      <input
        id="omb-name"
        name="name"
        autoComplete="name"
        required={kind !== "report"}
        minLength={2}
        maxLength={120}
      />
      <label htmlFor="omb-email">E-mail</label>
      <input
        id="omb-email"
        name="email"
        type="email"
        autoComplete="email"
        required
        maxLength={254}
      />
      <label htmlFor="omb-description">Descrição da manifestação</label>
      <textarea
        id="omb-description"
        name="description"
        required
        minLength={10}
        maxLength={5000}
        rows={5}
      />
      <label htmlFor="omb-channel">Como deseja receber a resposta?</label>
      <select id="omb-channel" name="channel" defaultValue="system">
        <option value="system">Pelo sistema, no link de acompanhamento</option>
      </select>
      <button className="botao-consulta" disabled={pending}>
        {pending ? "Enviando…" : "Enviar manifestação"}
      </button>
    </form>
  );
}
