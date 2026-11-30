import { createHash, timingSafeEqual } from "node:crypto";
import { revalidationSchema, siteCacheTags } from "@portal/contracts";
import { revalidateTag } from "next/cache";

function digest(text: string) {
  return createHash("sha256").update(text).digest();
}

export async function POST(request: Request) {
  const token = process.env.SITE_REVALIDATION_TOKEN;
  if (
    !token ||
    !timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest("Bearer " + token))
  ) {
    return new Response(null, { status: 401 });
  }
  const publication = revalidationSchema.safeParse(await request.json().catch(() => null));
  if (!publication.success) return new Response(null, { status: 400 });
  for (const tag of siteCacheTags(publication.data)) revalidateTag(tag, { expire: 0 });
  return new Response(null, { status: 204 });
}
