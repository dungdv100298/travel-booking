package vn.travelbook.common.messaging;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.kafka.config.TopicBuilder;

/** Mỗi topic có một key cố định để giữ thứ tự, xem docs/contracts/events.yaml. */
public final class Topics {

    /** Key: propertyId. */
    public static final String CATALOG = "catalog.events";

    /** Key: bookingId. */
    public static final String BOOKING = "booking.events";

    /** Key: roomTypeId. */
    public static final String INVENTORY = "booking.inventory-events";

    /** Key: bookingId. */
    public static final String PAYMENT = "payment.events";

    /** Key: bookingId. Lệnh của saga đặt phòng gửi cho payment-service. */
    public static final String PAYMENT_COMMANDS = "payment.commands";

    public static final String DLT_SUFFIX = ".DLT";

    private Topics() {}

    public static NewTopic topic(String name) {
        return TopicBuilder.name(name).partitions(12).build();
    }

    public static NewTopic deadLetter(String name) {
        return TopicBuilder.name(name + DLT_SUFFIX).partitions(1).build();
    }
}
