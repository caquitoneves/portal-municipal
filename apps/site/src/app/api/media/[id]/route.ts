import { publicAssetIdSchema } from "@portal/contracts";
import { mediaUrl, normalizeHost } from "../../../../site-api.ts";

const imageTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml"]);
const cacheHeaders = { "Cache-Control": "no-store" };

function empty(status: number) {
  return new Response(null, { status, headers: cacheHeaders });
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const host = normalizeHost(request.headers.get("host"));
  const id = publicAssetIdSchema.safeParse((await context.params).id);
  if (!host || !id.success) return empty(404);
  const upstream = await fetch(mediaUrl(host, id.data), {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (!upstream) return empty(503);
  const type = upstream.headers.get("content-type");
  if (!upstream.ok || !type || !imageTypes.has(type)) {
    return empty(upstream.status >= 500 ? 503 : 404);
  }
  return new Response(upstream.body, {
    headers: {
      "Content-Type": type,
      ...cacheHeaders,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
