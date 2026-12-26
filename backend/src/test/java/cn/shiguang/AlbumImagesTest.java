package cn.shiguang;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import javax.imageio.ImageIO;
import java.io.ByteArrayInputStream;

import static org.junit.jupiter.api.Assertions.assertEquals;

class AlbumImagesTest {
    @ParameterizedTest
    @EnumSource(AlbumImages.AlbumPreview.class)
    void lossyWebpPreviewsPreserveGradientColors(AlbumImages.AlbumPreview variant) throws Exception {
        // Synthetic 1536 x 768 gradient encoded with cwebp -q 75. Compare with the
        // input colors, not another decode with the same ImageIO provider.
        byte[] original;
        try (var input = getClass().getResourceAsStream("/gradient.webp")) {
            original = input.readAllBytes();
        }
        var thumbnail = new AlbumImages().albumThumbnail(original, variant);
        var preview = ImageIO.read(new ByteArrayInputStream(thumbnail.content()));
        int width = preview.getWidth(), height = preview.getHeight();
        assertEquals(variant.maxSide, width);
        assertEquals(width / 2, height);

        double red = 0, green = 0, blue = 0;
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                int rgb = preview.getRGB(x, y);
                red += Math.abs(((rgb >> 16) & 255) - (64 + x * 176 / width));
                green += Math.abs(((rgb >> 8) & 255) - (64 + y * 155 / height));
                blue += Math.abs((rgb & 255) - (25 + (x + y) * 106 / width));
            }
        }
        int pixels = width * height;
        assertEquals(0, red / pixels, 3, "mean absolute red error");
        assertEquals(0, green / pixels, 3, "mean absolute green error");
        assertEquals(0, blue / pixels, 3, "mean absolute blue error");
    }
}
