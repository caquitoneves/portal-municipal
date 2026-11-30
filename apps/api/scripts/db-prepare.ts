import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { provisionDatabase, migrateDatabase } from "../src/platform/db/setup.ts";

loadEnvFile(fileURLToPath(new URL("../../../infra/.env", import.meta.url)));
const env = z
  .object({
    POSTGRES_PASSWORD: z.string().min(16),
    PORTAL_OWNER_PASSWORD: z.string().min(16),
    PORTAL_APP_PASSWORD: z.string().min(16),
  })
  .parse(process.env);

function localUrl(role: string, password: string): string {
  const url = new URL("postgresql://127.0.0.1:5432/portal");
  url.username = role;
  url.password = password;
  return url.href;
}

await provisionDatabase(localUrl("portal_admin", env.POSTGRES_PASSWORD), {
  portal_owner: env.PORTAL_OWNER_PASSWORD,
  portal_app: env.PORTAL_APP_PASSWORD,
});
await migrateDatabase(localUrl("portal_owner", env.PORTAL_OWNER_PASSWORD));
console.log("Papéis locais configurados e migrações aplicadas.");
