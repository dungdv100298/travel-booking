package vn.travelbook.catalog.util;

import java.text.Normalizer;
import java.util.Locale;

/** Bỏ dấu tiếng Việt: "Đà Nẵng" thành "da-nang". Dùng cho cả URL và tìm kiếm không dấu. */
public final class Slugs {

    private Slugs() {}

    public static String slugify(String text) {
        if (text == null) {
            return "";
        }
        String ascii = Normalizer.normalize(text, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'D');
        return ascii.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
    }
}
