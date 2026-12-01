import { describe, expect, it } from "vitest";
import {
  transparencyLoadRequestSchema,
  transparencyPublishRequestSchema,
  transparencyScopeSchema,
} from "./index.ts";

const file = { name: "Empenho-2025-12.txt", base64: Buffer.from("0Empenho").toString("base64") };
const scope = { managementUnit: "9001", period: "202512" };

describe("contratos da carga do D1", () => {
  it("aceita arquivos em base64 e unidades e competências declaradas", () => {
    expect(transparencyLoadRequestSchema.parse({ files: [file], scopes: [scope] })).toEqual({
      files: [file],
      scopes: [scope],
    });
  });

  it("recusa órgão no corpo: o órgão vem só da sessão", () => {
    const withOrg = { files: [file], scopes: [scope], orgId: crypto.randomUUID() };
    expect(transparencyLoadRequestSchema.safeParse(withOrg).success).toBe(false);
    expect(
      transparencyLoadRequestSchema.safeParse({
        files: [file],
        scopes: [{ ...scope, orgId: crypto.randomUUID() }],
      }).success,
    ).toBe(false);
  });

  it("recusa competência inválida, nome com caminho e lote vazio", () => {
    expect(
      transparencyScopeSchema.safeParse({ managementUnit: "9001", period: "202513" }).success,
    ).toBe(false);
    expect(
      transparencyLoadRequestSchema.safeParse({
        files: [{ ...file, name: "../Empenho.txt" }],
        scopes: [scope],
      }).success,
    ).toBe(false);
    expect(transparencyLoadRequestSchema.safeParse({ files: [], scopes: [scope] }).success).toBe(
      false,
    );
  });

  it("exige na confirmação o hash da prévia", () => {
    expect(transparencyPublishRequestSchema.safeParse({ loadHash: "a".repeat(64) }).success).toBe(
      true,
    );
    expect(transparencyPublishRequestSchema.safeParse({ loadHash: "xyz" }).success).toBe(false);
    expect(transparencyPublishRequestSchema.safeParse({}).success).toBe(false);
  });
});
