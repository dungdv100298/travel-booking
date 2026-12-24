package vn.travelbook.booking;

import java.time.LocalDate;

/** Tính cả hai đầu from và to. */
record InventoryChanged(Long roomTypeId, Long propertyId, LocalDate from, LocalDate to) {}
