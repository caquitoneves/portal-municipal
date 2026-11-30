import { Inject, Injectable } from "@nestjs/common";
import type { PublicOrg } from "@portal/contracts";
import { DatabaseService } from "../../platform/db/database.service.ts";

const ttlMs = 5 * 60 * 1000;
const maxHosts = 256;

@Injectable()
export class PublicOrganizations {
  private readonly profiles = new Map<string, { profile: PublicOrg; expiresAt: number }>();

  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async resolve(host: string): Promise<PublicOrg | null> {
    const cached = this.profiles.get(host);
    if (cached && cached.expiresAt > Date.now()) return cached.profile;
    this.profiles.delete(host);

    const profile = await (await this.database.access()).publicOrgProfile(host);
    if (profile) {
      if (this.profiles.size >= maxHosts) this.profiles.delete(this.profiles.keys().next().value!);
      this.profiles.set(host, { profile, expiresAt: Date.now() + ttlMs });
    }
    return profile;
  }
}
