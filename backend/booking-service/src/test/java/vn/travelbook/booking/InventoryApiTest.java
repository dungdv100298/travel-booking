package vn.travelbook.booking;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class InventoryApiTest extends IntegrationTest {

    @Test
    void opensNightsWithRoomTypeDefaultsThenOverridesOnlySentFields() {
        long room = roomType(8);
        LocalDate end = DAY.plusDays(6);

        Response opened = updateInventory(supplier, room, "{\"from\": \"%s\", \"to\": \"%s\", \"blocked\": false}".formatted(DAY, end));
        assertThat(opened.<List<Integer>>json("$.days[*].price")).hasSize(7).containsOnly(850_000);
        assertThat(opened.<List<Integer>>json("$.days[*].total")).containsOnly(8);

        updateInventory(supplier, room, "{\"from\": \"%s\", \"to\": \"%s\", \"totalRooms\": 5}".formatted(DAY, end));
        Response weekend = updateInventory(supplier, room,
                "{\"from\": \"%s\", \"to\": \"%s\", \"daysOfWeek\": [\"SATURDAY\"], \"price\": 1200000}".formatted(DAY, end));

        LocalDate saturday = DAY.with(java.time.temporal.TemporalAdjusters.nextOrSame(DayOfWeek.SATURDAY));
        for (int i = 0; i < 7; i++) {
            assertThat(weekend.<Integer>json("$.days[%d].price".formatted(i)))
                    .isEqualTo(DAY.plusDays(i).equals(saturday) ? 1_200_000 : 850_000);
            assertThat(weekend.<Integer>json("$.days[%d].total".formatted(i))).isEqualTo(5);
        }
    }

    @Test
    void blockedNightKeepsItsReasonUntilUnblocked() {
        long room = openRoomType(2);

        Response blocked = updateInventory(supplier, room,
                "{\"from\": \"%s\", \"to\": \"%s\", \"blocked\": true, \"blockReason\": \"Sơn lại phòng\"}".formatted(DAY, DAY));
        Response repriced = updateInventory(supplier, room, "{\"from\": \"%s\", \"to\": \"%s\", \"price\": 900000}".formatted(DAY, DAY));
        Response unblocked = updateInventory(supplier, room, "{\"from\": \"%s\", \"to\": \"%s\", \"blocked\": false}".formatted(DAY, DAY));

        assertThat(blocked.<Integer>json("$.days[0].available")).isZero();
        assertThat(repriced.<String>json("$.days[0].blockReason")).isEqualTo("Sơn lại phòng");
        assertThat(unblocked.<Object>json("$.days[0].blockReason")).isNull();
        assertThat(unblocked.<Integer>json("$.days[0].available")).isEqualTo(2);
    }

    @Test
    void cannotGoBelowHeldRoomsAndChangesNothing() {
        long room = openRoomType(3);
        book(client, room, DAY.plusDays(2), DAY.plusDays(3));

        Response response = updateInventory(supplier, room,
                "{\"from\": \"%s\", \"to\": \"%s\", \"totalRooms\": 0, \"price\": 5000}".formatted(DAY, DAY.plusDays(4)));

        assertThat(response.status()).isEqualTo(409);
        assertThat(response.code()).isEqualTo("INVENTORY_BELOW_BOOKED");
        assertThat(jdbc.sql("SELECT count(*) FROM room_inventory WHERE room_type_id = ? AND total = 3 AND price = 850000")
                .param(room).query(Long.class).single()).isEqualTo(20);
    }

    @Test
    void rejectsInvalidChanges() {
        long room = openRoomType(3);

        assertThat(updateInventory(supplier, room, "{\"from\": \"%s\", \"to\": \"%s\", \"totalRooms\": 4}".formatted(DAY, DAY)).code())
                .isEqualTo("TOTAL_EXCEEDS_ROOMS");
        assertThat(updateInventory(supplier, room, "{\"from\": \"%s\", \"to\": \"%s\"}".formatted(DAY, DAY)).status()).isEqualTo(400);
        assertThat(updateInventory(supplier, room, "{\"from\": \"%s\", \"to\": \"%s\", \"price\": 5000}".formatted(DAY, DAY.minusDays(1)))
                .<String>json("$.errors[0].field")).isEqualTo("to");
        assertThat(updateInventory(supplier, room, "{\"from\": \"2020-01-01\", \"to\": \"2020-01-02\", \"price\": 5000}")
                .<String>json("$.errors[0].field")).isEqualTo("from");
        assertThat(updateInventory(supplier, room, "{\"from\": \"%s\", \"to\": \"%s\", \"price\": -1}".formatted(DAY, DAY)).status())
                .isEqualTo(400);
    }

    @Test
    void otherSupplierCannotReadOrChange() {
        long room = openRoomType(3);
        UUID stranger = UUID.randomUUID();
        String range = "?from=%s&to=%s".formatted(DAY, DAY);

        assertThat(updateInventory(stranger, room, "{\"from\": \"%s\", \"to\": \"%s\", \"price\": 5000}".formatted(DAY, DAY)).status())
                .isEqualTo(404);
        assertThat(send(get("/api/v1/supplier/room-types/" + room + "/inventory" + range).with(asSupplier(stranger)), null).status())
                .isEqualTo(404);
        assertThat(send(get("/api/v1/supplier/room-types/" + room + "/inventory" + range).with(asClient(client)), null).status())
                .isEqualTo(403);
        assertThat(jdbc.sql("SELECT price FROM room_inventory WHERE room_type_id = ? AND stay_date = ?")
                .params(room, DAY).query(Long.class).single()).isEqualTo(850_000);
    }

    @Test
    void publicCalendarShowsEveryDayWithStatus() {
        long room = openRoomType(1);
        book(client, room, DAY.plusDays(1), DAY.plusDays(2));
        updateInventory(supplier, room, "{\"from\": \"%1$s\", \"to\": \"%1$s\", \"blocked\": true}".formatted(DAY.plusDays(2)));

        Response calendar = send(get("/api/v1/room-types/%d/calendar?from=%s&to=%s".formatted(room, DAY.minusDays(1), DAY.plusDays(2))), null);

        assertThat(calendar.<List<String>>json("$.days[*].status")).containsExactly("NOT_OPEN", "AVAILABLE", "SOLD_OUT", "BLOCKED");
        assertThat(calendar.body()).doesNotContain("blockReason");
    }

    @Test
    void availabilityExplainsWhyRoomIsNotBookable() {
        long room = openRoomType(2);
        long property = jdbc.sql("SELECT property_id FROM room_type_ref WHERE room_type_id = ?").param(room).query(Long.class).single();
        book(client, room, DAY, DAY.plusDays(1));
        String url = "/api/v1/availability?propertyIds=%d,999999&checkIn=%s&checkOut=%s".formatted(property, DAY, DAY.plusDays(2));

        Response one = send(get(url + "&adults=2"), null);
        assertThat(one.<List<?>>json("$")).hasSize(1);
        assertThat(one.<Integer>json("$[0].roomTypes[0].availableRooms")).isEqualTo(1);
        assertThat(one.<Boolean>json("$[0].roomTypes[0].bookable")).isTrue();
        assertThat(send(get(url + "&rooms=2&adults=2"), null).<String>json("$[0].roomTypes[0].reason")).isEqualTo("NOT_ENOUGH_ROOMS");
        assertThat(send(get(url + "&adults=3"), null).<String>json("$[0].roomTypes[0].reason")).isEqualTo("CAPACITY_EXCEEDED");
        assertThat(send(get(url.replace(DAY.plusDays(2).toString(), "sai")), null).<String>json("$.errors[0].field")).isEqualTo("checkOut");
    }
}
