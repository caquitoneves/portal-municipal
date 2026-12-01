"use server";

import {
  sicAppealSchema,
  sicReceiptSchema,
  sicRequestSchema,
  sicTokenSchema,
} from "@portal/contracts";
import { redirect } from "next/navigation";
import { sicFetch, sicHost, sicPath } from "../sic-api.ts";

export async function submitSic(_previous: string, data: FormData) {
  const host = await sicHost();
  const request = sicRequestSchema.safeParse({
    name: data.get("name"),
    email: data.get("email"),
    description: data.get("description"),
    channel: data.get("channel"),
  });
  if (!request.success) return "Confira o nome, o e-mail e a descrição do pedido.";
  const response = await sicFetch(host, "", request.data).catch(() => null);
  if (!response?.ok) return "O pedido não pôde ser enviado. Tente novamente.";
  const { token } = sicReceiptSchema.parse(await response.json());
  redirect(sicPath + "/acompanhar/" + token);
}

export async function submitSicAppeal(token: string, _previous: string, data: FormData) {
  const host = await sicHost();
  const request = sicAppealSchema.safeParse({ text: data.get("text") });
  if (!request.success || !sicTokenSchema.safeParse(token).success)
    return "Confira o motivo do recurso.";
  const response = await sicFetch(host, "/appeal", request.data, token).catch(() => null);
  if (!response?.ok)
    return "O recurso não pôde ser registrado. Confira a situação e o prazo do pedido.";
  redirect(sicPath + "/acompanhar/" + token);
}
