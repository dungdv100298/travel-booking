package vn.travelbook.catalog.util;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class SlugsTest {

    @ParameterizedTest
    @CsvSource({
        "Đà Nẵng, da-nang",
        "'  Thừa Thiên - Huế ', thua-thien-hue",
        "ĐỒNG THÁP, dong-thap",
        "ha noi, ha-noi",
        "'100% _nghỉ_', 100-nghi",
        "'!!!', ''",
    })
    void removesVietnameseMarks(String text, String slug) {
        assertThat(Slugs.slugify(text)).isEqualTo(slug);
    }
}
