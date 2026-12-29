package vn.covie.needs.application;

import static org.assertj.core.api.Assertions.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Base64;
import java.util.List;
import org.junit.jupiter.api.Test;
import vn.covie.catalog.model.ListingKind;
import vn.covie.needs.api.dto.CreateNeedRequest;
import vn.covie.needs.model.NeedType;
import vn.covie.media.application.BoundedPrivateJpeg;
import vn.covie.shared.web.ApiException;

class NeedComposerValidationTest {
    static final Instant NOW=Instant.parse("2026-12-29T17:01:00Z"); // Dec 30 in Vietnam
    private CreateNeedRequest request(NeedType type, ListingKind kind, Long min, Long max, String date, List<String> images) {
        return new CreateNeedRequest(type,java.util.UUID.randomUUID(),"Test","Test",null,null,null,10.7,106.8,1000,NOW.plusSeconds(3600),
                kind,min,max,date==null?null:LocalDate.parse(date),images);
    }

    @Test void acceptsUnspecifiedQuantitiesBudgetsAndWishesBeyondQuoteExpiry() {
        for (var request : List.of(request(NeedType.PRODUCT,null,null,null,null,null),
                request(NeedType.PRODUCT,ListingKind.RESALE,null,150000L,"2026-12-30",List.of()),
                request(NeedType.SERVICE,null,120000L,null,"2027-01-30",null))) {
            assertThatCode(()->NeedCommandService.validatePost(request,NOW)).doesNotThrowAnyException();
        }
    }
    @Test void rejectsInvalidDatesAmountsKindsAndAttachmentCounts() {
        for (var request : List.of(request(NeedType.PRODUCT,null,180000L,150000L,null,null),
                request(NeedType.PRODUCT,null,null,-10L,null,null),request(NeedType.PRODUCT,null,-1L,null,null,null),
                request(NeedType.PRODUCT,null,null,Long.MAX_VALUE,null,null),request(NeedType.SERVICE,ListingKind.RESALE,null,null,null,null),
                request(NeedType.PRODUCT,null,null,null,"2026-12-29",null),
                request(NeedType.PRODUCT,null,null,null,null,List.of("a","b","c","d")))) {
            assertThatThrownBy(()->NeedCommandService.validatePost(request,NOW)).isInstanceOf(ApiException.class);
        }
    }
    @Test void stripsPrivateExifApp1MaintainsDimensionsAndRejectsOtherFormatsOrLimits() throws Exception {
        byte[] jpeg=jpeg(6,8);
        var output=new ByteArrayOutputStream();
        output.write(jpeg,0,2);
        byte[] metadata="Exif\0\0GPS_PRIVATE_LOCATION".getBytes(StandardCharsets.ISO_8859_1);
        output.write(0xff); output.write(0xe1);output.write(0);output.write(metadata.length+2);
        output.write(metadata);output.write(jpeg,2,jpeg.length-2);
        byte[] clean=BoundedPrivateJpeg.clean(Base64.getEncoder().encodeToString(output.toByteArray()),262144);
        assertThat(new String(clean,StandardCharsets.ISO_8859_1)).doesNotContain("GPS_PRIVATE_LOCATION","Exif");
        var result=javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(clean));
        assertThat(result.getWidth()).isEqualTo(6); assertThat(result.getHeight()).isEqualTo(8);
        for (String raw : List.of("", "%%", Base64.getEncoder().encodeToString(new byte[]{(byte)0x89,0x50,0x4e,0x47}),
                Base64.getEncoder().encodeToString(jpeg(1801,4)), Base64.getEncoder().encodeToString(new byte[262145]))) {
            assertThatThrownBy(()->BoundedPrivateJpeg.clean(raw,262144)).isInstanceOf(ApiException.class);
        }
    }
    private byte[] jpeg(int width,int height) throws Exception {
        var out=new ByteArrayOutputStream();
        javax.imageio.ImageIO.write(new BufferedImage(width,height,BufferedImage.TYPE_INT_RGB),"jpeg",out);
        return out.toByteArray();
    }
}
