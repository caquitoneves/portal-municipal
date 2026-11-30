import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { AppModule } from "./app.module.ts";
import { lerEnv } from "./env.ts";

/**
 * Cria a aplicação com o adaptador Fastify e o prefixo /api. O painel chama
 * a API pela mesma origem (proxy do Vite), o que permite o cookie de sessão
 * SameSite=Strict (ARCHITECTURE §6.1).
 */
export async function criarApp(env = lerEnv()): Promise<NestFastifyApplication> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.configure(env),
    new FastifyAdapter(),
    {
      logger: ["error", "warn"],
    },
  );
  app.setGlobalPrefix("api");
  return app;
}
