ALTER TABLE album_photos
    ADD COLUMN thumbnail_revision SMALLINT,
    ADD COLUMN large_thumbnail BYTEA,
    ADD COLUMN large_thumbnail_mime_type VARCHAR(32);
