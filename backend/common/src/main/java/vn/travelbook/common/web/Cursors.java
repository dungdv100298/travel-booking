package vn.travelbook.common.web;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

/** Con trỏ phân trang keyset theo ID. */
public final class Cursors {

    private Cursors() {}

    public static String encode(long id) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(Long.toString(id).getBytes(StandardCharsets.US_ASCII));
    }

    public static Long decode(String cursor) {
        if (cursor == null || cursor.isBlank()) {
            return null;
        }
        try {
            return Long.valueOf(new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.US_ASCII));
        } catch (IllegalArgumentException e) {
            throw ApiException.invalid("cursor", "Giá trị không hợp lệ");
        }
    }
}
