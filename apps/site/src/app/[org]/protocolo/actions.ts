"use server";

import {
  attendanceReceiptSchema,
  attendanceTokenSchema,
  protocolComplementSchema,
  protocolMaxFileBytes,
  protocolMedia,
  protocolOpenSchema,
  type ProtocolUpload,
} from "@portal/contracts";
import { redirect } from "next/navigation";
import { protocolFetch, protocolPath } from "./protocol-api.ts";

async function files(form: FormData): Promise<ProtocolUpload[]> {
  const attached: ProtocolUpload[] = [];
  for (const file of form.getAll("files")) {
    if (!(file instanceof File) || !file.size) continue;
    const mediaType = protocolMedia.safeParse(file.type);
    if (!mediaType.success || file.size > protocolMaxFileBytes || attached.length >= 2) {
      throw new Error("Envie até dois PDFs ou imagens PNG, JPEG ou WebP, de até 320 KiB cada.");
    }
    attached.push({
      name: file.name,
      mediaType: mediaType.data,
      data: Buffer.from(await file.arrayBuffer()).toString("base64"),
    });
  }
  return attached;
}

async function message(response: Response) {
  if (response.status === 400) return "Confira os dados e o tipo ou tamanho dos anexos.";
  if (response.status === 409)
    return "O requerimento mudou. Atualize a página antes de complementar.";
  return "O Protocolo está indisponível. Tente novamente.";
}

export async function openProtocol(_previous: string, data: FormData) {
  let body;
  try {
    body = protocolOpenSchema.safeParse({
      service: data.get("service"),
      name: data.get("name"),
      email: data.get("email"),
      message: data.get("message"),
      files: await files(data),
    });
  } catch {
    return "Envie até dois PDFs ou imagens PNG, JPEG ou WebP, de até 320 KiB cada.";
  }
  if (!body.success) return "Confira o assunto, o nome, o e-mail e a descrição do pedido.";
  const response = await protocolFetch("", { body: body.data });
  if (!response.ok) return message(response);
  const received = attendanceReceiptSchema.parse(await response.json());
  redirect(protocolPath + "/acompanhar/" + received.token);
}

export async function complementProtocol(
  token: string,
  revision: number,
  _previous: string,
  data: FormData,
) {
  if (!attendanceTokenSchema.safeParse(token).success) return "Link de acompanhamento inválido.";
  let body;
  try {
    body = protocolComplementSchema.safeParse({
      revision,
      message: data.get("message"),
      files: await files(data),
    });
  } catch {
    return "Envie até dois PDFs ou imagens PNG, JPEG ou WebP, de até 320 KiB cada.";
  }
  if (!body.success) return "Confira a descrição e os anexos da complementação.";
  const response = await protocolFetch("/tracking", { token, body: body.data });
  if (!response.ok) return message(response);
  redirect(protocolPath + "/acompanhar/" + token);
}
