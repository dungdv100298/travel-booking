package vn.travelbook.booking.service;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.travelbook.booking.event.InventoryChanged;
import vn.travelbook.booking.model.StayPeriod;
import vn.travelbook.booking.repository.CatalogRefs;
import vn.travelbook.booking.repository.CatalogRefs.RoomTypeRef;
import vn.travelbook.booking.repository.InventoryRepository;
import vn.travelbook.booking.repository.InventoryRepository.Night;
import vn.travelbook.common.messaging.Outbox;
import vn.travelbook.common.messaging.Topics;
import vn.travelbook.common.web.ApiException;

/** Lịch tồn phòng và giá của supplier. */
@Service
@PreAuthorize("hasAuthority('inventory:write')")
public class InventoryService {

    static final int MAX_CALENDAR_DAYS = 100;
    private static final int MAX_UPDATE_DAYS = 366;

    @JsonInclude(JsonInclude.Include.ALWAYS)
    record InventoryDay(
            LocalDate date,
            boolean open,
            boolean blocked,
            String blockReason,
            Long price,
            int total,
            int held,
            int booked,
            int available) {

        static InventoryDay of(LocalDate date, Night n) {
            return n == null
                    ? new InventoryDay(date, false, false, null, null, 0, 0, 0, 0)
                    : new InventoryDay(
                            date, true, n.blocked(), n.blockReason(), n.price(), n.total(), n.held(), n.booked(), n.available());
        }
    }

    public record SupplierInventory(
            Long roomTypeId, Long propertyId, String roomTypeName, long basePrice, int totalRooms, List<InventoryDay> days) {}

    public record UpdateInventoryRequest(
            @NotNull LocalDate from,
            @NotNull LocalDate to,
            Set<@NotNull DayOfWeek> daysOfWeek,
            @Min(1_000) @Max(1_000_000_000) Long price,
            @Min(0) Integer totalRooms,
            Boolean blocked,
            @Size(max = 200) String blockReason) {

        Set<DayOfWeek> days() {
            return daysOfWeek == null || daysOfWeek.isEmpty() ? EnumSet.allOf(DayOfWeek.class) : daysOfWeek;
        }
    }

    private final CatalogRefs refs;
    private final InventoryRepository inventory;
    private final Outbox outbox;
    private final Clock clock;

    InventoryService(CatalogRefs refs, InventoryRepository inventory, Outbox outbox, Clock clock) {
        this.refs = refs;
        this.inventory = inventory;
        this.outbox = outbox;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public SupplierInventory get(UUID supplierId, Long roomTypeId, LocalDate from, LocalDate to) {
        requireRange(from, to, MAX_CALENDAR_DAYS);
        return view(owned(supplierId, roomTypeId), from, to);
    }

    @Transactional
    public SupplierInventory update(UUID supplierId, Long roomTypeId, UpdateInventoryRequest request) {
        requireRange(request.from(), request.to(), MAX_UPDATE_DAYS);
        if (request.from().isBefore(StayPeriod.today(clock))) {
            throw ApiException.invalid("from", "Không được ở quá khứ");
        }
        if (request.price() == null && request.totalRooms() == null && request.blocked() == null) {
            throw ApiException.invalid("price", "Cần ít nhất một thay đổi: giá, số phòng hoặc trạng thái chặn");
        }
        RoomTypeRef roomType = owned(supplierId, roomTypeId);
        if (request.totalRooms() != null && request.totalRooms() > roomType.totalRooms()) {
            throw ApiException.unprocessable(
                    "TOTAL_EXCEEDS_ROOMS", "Loại phòng này chỉ có " + roomType.totalRooms() + " phòng");
        }
        Set<DayOfWeek> days = request.days();
        List<Night> locked = inventory.lock(roomTypeId, request.from(), request.to().plusDays(1));
        if (request.totalRooms() != null) {
            locked.stream()
                    .filter(n -> days.contains(n.stayDate().getDayOfWeek()))
                    .filter(n -> request.totalRooms() < n.held() + n.booked())
                    .findFirst()
                    .ifPresent(n -> {
                        throw belowBooked("Ngày " + n.stayDate() + " đã có " + (n.held() + n.booked()) + " phòng được đặt");
                    });
        }
        try {
            inventory.upsert(
                    roomTypeId,
                    request.from(),
                    request.to(),
                    days,
                    request.totalRooms(),
                    roomType.totalRooms(),
                    request.price(),
                    roomType.basePrice(),
                    request.blocked(),
                    Boolean.TRUE.equals(request.blocked()) ? request.blockReason() : null);
        } catch (DataIntegrityViolationException e) {
            // Đêm vừa được request khác mở bán sau bước khóa; ràng buộc CHECK là lớp bảo vệ cuối.
            throw belowBooked("Số phòng nhỏ hơn số đã được đặt");
        }
        outbox.append(Topics.INVENTORY, roomTypeId, "InventoryChanged", new InventoryChanged(
                roomTypeId, roomType.propertyId(), request.from(), request.to()));
        return view(roomType, request.from(), request.to());
    }

    private static ApiException belowBooked(String detail) {
        return ApiException.conflict("INVENTORY_BELOW_BOOKED", detail);
    }

    private RoomTypeRef owned(UUID supplierId, Long roomTypeId) {
        return refs.ownedRoomType(roomTypeId, supplierId)
                .orElseThrow(() -> ApiException.notFound("Không tìm thấy loại phòng"));
    }

    private SupplierInventory view(RoomTypeRef roomType, LocalDate from, LocalDate to) {
        Map<LocalDate, Night> nights = inventory.find(List.of(roomType.roomTypeId()), from, to.plusDays(1)).stream()
                .collect(Collectors.toMap(Night::stayDate, Function.identity()));
        return new SupplierInventory(
                roomType.roomTypeId(),
                roomType.propertyId(),
                roomType.name(),
                roomType.basePrice(),
                roomType.totalRooms(),
                from.datesUntil(to.plusDays(1)).map(d -> InventoryDay.of(d, nights.get(d))).toList());
    }

    static void requireRange(LocalDate from, LocalDate to, int maxDays) {
        if (to.isBefore(from)) {
            throw ApiException.invalid("to", "Phải từ ngày bắt đầu trở đi");
        }
        if (ChronoUnit.DAYS.between(from, to) >= maxDays) {
            throw ApiException.invalid("to", "Tối đa " + maxDays + " ngày");
        }
    }
}
