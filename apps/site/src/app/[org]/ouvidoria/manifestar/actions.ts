"use server";

import { attendanceReceiptSchema, manifestationInputSchema } from "@portal/contracts";
import { redirect } from "next/navigation";
import { ombudsmanFetch, ombudsmanHost, ombudsmanPath } from "../ombudsman-api.ts";

export async function submitManifestation(_previous: string, data: FormData) {
  const host = await ombudsmanHost();
  const rawName = data.get("name");
  const parsed = manifestationInputSchema.safeParse({
    kind: data.get("kind"),
    name: typeof rawName === "string" ? rawName.trim() || undefined : undefined,
    email: data.get("email"),
    description: data.get("description"),
    channel: data.get("channel"),
  });
  if (!parsed.success)
    return parsed.error.issues[0]?.path[0] === "name"
      ? "Informe o nome para este tipo de manifestação."
      : "Confira o tipo, o e-mail e a descrição da manifestação.";
  const response = await ombudsmanFetch(host, { request: parsed.data }).catch(() => null);
  if (!response?.ok) return "A manifestação não pôde ser enviada. Tente novamente.";
  const { token } = attendanceReceiptSchema.parse(await response.json());
  redirect(ombudsmanPath + "/acompanhar/" + token);
}
