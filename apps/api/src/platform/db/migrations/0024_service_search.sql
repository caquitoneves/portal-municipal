ALTER TABLE portal.site_entries DROP COLUMN search_document;
--> statement-breakpoint
ALTER TABLE portal.site_entries ADD COLUMN search_document tsvector
  GENERATED ALWAYS AS (
    CASE WHEN kind IN ('page', 'news', 'service') AND published IS NOT NULL THEN
      setweight(
        to_tsvector(
          'portal.portuguese_unaccent',
          replace(coalesce(published->>'title', ''), '2ª via', '2ª via segunda via')
        ),
        'A'
      )
      || setweight(
        to_tsvector('portal.portuguese_unaccent', coalesce(published->>'requirements', '') || ' ' ||
          coalesce(published->>'steps', '') || ' ' || coalesce(published->>'channel', '')),
        'B'
      )
      || setweight(
        jsonb_to_tsvector(
          'portal.portuguese_unaccent',
          jsonb_path_query_array(published, 'strict $.body.** ? (@.type == "text").text', '{}'::jsonb, true),
          '["string"]'
        ),
        'B'
      )
    END
  ) STORED;
--> statement-breakpoint
CREATE INDEX site_entries_search_idx ON portal.site_entries USING gin (search_document)
  WHERE search_document IS NOT NULL;
