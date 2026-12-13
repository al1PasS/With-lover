package cn.shiguang;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriUtils;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

@Service
class AlbumService {
    private static final int THUMBNAIL_REVISION = 2;
    private final JdbcTemplate db;
    private final ActivityService activity;
    private final AlbumImages images;
    AlbumService(JdbcTemplate db, ActivityService activity, AlbumImages images) {
        this.db = db;
        this.activity = activity;
        this.images = images;
    }

    record Input(@NotBlank @Size(max=80) String title, @NotNull @Size(max=300) String description,
                 @NotNull @Pattern(regexp="event|thing") String category, @NotNull LocalDate date) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record AlbumUpdate(@NotBlank @Size(max=80) String title, @NotNull @Size(max=300) String description,
                       @Pattern(regexp="event|thing") String category) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Photo(String id,String src,String thumbnail,String largeThumbnail,String note,String date,Integer width,Integer height) {}
    record Album(String id,String title,String description,String category,String date,String coverId,Photo cover,int photoCount) {}
    record Detail(Album album,List<Photo> photos) {}
    record Upload(List<Photo> photos,List<Integer> rejected) {}
    record PhotoOrder(
        @NotNull List<@NotBlank @Size(max=255) String> previousPhotoIds,
        @NotNull List<@NotBlank @Size(max=255) String> photoIds
    ) {}
    record Image(String mime,byte[] content,String redirect) {}

    List<Album> list(boolean publicRead) {
        return db.query("""
            SELECT c.*,COALESCE(chosen.id, first_photo.id) AS photo_id,
                COALESCE(chosen.photo_date, first_photo.photo_date) AS photo_date,
                COALESCE(chosen.note, first_photo.note) AS note,
                COALESCE(chosen.width, first_photo.width) AS width,
                COALESCE(chosen.height, first_photo.height) AS height, totals.photo_count
            FROM album_collections c
            CROSS JOIN LATERAL (SELECT count(*) AS photo_count FROM album_photos p WHERE p.album_id=c.id) totals
            LEFT JOIN album_photos chosen ON chosen.album_id=c.id AND chosen.id=c.cover_id
            LEFT JOIN LATERAL (
                SELECT p.id,p.photo_date,p.note,p.width,p.height FROM album_photos p
                WHERE p.album_id=c.id AND chosen.id IS NULL
                ORDER BY p.sort_order,p.id LIMIT 1
            ) first_photo ON true
            ORDER BY c.created_at DESC,c.sort_order,c.id
            """, (rs,n) -> {
            String id = rs.getString("id"), cover = rs.getString("photo_id");
            return new Album(id,rs.getString("title"),rs.getString("description"),rs.getString("category"),
                rs.getString("album_date"),rs.getString("cover_id"),
                cover == null ? null : photo(publicRead,id,cover,rs.getString("note"),rs.getString("photo_date"),
                    rs.getObject("width",Integer.class),rs.getObject("height",Integer.class)),rs.getInt("photo_count"));
        });
    }

    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Detail detail(String id,boolean publicRead) {
        // A detail query reads metadata only; image bytes are fetched independently.
        var albums = db.query("SELECT * FROM album_collections WHERE id=?", (rs,n) ->
            new Album(id,rs.getString("title"),rs.getString("description"),rs.getString("category"),
                rs.getString("album_date"),rs.getString("cover_id"),null,0),id);
        if (albums.isEmpty()) throw missing();
        Album album = albums.getFirst();
        var photos = db.query("SELECT id,note,photo_date,width,height FROM album_photos WHERE album_id=? ORDER BY sort_order,id",
            (rs,n) -> photo(publicRead,id,rs.getString(1),rs.getString(2),rs.getString(3),
                rs.getObject(4,Integer.class),rs.getObject(5,Integer.class)),id);
        Photo cover = photos.stream().filter(p -> p.id().equals(album.coverId())).findFirst().orElse(photos.isEmpty() ? null : photos.getFirst());
        return new Detail(new Album(id,album.title(),album.description(),album.category(),album.date(),album.coverId(),cover,photos.size()),photos);
    }

