import { describe, expect, it } from "vitest";
import { LimitadorPorDominio } from "./limitador.ts";

describe("LimitadorPorDominio", () => {
  it("executa tarefas do mesmo dominio em sequencia, respeitando o intervalo minimo", async () => {
    const limitador = new LimitadorPorDominio(50);
    const inicios: number[] = [];

    const tarefa = (): Promise<void> => {
      inicios.push(Date.now());
      return new Promise((resolve) => setTimeout(resolve, 10));
    };

    await Promise.all([
      limitador.executar("https://mesmo-dominio.gov.br/a", tarefa),
      limitador.executar("https://mesmo-dominio.gov.br/b", tarefa),
      limitador.executar("https://mesmo-dominio.gov.br/c", tarefa),
    ]);

    expect(inicios).toHaveLength(3);
    expect(inicios[1]! - inicios[0]!).toBeGreaterThanOrEqual(45);
    expect(inicios[2]! - inicios[1]!).toBeGreaterThanOrEqual(45);
  });

  it("nao faz dominios diferentes esperarem um pelo outro", async () => {
    const limitador = new LimitadorPorDominio(200);
    const inicio = Date.now();

    await Promise.all([
      limitador.executar("https://dominio-a.gov.br/", () => Promise.resolve()),
      limitador.executar("https://dominio-b.gov.br/", () => Promise.resolve()),
    ]);

    expect(Date.now() - inicio).toBeLessThan(100);
  });

  it("propaga o erro da tarefa sem travar a fila do dominio para a proxima chamada", async () => {
    const limitador = new LimitadorPorDominio(10);

    await expect(
      limitador.executar("https://mesmo-dominio.gov.br/a", () => Promise.reject(new Error("boom"))),
    ).rejects.toThrow("boom");

    await expect(
      limitador.executar("https://mesmo-dominio.gov.br/b", () => Promise.resolve("ok")),
    ).resolves.toBe("ok");
  });
});
