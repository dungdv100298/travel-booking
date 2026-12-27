package vn.travelbook.booking.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record CreateBookingRequest(
        @NotNull Long roomTypeId,
        @NotNull LocalDate checkIn,
        @NotNull LocalDate checkOut,
        @NotNull @Min(1) @Max(10) Integer rooms,
        @NotNull @Min(1) @Max(100) Integer adults,
        @NotNull @Min(0) @Max(100) Integer children,
        @NotNull @Valid Guest guest,
        @Size(max = 500) String specialRequests,
        Long expectedTotalAmount) {

    public record Guest(
            @NotBlank @Size(max = 200) String fullName,
            @NotBlank @Size(max = 254) @Email(regexp = ".+@.+\\..+") String email,
            @NotNull @Pattern(regexp = "0\\d{9}|\\+[1-9]\\d{7,14}", message = "Số điện thoại không hợp lệ") String phone) {

        public Guest {
            fullName = fullName == null ? null : fullName.strip();
            email = email == null ? null : email.strip();
            phone = phone == null ? null : phone.replace(" ", "");
        }
    }

    public CreateBookingRequest {
        specialRequests = specialRequests == null || specialRequests.isBlank() ? null : specialRequests.strip();
    }
}
