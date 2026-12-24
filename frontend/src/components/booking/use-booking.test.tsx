import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Booking } from "@/lib/api/types";
import { addDays, todayInVietnam } from "@/lib/dates";
import { client, mockApi, renderApp } from "@/test/render";
import { CancelBookingDialog } from "./cancel-booking-dialog";
import { holdStateOf, useBooking } from "./use-booking";
import { formatCountdown } from "./use-countdown";

const { state } = mockApi(client);

function createBooking(): Booking {
  const checkIn = addDays(todayInVietnam(), 5);
  return state.db.createBooking(
    {
      roomTypeId: 11,
      checkIn,
      checkOut: addDays(checkIn, 1),
      rooms: 1,
      adults: 2,
      children: 0,
      guest: { fullName: "An", email: "an@example.com", phone: "0912345678" },
    },
    crypto.randomUUID(),
    client,
  ).booking;
}

function Probe({ booking }: { booking: Booking }) {
  const { remaining, holdState } = useBooking(booking);
  return <p data-testid="probe">{`${holdState}:${remaining}`}</p>;
}
const probe = () => screen.getByTestId("probe").textContent!;

describe("giữ chỗ", () => {
  it("đồng hồ máy khách lệch 10 phút vẫn đếm đúng theo giờ server", async () => {
    const booking = createBooking();
    const real = Date.now.bind(Date);
    // Server (mock) tính giờ bằng `new Date()`, nên chỉ Date.now của giao diện bị lệch.
    const spy = vi.spyOn(Date, "now").mockImplementation(() => real() + 10 * 60_000);
    renderApp(<Probe booking={booking} />);
    expect(probe()).toBe("checking:null");
    await waitFor(() => expect(probe()).toMatch(/^holding:/));
    const seconds = Number(probe().split(":")[1]);
    expect(seconds).toBeGreaterThan(890);
    expect(seconds).toBeLessThanOrEqual(901);
    spy.mockRestore();
  });

  it("tự chuyển sang hết hạn khi đồng hồ về 0", async () => {
    state.db.holdSeconds = 1;
    renderApp(<Probe booking={createBooking()} />);
    await waitFor(() => expect(probe()).toMatch(/^expired:/), { timeout: 3000 });
  });

  it("phân biệt hết hạn với khách tự hủy", () => {
    const base = createBooking();
    const { cancellation: known } = state.db.cancelBooking(createBooking().id, client, "Đổi kế hoạch");
    const cancellation = known!;
    const cancelled = (by: "SYSTEM" | "CLIENT") =>
      ({ ...base, status: "CANCELLED", cancellation: { ...cancellation, by } }) satisfies Booking;
    expect(holdStateOf(cancelled("SYSTEM"), null)).toBe("expired");
    expect(holdStateOf(cancelled("CLIENT"), null)).toBe("closed");
    expect(holdStateOf({ ...base, status: "CONFIRMED" }, null)).toBe("closed");
  });

  it("định dạng mm:ss", () => {
    expect([900, 65, 0].map(formatCountdown)).toEqual(["15:00", "01:05", "00:00"]);
  });
});

describe("hủy đặt phòng", () => {
  it("bắt buộc có lý do, gửi đúng lý do rồi đóng", async () => {
    const booking = createBooking();
    const onClose = vi.fn();
    renderApp(<CancelBookingDialog booking={booking} onClose={onClose} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Xác nhận hủy" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Chọn một lý do.");
    await user.click(screen.getByLabelText("Khác"));
    await user.type(screen.getByLabelText(/Lý do của bạn/), "Đổi lịch bay");
    await user.click(screen.getByRole("button", { name: "Xác nhận hủy" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(state.db.getBooking(booking.id, client)).toMatchObject({
      status: "CANCELLED",
      cancellation: { reason: "Đổi lịch bay" },
    });
  });

  it("booking đã hủy ở nơi khác thì báo lỗi, không đóng", async () => {
    const booking = createBooking();
    state.db.cancelBooking(booking.id, client, "Ở tab khác");
    const onClose = vi.fn();
    renderApp(<CancelBookingDialog booking={booking} onClose={onClose} />);
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("Thay đổi kế hoạch"));
    await user.click(screen.getByRole("button", { name: "Xác nhận hủy" }));
    expect(await screen.findByText(/không còn|không thể|đã/i, { selector: "[role=alert], [role=alert] *" })).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();
  });
});
