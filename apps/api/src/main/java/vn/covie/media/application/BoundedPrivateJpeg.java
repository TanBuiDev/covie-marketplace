package vn.covie.media.application;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import javax.imageio.ImageIO;
import org.springframework.http.HttpStatus;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

public final class BoundedPrivateJpeg {
    private BoundedPrivateJpeg() {}

    // Decode only bounded JPEGs and remove client metadata before storing a private copy.
    public static byte[] clean(String encoded, int byteLimit) {
        if (encoded == null || encoded.length() > ((byteLimit + 2) / 3) * 4) throw invalid();
        try {
            byte[] bytes = Base64.getDecoder().decode(encoded);
            if (bytes.length > byteLimit) throw invalid();
            var reader = ImageIO.getImageReadersByFormatName("JPEG").next();
            try (var input = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
                reader.setInput(input, true, true);
                if (reader.getWidth(0) > 1800 || reader.getHeight(0) > 1800) throw invalid();
                var output = new ByteArrayOutputStream();
                if (!ImageIO.write(reader.read(0), "jpeg", output) || output.size() > byteLimit) throw invalid();
                return output.toByteArray();
            } finally {
                reader.dispose();
            }
        } catch (IOException | IllegalArgumentException ex) {
            throw invalid();
        }
    }

    private static ApiException invalid() {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, "Ảnh không hợp lệ hoặc quá lớn.");
    }
}
