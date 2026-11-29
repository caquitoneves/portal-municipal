import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface EntradaCache<T> {
  url: string;
  coletadoEm: string;
  dados: T;
}

/**
 * Cache local das respostas de rede (CLAUDE.md regra 8), em disco,
 * chaveado por URL. Um arquivo por URL em `.cache/<hash da URL>.json`, com a
 * data da coleta original -- `--sem-cache` (fora desta classe) decide
 * ignorar o cache, nao esta classe.
 */
export class CacheEmDisco {
  private readonly diretorio: string;

  constructor(diretorio: string) {
    this.diretorio = diretorio;
  }

  private caminhoPara(url: string): string {
    const hash = createHash("sha256").update(url).digest("hex");
    return join(this.diretorio, `${hash}.json`);
  }

  ler<T>(url: string): EntradaCache<T> | null {
    const caminho = this.caminhoPara(url);
    if (!existsSync(caminho)) {
      return null;
    }
    const bruto = readFileSync(caminho, "utf8");
    return JSON.parse(bruto) as EntradaCache<T>;
  }

  gravar<T>(url: string, dados: T, coletadoEm: string): void {
    mkdirSync(this.diretorio, { recursive: true });
    const entrada: EntradaCache<T> = { url, coletadoEm, dados };
    writeFileSync(this.caminhoPara(url), JSON.stringify(entrada, null, 2), "utf8");
  }

  /**
   * Conteúdo binário (ex.: PDF do RREO) ao lado do JSON de metadados da
   * mesma URL, em `<hash>.bin` -- evita inflar o JSON com base64.
   */
  private caminhoBytesPara(url: string): string {
    return this.caminhoPara(url).replace(/\.json$/, ".bin");
  }

  lerBytes(url: string): Uint8Array | null {
    const caminho = this.caminhoBytesPara(url);
    return existsSync(caminho) ? new Uint8Array(readFileSync(caminho)) : null;
  }

  gravarBytes(url: string, bytes: Uint8Array): void {
    mkdirSync(this.diretorio, { recursive: true });
    writeFileSync(this.caminhoBytesPara(url), bytes);
  }
}
