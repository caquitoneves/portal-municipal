import { fileURLToPath } from "node:url";

/**
 * Caminho absoluto da raiz do monorepo, calculado a partir deste arquivo
 * (nao do `cwd`): `pnpm --filter diag dev` roda com `cwd` em `apps/diag`,
 * mas `rules/` e `out/` vivem na raiz.
 */
export const REPO_ROOT = fileURLToPath(new URL("../../../..", import.meta.url));
