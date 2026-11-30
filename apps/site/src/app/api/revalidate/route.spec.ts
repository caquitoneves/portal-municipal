import { revalidateTag } from "next/cache";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route.ts";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));

const token = "fixture-token-site-revalidation";
const orgId = "019ac8ba-ad1c-7ce6-adfd-0729cce6827c";
function request(payload: unknown, credential = token) {
  return new Request("http://localhost/api/revalidate", {
    method: "POST",
    headers: { authorization: "Bearer " + credential, "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("revalidação de publicação", () => {
  it("rejeita credencial inválida ou tags enviadas pelo cliente", async () => {
    vi.stubEnv("SITE_REVALIDATION_TOKEN", token);
    expect((await POST(request({ orgId, kind: "news" }, "segredo-incorreto"))).status).toBe(401);
    expect((await POST(request({ orgId, kind: "news", tags: ["org:outro"] }))).status).toBe(400);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("expira apenas as tags do órgão e da página publicada", async () => {
    vi.stubEnv("SITE_REVALIDATION_TOKEN", token);
    expect((await POST(request({ orgId, kind: "page", slug: "prefeitura" }))).status).toBe(204);
    expect(vi.mocked(revalidateTag).mock.calls).toEqual([
      ["org:" + orgId, { expire: 0 }],
      ["org:" + orgId + ":page:prefeitura", { expire: 0 }],
    ]);
  });
});
