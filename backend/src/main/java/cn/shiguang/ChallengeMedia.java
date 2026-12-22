package cn.shiguang;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import javax.imageio.ImageIO;
import java.io.*;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Base64;

final class ChallengeMedia {
    private static final int MAX_BYTES = 512 * 1024;

    static byte[] decode(String game, String media) {
        try {
            byte[] bytes = Base64.getDecoder().decode(media);
            if (bytes.length > MAX_BYTES || bytes.length < 44) throw invalid();
            if (game.equals("draw")) return drawing(bytes);
            validateRecording(bytes);
            return bytes;
        } catch (IOException | IllegalArgumentException e) {
            throw invalid();
        }
    }

    private static byte[] drawing(byte[] bytes) throws IOException {
        ByteBuffer png = ByteBuffer.wrap(bytes);
        if (png.getLong() != 0x89504e470d0a1a0aL || png.getInt() != 13 || png.getInt() != 0x49484452
                || png.getInt() != 720 || png.getInt() != 480) throw invalid();
        var image = ImageIO.read(new ByteArrayInputStream(bytes));
        if (image == null || image.getWidth() != 720 || image.getHeight() != 480) throw invalid();
        boolean ink = false;
        for (int y = 0; y < 480 && !ink; y++)
            for (int x = 0; x < 720; x++) {
                int pixel = image.getRGB(x,y);
                if ((pixel >>> 24) != 0 && (pixel & 0xffffff) != 0xffffff) {
                    ink = true;
                    break;
                }
            }
        if (!ink) throw invalid();
        var result = new ByteArrayOutputStream();
        ImageIO.write(image, "png", result);
        if (result.size() > MAX_BYTES) throw invalid();
        return result.toByteArray();
    }

    // The browser converts its native recording to one canonical PCM WAV, mono at 16 kHz.
    private static void validateRecording(byte[] bytes) {
        ByteBuffer b = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
        int n = bytes.length - 44;
        if (n < 16000 || n > 320000 || n % 2 != 0
                || b.getInt() != 0x46464952 || b.getInt() != n + 36 || b.getInt() != 0x45564157
                || b.getInt() != 0x20746d66 || b.getInt() != 16 || b.getShort() != 1 || b.getShort() != 1
                || b.getInt() != 16000 || b.getInt() != 32000 || b.getShort() != 2 || b.getShort() != 16
                || b.getInt() != 0x61746164 || b.getInt() != n) throw invalid();
        while (b.hasRemaining()) if (Math.abs(b.getShort()) >= 16) return;
        throw invalid();
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "请提交有效的画稿或半秒到十秒的非静音录音");
    }
}
