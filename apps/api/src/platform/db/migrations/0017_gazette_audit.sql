ALTER TABLE portal.audit_events
  DROP CONSTRAINT audit_event_publication_fingerprint,
  ADD CONSTRAINT audit_event_publication_fingerprint CHECK (
    (action NOT IN ('site.publish', 'transparency.publish', 'gazette.publish', 'gazette.errata.publish')
      AND published_version IS NULL AND published_hash IS NULL)
    OR (
      action IN ('site.publish', 'transparency.publish', 'gazette.publish', 'gazette.errata.publish')
      AND published_version IS NOT NULL AND published_version > 0
      AND published_hash IS NOT NULL AND published_hash ~ '^[0-9a-f]{64}$'
    )
  ) NOT VALID;
