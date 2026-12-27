package vn.travelbook.booking.model;

import java.time.LocalDate;
import java.util.List;

/** Mục 8 của business rules. Mọi số tiền là số nguyên đồng. */
public record PriceBreakdown(
        List<NightlyPrice> nightlyPrices,
        long averageNightlyPrice,
        long subtotal,
        long taxAmount,
        long serviceFee,
        long discountAmount,
        long totalAmount) {

    public record NightlyPrice(LocalDate date, long price) {}

    public static PriceBreakdown of(List<NightlyPrice> nights, int rooms) {
        long oneRoom = nights.stream().mapToLong(NightlyPrice::price).sum();
        long subtotal = Math.multiplyExact(oneRoom, rooms);
        long tax = percent(subtotal, 10);
        long fee = serviceFee(subtotal);
        long average = (oneRoom + nights.size() / 2) / nights.size();
        return new PriceBreakdown(nights, average, subtotal, tax, fee, 0, subtotal + tax + fee);
    }

    static long serviceFee(long subtotal) {
        if (subtotal < 1_000_000) {
            return 50_000;
        }
        if (subtotal <= 5_000_000) {
            return percent(subtotal, 5);
        }
        return Math.min(percent(subtotal, 3), 500_000);
    }

    /** Làm tròn nửa lên đến đồng. */
    private static long percent(long amount, int percent) {
        return (amount * percent + 50) / 100;
    }
}
