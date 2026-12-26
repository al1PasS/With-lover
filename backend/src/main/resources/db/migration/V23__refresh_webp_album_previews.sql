-- Legacy WebP originals remain intact. Both preview sizes are regenerated on
-- demand, including large previews which have no thumbnail_revision check.
UPDATE album_photos
SET thumbnail = NULL,
    thumbnail_mime_type = NULL,
    thumbnail_revision = NULL,
    large_thumbnail = NULL,
    large_thumbnail_mime_type = NULL
WHERE mime_type = 'image/webp'
  AND content IS NOT NULL
  AND (thumbnail IS NOT NULL OR large_thumbnail IS NOT NULL);
