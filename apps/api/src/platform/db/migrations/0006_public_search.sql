CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA portal;
--> statement-breakpoint
CREATE TEXT SEARCH CONFIGURATION portal.portuguese_unaccent (COPY = pg_catalog.portuguese);
--> statement-breakpoint
ALTER TEXT SEARCH CONFIGURATION portal.portuguese_unaccent
  ALTER MAPPING FOR asciiword, asciihword, hword_asciipart, word, hword, hword_part
  WITH portal.unaccent, pg_catalog.portuguese_stem;
--> statement-breakpoint
ALTER TABLE portal.site_entries ADD COLUMN search_document tsvector
  GENERATED ALWAYS AS (
    CASE WHEN kind IN ('page', 'news') AND published IS NOT NULL THEN
      setweight(to_tsvector('portal.portuguese_unaccent', coalesce(published->>'title', '')), 'A')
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
