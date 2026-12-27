package vn.travelbook.booking.service;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.travelbook.booking.model.PriceBreakdown;
import vn.travelbook.booking.model.PriceBreakdown.NightlyPrice;
import vn.travelbook.booking.model.StayPeriod;
import vn.travelbook.booking.repository.CatalogRefs;
import vn.travelbook.booking.repository.CatalogRefs.RoomTypeRef;
import vn.travelbook.booking.repository.InventoryRepository;
import vn.travelbook.booking.repository.InventoryRepository.Night;
import vn.travelbook.common.web.ApiException;

/** Phòng còn và giá cho khách xem, luôn đọc database. */
@Service
@Transactional(readOnly = true)
public class AvailabilityService {

    enum Reason {
        NOT_ENOUGH_ROOMS,
        CAPACITY_EXCEEDED
    }

    record RoomTypeAvailability(
            Long roomTypeId, int availableRooms, boolean bookable, Reason reason, PriceBreakdown price) {}

    public record PropertyAvailability(Long propertyId, List<RoomTypeAvailability> roomTypes) {}

    enum DayStatus {
        AVAILABLE,
        SOLD_OUT,
        BLOCKED,
        NOT_OPEN
    }

    record CalendarDay(LocalDate date, DayStatus status, Long price, int availableRooms) {}

    public record PublicCalendar(Long roomTypeId, List<CalendarDay> days) {}

    private final CatalogRefs refs;
    private final InventoryRepository inventory;

    AvailabilityService(CatalogRefs refs, InventoryRepository inventory) {
        this.refs = refs;
        this.inventory = inventory;
    }

    public List<PropertyAvailability> availability(
            List<Long> propertyIds, StayPeriod stay, int rooms, int adults, int children) {
        List<RoomTypeRef> roomTypes = refs.openRoomTypes(propertyIds);
        if (roomTypes.isEmpty()) {
            return List.of();
        }
        Map<Long, List<Night>> nights = inventory
                .find(roomTypes.stream().map(RoomTypeRef::roomTypeId).toList(), stay.checkIn(), stay.checkOut())
                .stream()
                .collect(Collectors.groupingBy(Night::roomTypeId));
        Map<Long, List<RoomTypeAvailability>> byProperty = roomTypes.stream()
                .collect(Collectors.groupingBy(
                        RoomTypeRef::propertyId,
                        Collectors.mapping(
                                r -> evaluate(r, nights.getOrDefault(r.roomTypeId(), List.of()), stay, rooms, adults, children),
                                Collectors.toList())));
        return propertyIds.stream()
                .distinct()
                .filter(byProperty::containsKey)
                .map(id -> new PropertyAvailability(id, byProperty.get(id)))
                .toList();
    }

    private static RoomTypeAvailability evaluate(
            RoomTypeRef roomType, List<Night> nights, StayPeriod stay, int rooms, int adults, int children) {
        boolean allOpen = nights.size() == stay.nights();
        int available = allOpen ? nights.stream().mapToInt(Night::available).min().orElse(0) : 0;
        Reason reason = !roomType.fits(rooms, adults, children)
                ? Reason.CAPACITY_EXCEEDED
                : available < rooms ? Reason.NOT_ENOUGH_ROOMS : null;
        PriceBreakdown price = allOpen
                ? PriceBreakdown.of(
                        nights.stream().map(n -> new NightlyPrice(n.stayDate(), n.price())).toList(), rooms)
                : null;
        return new RoomTypeAvailability(roomType.roomTypeId(), available, reason == null, reason, price);
    }

    public PublicCalendar calendar(Long roomTypeId, LocalDate from, LocalDate to) {
        InventoryService.requireRange(from, to, InventoryService.MAX_CALENDAR_DAYS);
        refs.openRoomType(roomTypeId).orElseThrow(() -> ApiException.notFound("Không tìm thấy loại phòng"));
        Map<LocalDate, Night> nights = inventory.find(List.of(roomTypeId), from, to.plusDays(1)).stream()
                .collect(Collectors.toMap(Night::stayDate, Function.identity()));
        return new PublicCalendar(
                roomTypeId,
                from.datesUntil(to.plusDays(1)).map(date -> day(date, nights.get(date))).toList());
    }

    private static CalendarDay day(LocalDate date, Night night) {
        if (night == null) {
            return new CalendarDay(date, DayStatus.NOT_OPEN, null, 0);
        }
        DayStatus status = night.blocked()
                ? DayStatus.BLOCKED
                : night.available() > 0 ? DayStatus.AVAILABLE : DayStatus.SOLD_OUT;
        return new CalendarDay(date, status, night.price(), night.available());
    }
}
