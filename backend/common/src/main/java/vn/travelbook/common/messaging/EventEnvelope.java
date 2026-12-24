package vn.travelbook.common.messaging;

import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/** Chỉ thêm field tùy chọn; thay đổi không tương thích thì tăng eventVersion. */
public record EventEnvelope(UUID eventId, String eventType, int eventVersion, Instant occurredAt, JsonNode payload) {}
