ALTER TABLE album_photos
    ADD COLUMN width INTEGER,
    ADD COLUMN height INTEGER,
    ADD COLUMN thumbnail_mime_type VARCHAR(32);
