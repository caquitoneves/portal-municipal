"use client";

import { useActionState } from "react";
import { submitSic, submitSicAppeal } from "./actions.ts";

export function SicForm() {
  const [error, action, pending] = useActionState(submitSic, "");
  return (
    <form className="sic-form" action={action}>
      {error && (
        <p role="alert" className="aviso-filtro">
          {error}
        </p>
      )}
      <label htmlFor="sic-name">Nome</label>
      <input id="sic-name" name="name" autoComplete="name" required minLength={2} maxLength={120} />
      <label htmlFor="sic-email">E-mail</label>
      <input
        id="sic-email"
        name="email"
        type="email"
        autoComplete="email"
        required
        maxLength={254}
      />
      <label htmlFor="sic-description">Descrição do pedido</label>
      <textarea
        id="sic-description"
        name="description"
        required
        minLength={10}
        maxLength={5000}
        rows={5}
      />
      <label htmlFor="sic-channel">Como deseja receber a resposta?</label>
      <select id="sic-channel" name="channel" defaultValue="system">
        <option value="system">Pelo sistema, no link de acompanhamento</option>
      </select>
      <button className="botao-consulta" disabled={pending}>
        {pending ? "Enviando…" : "Enviar pedido"}
      </button>
    </form>
  );
}

export function AppealForm({ token }: { token: string }) {
  const [error, action, pending] = useActionState(submitSicAppeal.bind(null, token), "");
  return (
    <form className="sic-form" action={action}>
      {error && (
        <p role="alert" className="aviso-filtro">
          {error}
        </p>
      )}
      <label htmlFor="sic-appeal">Motivo do recurso</label>
      <textarea id="sic-appeal" name="text" required minLength={10} maxLength={5000} rows={5} />
      <button className="botao-consulta" disabled={pending}>
        {pending ? "Enviando…" : "Enviar recurso de primeira instância"}
      </button>
    </form>
  );
}
