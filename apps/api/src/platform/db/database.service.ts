import {
  Inject,
  Injectable,
  ServiceUnavailableException,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { API_ENV, type Env } from "../../env.ts";
import { createDatabaseAccess } from "./with-org.ts";

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private connected?: ReturnType<typeof createDatabaseAccess>;

  constructor(@Inject(API_ENV) private readonly env: Env) {}

  access() {
    if (!this.env.DATABASE_URL)
      throw new ServiceUnavailableException("Banco da API não configurado.");
    this.connected ??= createDatabaseAccess(this.env.DATABASE_URL).catch((error: unknown) => {
      this.connected = undefined;
      throw error;
    });
    return this.connected;
  }

  async onApplicationShutdown() {
    const access = await this.connected?.catch(() => undefined);
    await access?.close();
  }
}
