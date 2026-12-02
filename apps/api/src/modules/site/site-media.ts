import { BadRequestException, NotFoundException } from "@nestjs/common";
import type { SiteMediaType } from "@portal/contracts";
import { eq, sql } from "drizzle-orm";
import { orgAppearance } from "../../platform/db/schema/appearance.ts";
import { siteAssets, siteEntries } from "../../platform/db/schema/site.ts";
import type { OrgTransaction } from "../../platform/db/with-org.ts";
import type { MediaStorage } from "../../platform/storage/local-storage.ts";

export function matchesMediaType(buffer: Buffer, type: SiteMediaType): boolean {
  if (type === "image/png")
    return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === "image/jpeg")
    return (
      buffer.length >= 4 &&
      buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255])) &&
      buffer.subarray(-2).equals(Buffer.from([255, 217]))
    );
  return (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  );
}

export async function uploadMedia(
  tx: OrgTransaction,
  storage: MediaStorage,
  orgId: string,
  type: SiteMediaType,
  base64: string,
) {
  const buffer = Buffer.from(base64, "base64");
  if (buffer.length > 524288 || !matchesMediaType(buffer, type)) {
    throw new BadRequestException("Envie uma imagem PNG, JPEG ou WebP de até 512 KiB.");
  }

  const [asset] = await tx
    .insert(siteAssets)
    .values({ orgId, mediaType: type, size: buffer.length })
    .returning({ id: siteAssets.id });
  await storage.write(orgId, asset!.id, buffer);
  return { assetId: asset!.id };
}

export async function readMedia(
  tx: OrgTransaction,
  storage: MediaStorage,
  orgId: string,
  assetId: string,
  publishedOnly: boolean,
) {
  const [asset] = await tx.select().from(siteAssets).where(eq(siteAssets.id, assetId)).limit(1);
  if (!asset) throw new NotFoundException("Imagem não encontrada.");
  if (publishedOnly) {
    const [attached] = await tx
      .select({ id: siteEntries.id })
      .from(siteEntries)
      .where(sql`${siteEntries.published} -> 'image' ->> 'assetId' = ${assetId}`)
      .limit(1);
    if (!attached) {
      const [appearance] = await tx
        .select({ orgId: orgAppearance.orgId })
        .from(orgAppearance)
        .where(
          sql`${orgAppearance.published} -> 'brasao' ->> 'assetId' = ${assetId}
          OR ${orgAppearance.published} -> 'marca' ->> 'assetId' = ${assetId}
          OR ${orgAppearance.published} -> 'marcaEscura' ->> 'assetId' = ${assetId}
          OR ${orgAppearance.published} -> 'campanhas' @> jsonb_build_array(jsonb_build_object('foto', jsonb_build_object('assetId', ${assetId}::text)))
          OR (${orgAppearance.published} ->> 'capa' = 'foto'
            AND ${orgAppearance.published} -> 'fotoCapa' ->> 'assetId' = ${assetId})`,
        )
        .limit(1);
      if (!appearance) throw new NotFoundException("Imagem não encontrada.");
    }
  }
  try {
    const bytes = await storage.read(orgId, assetId);
    return { bytes, mediaType: asset.mediaType };
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      throw new NotFoundException("Imagem não encontrada.");
    throw error;
  }
}