    @Transactional public Album create(Input in) {
        String id=UUID.randomUUID().toString(), title=in.title().strip();
        db.update("INSERT INTO album_collections(id,title,description,category,album_date) VALUES(?,?,?,?,?)",
            id,title,in.description().strip(),in.category(),in.date().toString());
        activity.record("albums",id,"created",title,"新增了相册",ActivityService.route("albums",id));
        return new Album(id,title,in.description().strip(),in.category(),in.date().toString(),null,null,0);
    }

    @Transactional public AlbumUpdate update(String id, AlbumUpdate input) {
        lock(id);
        var update = new AlbumUpdate(input.title().strip(), input.description().strip(), input.category());
        if (db.update("""
            UPDATE album_collections SET title=?, description=?, category=COALESCE(?,category) WHERE id=?
            AND (title IS DISTINCT FROM ? OR description IS DISTINCT FROM ? OR category IS DISTINCT FROM COALESCE(?,category))
            """, update.title(), update.description(), update.category(), id,
            update.title(), update.description(), update.category()) > 0) {
            activity.record("albums", id, "updated", update.title(), "修改了相册信息", ActivityService.route("albums", id));
        }
        return update;
    }

    @Transactional public Upload add(String id,List<AlbumImages.Image> uploads,List<Integer> rejected) {
        String title = lock(id);
        if (uploads.isEmpty()) return new Upload(List.of(),rejected);
        long order = db.queryForObject("SELECT COALESCE(max(sort_order),0) FROM album_photos WHERE album_id=?",Long.class,id);
        String date=LocalDate.now(ZoneId.of("Asia/Shanghai")).toString();
        List<Photo> added=new ArrayList<>();
        for (var image:uploads) {
            String photo=UUID.randomUUID().toString();
            var dimensions=image.dimensions();
            db.update("""
                INSERT INTO album_photos(album_id,id,photo_date,mime_type,content,thumbnail,
                    thumbnail_mime_type,thumbnail_revision,sort_order,width,height)
                VALUES(?,?,?,'image/jpeg',?,?,'image/jpeg',?,?,?,?)
                """,id,photo,date,image.content(),image.thumbnail(),THUMBNAIL_REVISION,++order,
                dimensions.width(),dimensions.height());
            added.add(photo(false,id,photo,"",date,dimensions.width(),dimensions.height()));
        }
        activity.record("albums",id,"updated",title,"添加了 "+added.size()+" 张照片",
            ActivityService.route("albums",id),new ActivityService.PhotoUpdate("added",added.stream().map(Photo::id).toList()));
        return new Upload(added,rejected);
    }

    @Transactional public void cover(String id,String photo) {
        String title=lock(id);
        if (!db.queryForObject("SELECT EXISTS(SELECT 1 FROM album_photos WHERE album_id=? AND id=?)",Boolean.class,id,photo)) throw missing();
        if (db.update("UPDATE album_collections SET cover_id=? WHERE id=? AND cover_id IS DISTINCT FROM ?",photo,id,photo)>0)
            activity.record("albums",id,"updated",title,"更换了相册封面",ActivityService.route("albums",id),
                new ActivityService.PhotoUpdate("cover",List.of(photo)));
    }

    @Transactional public void deletePhoto(String id,String photo) {
        String title=lock(id);
        if (db.update("DELETE FROM album_photos WHERE album_id=? AND id=?",id,photo)==0) throw missing();
        db.update("UPDATE album_collections SET cover_id=NULL WHERE id=? AND cover_id=?",id,photo);
        activity.record("albums",id,"updated",title,"移除了 1 张照片",ActivityService.route("albums",id));
    }

    @Transactional public Detail reorder(String id, PhotoOrder input) {
        String title = lock(id);
        var existing = db.queryForList("""
            SELECT id FROM album_photos WHERE album_id=? ORDER BY sort_order,id
            """, String.class, id);
        var desired = input.photoIds();
        if (existing.equals(desired)) return detail(id, false);
        if (!existing.equals(input.previousPhotoIds()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "照片刚有变动，请按最新顺序重试");
        if (desired.size() != existing.size() || !new HashSet<>(desired).equals(new HashSet<>(existing)))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "排序须包含这本相册的全部照片，每张只能出现一次");

        var changes = new ArrayList<Object[]>();
        for (int index = 0; index < desired.size(); index++) {
            changes.add(new Object[] { index + 1L, id, desired.get(index) });
        }
        db.batchUpdate("UPDATE album_photos SET sort_order=? WHERE album_id=? AND id=?", changes);
        activity.record("albums", id, "updated", title, "调整了照片顺序", ActivityService.route("albums", id));
        return detail(id, false);
    }

