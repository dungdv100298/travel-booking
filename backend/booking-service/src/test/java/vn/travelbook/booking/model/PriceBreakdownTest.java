package vn.travelbook.booking.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import vn.travelbook.booking.model.PriceBreakdown.NightlyPrice;

class PriceBreakdownTest {

    @ParameterizedTest
    @CsvSource({
        "999999, 50000",
        "1000000, 50000",
        "2550000, 127500",
        "5000000, 250000",
        "5000001, 150000",
        "16666666, 500000",
        "20000000, 500000",
    })
    void serviceFeeFollowsTiers(long subtotal, long fee) {
        assertThat(PriceBreakdown.serviceFee(subtotal)).isEqualTo(fee);
    }

    @Test
    void addsVatAndFeeOnRoomPrice() {
        PriceBreakdown price = PriceBreakdown.of(nights(850_000, 850_000, 850_000), 1);

        assertThat(price.subtotal()).isEqualTo(2_550_000);
        assertThat(price.taxAmount()).isEqualTo(255_000);
        assertThat(price.serviceFee()).isEqualTo(127_500);
        assertThat(price.totalAmount()).isEqualTo(2_932_500);
    }

    @Test
    void multipliesByRoomsAndRoundsToDong() {
        PriceBreakdown price = PriceBreakdown.of(nights(850_001, 1_020_004), 2);

        assertThat(price.averageNightlyPrice()).isEqualTo(935_003);
        assertThat(price.subtotal()).isEqualTo(3_740_010);
        assertThat(price.taxAmount()).isEqualTo(374_001);
        assertThat(price.serviceFee()).isEqualTo(187_001);
        assertThat(price.totalAmount()).isEqualTo(3_740_010 + 374_001 + 187_001);
    }

    private static List<NightlyPrice> nights(long... prices) {
        LocalDate first = LocalDate.of(2027, 1, 20);
        return java.util.stream.IntStream.range(0, prices.length)
                .mapToObj(i -> new NightlyPrice(first.plusDays(i), prices[i]))
                .toList();
    }
}
