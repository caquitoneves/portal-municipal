import { describe, expect, it } from "vitest";
import { HealthSchema } from "./index.ts";

describe("HealthSchema", () => {
  it("aceita a resposta de saúde de um app conhecido", () => {
    expect(HealthSchema.parse({ status: "ok", service: "api" })).toEqual({
      status: "ok",
      service: "api",
    });
  });

  it("recusa status diferente de ok e serviço desconhecido", () => {
    expect(HealthSchema.safeParse({ status: "erro", service: "api" }).success).toBe(false);
    expect(HealthSchema.safeParse({ status: "ok", service: "diag" }).success).toBe(false);
  });
});
