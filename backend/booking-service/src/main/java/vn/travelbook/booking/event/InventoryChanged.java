package vn.travelbook.booking.event;

import java.time.LocalDate;

/** Tính cả hai đầu from và to. */
public record InventoryChanged(Long roomTypeId, Long propertyId, LocalDate from, LocalDate to) {}
