import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Inject, Injectable } from "@nestjs/common";
import { API_ENV, type Env } from "../../env.ts";

export interface MediaStorage {
  write(orgId: string, id: string, buffer: Buffer): Promise<void>;
  read(orgId: string, id: string): Promise<Buffer>;
}

@Injectable()
export class LocalStorage implements MediaStorage {
  private readonly root: string;

  constructor(@Inject(API_ENV) env: Env) {
    this.root =
      env.API_STORAGE_DIR ?? fileURLToPath(new URL("../../../.local/media/", import.meta.url));
  }

  async write(orgId: string, id: string, buffer: Buffer): Promise<void> {
    const folder = join(this.root, orgId);
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, id), buffer, { flag: "wx" });
  }

  read(orgId: string, id: string): Promise<Buffer> {
    return readFile(join(this.root, orgId, id));
  }
}
