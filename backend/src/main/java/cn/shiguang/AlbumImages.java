package cn.shiguang;

import net.coobird.thumbnailator.Thumbnails;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import javax.imageio.ImageIO;
import javax.imageio.metadata.IIOMetadataNode;
import javax.imageio.stream.FileCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.awt.Color;
import java.awt.color.CMMException;
import java.awt.color.ICC_ColorSpace;
import java.awt.color.ICC_Profile;
import java.awt.color.ProfileDataException;
import java.awt.image.BufferedImage;
import java.awt.image.ColorConvertOp;
import java.awt.image.ComponentColorModel;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.IOException;
import java.util.Set;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.zip.InflaterInputStream;

@Component
class AlbumImages {
    static final long MAX_PHOTO_BYTES = 50L * 1024 * 1024;
    private final Semaphore slots = new Semaphore(2, true);
    private final Semaphore albumThumbnailSlots = new Semaphore(2, true);
    record Dimensions(int width, int height) {}
    record Image(byte[] content, byte[] thumbnail, Dimensions dimensions) {}
    enum AlbumPreview {
        STANDARD(640, 0.88), LARGE(1440, 0.90);

        final int maxSide;
        final double quality;

        AlbumPreview(int maxSide, double quality) {
            this.maxSide = maxSide;
            this.quality = quality;
        }
    }