    @Transactional public void delete(String id) {
        String title=lock(id);
        db.update("DELETE FROM album_collections WHERE id=?",id);
        activity.record("albums",id,"deleted",title,"删除了相册",ActivityService.route("albums",id));
    }

    Image image(String id,String photo) {
        return db.query("SELECT mime_type,content,static_src FROM album_photos WHERE album_id=? AND id=?",
            (rs,n)->new Image(rs.getString(1),rs.getBytes(2),rs.getString(3)),id,photo)
            .stream().findFirst().orElseThrow(AlbumService::missing);
    }

    Image preview(String id,String photo,AlbumImages.AlbumPreview variant) {
        boolean large = variant == AlbumImages.AlbumPreview.LARGE;
        record ImageSource(Image image, boolean cached) {}
        var source=db.query("""
            SELECT COALESCE(cached_mime,mime_type), COALESCE(cached,content), static_src, cached IS NOT NULL
            FROM (
                SELECT mime_type,content,static_src,
                    CASE WHEN ? THEN large_thumbnail WHEN thumbnail_revision=? THEN thumbnail END AS cached,
                    CASE WHEN ? THEN large_thumbnail_mime_type
                         WHEN thumbnail_revision=? THEN thumbnail_mime_type END AS cached_mime
                FROM album_photos WHERE album_id=? AND id=?
            ) photo
            """, (rs,n)->new ImageSource(new Image(rs.getString(1),rs.getBytes(2),rs.getString(3)),
                rs.getBoolean(4)),large,THUMBNAIL_REVISION,large,THUMBNAIL_REVISION,id,photo)
            .stream().findFirst().orElseThrow(AlbumService::missing);
        Image image = source.image();
        if (source.cached() || image.redirect()!=null) return image;

        var preview = images.albumThumbnail(image.content(), variant);
        var size = images.dimensions(image.content());
        Integer width = size == null ? null : size.width(), height = size == null ? null : size.height();
        if (large) {
            db.update("""
                UPDATE album_photos SET large_thumbnail=?,large_thumbnail_mime_type=?,
                    width=COALESCE(width,?),height=COALESCE(height,?)
                WHERE album_id=? AND id=? AND large_thumbnail IS NULL
                """,preview.content(),preview.mime(),width,height,id,photo);
        } else {
            db.update("""
                UPDATE album_photos SET thumbnail=?,thumbnail_mime_type=?,thumbnail_revision=?,
                    width=COALESCE(width,?),height=COALESCE(height,?)
                WHERE album_id=? AND id=? AND (thumbnail_revision IS DISTINCT FROM ? OR thumbnail IS NULL)
                """,preview.content(),preview.mime(),THUMBNAIL_REVISION,width,height,id,photo,THUMBNAIL_REVISION);
        }
        return new Image(preview.mime(),preview.content(),null);
    }

    private String lock(String id) {
        var rows=db.query("SELECT title FROM album_collections WHERE id=? FOR UPDATE",(rs,n)->rs.getString(1),id);
        if (rows.isEmpty()) throw missing();
        return rows.getFirst();
    }
    private static Photo photo(boolean publicRead,String album,String id,String note,String date,Integer width,Integer height) {
        String src="/api/v1"+(publicRead?"/public":"")+"/albums/"+encode(album)+"/photos/"+encode(id);
        String thumbnail = src + "?thumbnail=true";
        return new Photo(id,src,thumbnail,thumbnail+"&large=true",note,date,width,height);
    }
    private static String encode(String id) { return UriUtils.encodePathSegment(id, StandardCharsets.UTF_8); }
    private static ResponseStatusException missing() { return new ResponseStatusException(HttpStatus.NOT_FOUND,"相册或照片已删除"); }
}
