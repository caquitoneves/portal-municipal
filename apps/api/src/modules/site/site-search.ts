import { siteSearchResultsSchema, type SiteSearchResult } from "@portal/contracts";
import { sql } from "drizzle-orm";
import type { OrgTransaction } from "../../platform/db/with-org.ts";

export async function searchPublished(tx: OrgTransaction, query: string) {
  const { rows } = await tx.execute<SiteSearchResult>(sql`
    SELECT e.id, e.kind, e.slug, e.published->>'title' AS title
      FROM portal.site_entries e
      CROSS JOIN websearch_to_tsquery('portal.portuguese_unaccent', ${query}) AS q(terms)
     WHERE e.search_document IS NOT NULL AND e.search_document @@ q.terms
     ORDER BY
       (lower(portal.unaccent(e.published->>'title')) = lower(portal.unaccent(${query}))) DESC,
       ts_rank(e.search_document, q.terms) DESC, e.published_at DESC, e.id
     LIMIT 30
  `);
  return siteSearchResultsSchema.parse(rows);
}