    Image prepare(MultipartFile file) {
        if (file.isEmpty() || file.getSize() > MAX_PHOTO_BYTES) throw invalid();
        if (!slots.tryAcquire()) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "照片正在处理中，请稍后重试");
        try (var raw = file.getInputStream()) {
            BufferedImage source = read(raw, 1800, true);
            try {
                Dimensions dimensions = fit(source, 1800);
                var preview = AlbumPreview.STANDARD;
                return new Image(jpeg(source, dimensions, 0.88),
                    jpeg(source, fit(source, preview.maxSide), preview.quality), dimensions);
            } finally { source.flush(); }
        } catch (IOException | IllegalArgumentException e) { throw invalid(); }
        finally { slots.release(); }
    }

    record Thumbnail(String mime, byte[] content) {}

    Thumbnail thumbnail(byte[] bytes) {
        return queuedThumbnail(slots, bytes, 640, 0.83, false);
    }

    Thumbnail albumThumbnail(byte[] bytes, AlbumPreview preview) {
        return queuedThumbnail(albumThumbnailSlots, bytes, preview.maxSide, preview.quality, true);
    }

    // One page can request eight uncached cards at once. Wait for a decoder without raising the memory limit.
    private Thumbnail queuedThumbnail(Semaphore pool, byte[] bytes, int maxSide, double quality, boolean manageColor) {
        try {
            if (pool.tryAcquire(8, TimeUnit.SECONDS)) {
                try { return makeThumbnail(bytes, maxSide, quality, manageColor); }
                finally { pool.release(); }
            }
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "缩略图正在处理，请稍后重试");
    }

    private Thumbnail makeThumbnail(byte[] bytes, int maxSide, double quality, boolean manageColor) {
        try {
            // Keep enough samples for the resizer to average fine detail in album previews.
            int decodeSide = manageColor ? maxSide * 2 : maxSide;
            BufferedImage source = read(new ByteArrayInputStream(bytes), decodeSide, manageColor);
            try {
                var size = fit(source, maxSide);
                if (!source.getColorModel().hasAlpha())
                    return new Thumbnail("image/jpeg", jpeg(source, size, quality));
                try (var out = new ByteArrayOutputStream()) {
                    Thumbnails.of(source).forceSize(size.width(), size.height())
                        .outputFormat("png").toOutputStream(out);
                    return new Thumbnail("image/png", out.toByteArray());
                }
            } finally { source.flush(); }
        } catch (IOException | IllegalArgumentException e) { throw invalid(); }
    }

    Dimensions dimensions(byte[] bytes) {
        try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
            var readers = ImageIO.getImageReaders(stream);
            if (!readers.hasNext()) return null;
            var reader = readers.next();
            try {
                reader.setInput(stream, true, true);
                return new Dimensions(reader.getWidth(0), reader.getHeight(0));
            } finally { reader.dispose(); }
        } catch (IOException | IllegalArgumentException e) { return null; }
    }

    private BufferedImage read(InputStream raw, int target, boolean manageColor) throws IOException {
        try (var stream = new FileCacheImageInputStream(raw, null)) {
            var readers = ImageIO.getImageReaders(stream);
            if (!readers.hasNext()) throw invalid();
            var reader = readers.next();
            try {
                String format = reader.getFormatName();
                if (!Set.of("JPEG", "png", "PNG", "WebP", "webp", "GIF", "gif").contains(format)) throw invalid();
                boolean readPngProfile = manageColor && "png".equalsIgnoreCase(format);
                reader.setInput(stream, true, !readPngProfile);
                int width = reader.getWidth(0), height = reader.getHeight(0);
                if (width < 1 || height < 1 || width > 16000 || height > 16000 || (long) width * height > 48_000_000L)
                    throw invalid();
                int sampling = Math.max(1, Math.max(width, height) / target);
                var params = reader.getDefaultReadParam();
                params.setSourceSubsampling(sampling, sampling, 0, 0);
                BufferedImage source = reader.read(0, params);
                if (source == null) throw invalid();
                if (!readPngProfile) return source;
                var metadata = (IIOMetadataNode) reader.getImageMetadata(0).getAsTree("javax_imageio_png_1.0");
                return normalizePngColor(source, metadata);
            } finally { reader.dispose(); }
        }
    }

    private static BufferedImage normalizePngColor(BufferedImage source, IIOMetadataNode metadata) {
        var profiles = metadata.getElementsByTagName("iCCP");
        if (profiles.getLength() == 0 || !(source.getColorModel() instanceof ComponentColorModel model))
            return source;
        var profile = (IIOMetadataNode) profiles.item(0);
        if (!(profile.getUserObject() instanceof byte[] compressed)) return source;
        // The PNG reader exposes the profile but returns the unconverted component values.
        int maxProfileBytes = 4 * 1024 * 1024;
        try (var data = new InflaterInputStream(new ByteArrayInputStream(compressed))) {
            byte[] bytes = data.readNBytes(maxProfileBytes + 1);
            if (bytes.length > maxProfileBytes) return source;
            var space = new ICC_ColorSpace(ICC_Profile.getInstance(bytes));
            if (space.getNumComponents() != model.getNumColorComponents()) return source;
            var taggedModel = new ComponentColorModel(space, model.hasAlpha(), model.isAlphaPremultiplied(),
                model.getTransparency(), model.getTransferType());
            var tagged = new BufferedImage(taggedModel, source.getRaster(), model.isAlphaPremultiplied(), null);
            var rgb = new BufferedImage(source.getWidth(), source.getHeight(),
                model.hasAlpha() ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB);
            new ColorConvertOp(null).filter(tagged, rgb);
            source.flush();
            return rgb;
        } catch (IOException | IllegalArgumentException | CMMException | ProfileDataException e) {
            return source;
        }
    }

    private static Dimensions fit(BufferedImage source, int max) {
        double scale = Math.min(1, (double) max / Math.max(source.getWidth(), source.getHeight()));
        return new Dimensions(Math.max(1, (int) Math.round(source.getWidth() * scale)),
            Math.max(1, (int) Math.round(source.getHeight() * scale)));
    }

    private byte[] jpeg(BufferedImage source, Dimensions dimensions, double quality) throws IOException {
        int width = dimensions.width(), height = dimensions.height();
        var resized = Thumbnails.of(source).forceSize(width,height).asBufferedImage();
        var rgb = new BufferedImage(width,height,BufferedImage.TYPE_INT_RGB);
        var graphics = rgb.createGraphics();
        try {
            graphics.setColor(Color.WHITE);
            graphics.fillRect(0,0,width,height);
            graphics.drawImage(resized,0,0,null);
        } finally { graphics.dispose(); }
        try (var out = new ByteArrayOutputStream()) {
            Thumbnails.of(rgb).scale(1).outputFormat("jpg").outputQuality(quality).toOutputStream(out);
            return out.toByteArray();
        } finally {
            if (resized != source) resized.flush();
            rgb.flush();
        }
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "无法读取这张图片，请选择 50 MB 以内的 JPEG、PNG、WebP 或 GIF");
    }
}
