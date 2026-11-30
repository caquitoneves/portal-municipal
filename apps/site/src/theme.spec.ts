import { describe, expect, it } from "vitest";
import { readableBrand } from "./theme.ts";

describe("tema do órgão", () => {
  it("usa a cor configurada somente quando o texto branco tem contraste AA", () => {
    expect(readableBrand("#17427A")).toBe("#17427A");
    expect(readableBrand("#FFFFFF")).toBe(readableBrand());
    expect(readableBrand("url(https://example.test)")).toBe(readableBrand());
  });
});
