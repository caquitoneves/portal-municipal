import { asc, gte } from "drizzle-orm";
import { orgHolidays } from "../db/schema/sic.ts";
import type { OrgTransaction } from "../db/with-org.ts";

export async function calendar(tx: OrgTransaction, from: string) {
  return (
    await tx
      .select({ day: orgHolidays.day })
      .from(orgHolidays)
      .where(gte(orgHolidays.day, from))
      .orderBy(asc(orgHolidays.day))
  ).map(({ day }) => day);
}
