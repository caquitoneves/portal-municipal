ALTER TABLE portal.audit_events
  ADD COLUMN published_version integer,
  ADD COLUMN published_hash text,
  ADD CONSTRAINT audit_event_publication_fingerprint CHECK (
    (action <> 'site.publish' AND published_version IS NULL AND published_hash IS NULL)
    OR (
      action = 'site.publish' AND published_version IS NOT NULL AND published_version > 0
      AND published_hash IS NOT NULL AND published_hash ~ '^[0-9a-f]{64}$'
    )
  ) NOT VALID;
