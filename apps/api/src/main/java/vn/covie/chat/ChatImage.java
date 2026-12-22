package vn.covie.chat;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import javax.imageio.ImageIO;
import org.springframework.http.HttpStatus;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

final class ChatImage {
    private ChatImage() {}

    // Decode only bounded JPEGs and remove client metadata before storing a private copy.
    static byte[] clean(String encoded) {
        if (encoded == null || encoded.length() > 1_400_000) throw invalid();
        try {
            byte[] bytes = Base64.getDecoder().decode(encoded);
            if (bytes.length > 1_048_576) throw invalid();
            var reader = ImageIO.getImageReadersByFormatName("JPEG").next();
            try (var input = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
                reader.setInput(input, true, true);
                if (reader.getWidth(0) > 1800 || reader.getHeight(0) > 1800) throw invalid();
                var output = new ByteArrayOutputStream();
                if (!ImageIO.write(reader.read(0), "jpeg", output) || output.size() > 1_048_576) throw invalid();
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
