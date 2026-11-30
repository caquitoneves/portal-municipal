import { HealthSchema } from "@portal/contracts";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarApp } from "./app.ts";
import { lerEnv } from "./env.ts";

describe("API: rota de saúde", () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await criarApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app?.close();
  });

  it("GET /api/health responde 200 no formato do contrato", async () => {
    const resposta = await app.inject({ method: "GET", url: "/api/health" });

    expect(resposta.statusCode).toBe(200);
    expect(HealthSchema.parse(resposta.json())).toEqual({ status: "ok", service: "api" });
  });

  it("rota fora do prefixo /api não existe", async () => {
    const resposta = await app.inject({ method: "GET", url: "/health" });

    expect(resposta.statusCode).toBe(404);
  });
});

describe("lerEnv", () => {
  it("usa 127.0.0.1:3001 por padrão e recusa porta inválida", () => {
    expect(lerEnv({})).toEqual({ API_PORT: 3001, API_HOST: "127.0.0.1" });
    expect(() => lerEnv({ API_PORT: "porta" })).toThrow();
  });
});
