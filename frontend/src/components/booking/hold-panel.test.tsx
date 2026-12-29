import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Booking } from "@/lib/api/types";
import { addDays, todayInVietnam } from "@/lib/dates";
import { client, mockApi, renderApp } from "@/test/render";
import { BookingDetail } from "./booking-detail";
import { HoldPanel } from "./hold-panel";

const { state } = mockApi(client);

const assign = vi.fn();
beforeEach(() => {
  assign.mockClear();
  const { origin, href } = window.location;
  vi.stubGlobal("location", { origin, href, assign });
});
afterEach(() => vi.unstubAllGlobals());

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
/** Bản chụp lúc server render, không đổi theo db. */
const snapshotOf = (booking: Booking) => structuredClone(booking);

const payButton = () => screen.getByRole("button", { name: /^Thanh toán/ });

it("bấm thanh toán thì mở trang của cổng thanh toán", async () => {
  renderApp(<HoldPanel initial={createBooking()} />);
  await waitFor(() => expect(payButton()).toBeEnabled());
  await userEvent.setup().click(payButton());
  await waitFor(() => expect(assign).toHaveBeenCalledWith(expect.stringContaining("/simulator?txnRef=")));
});

it("quay về thì chờ kết quả rồi tự báo thành công", async () => {
  const booking = createBooking();
  const { txnRef } = state.db.startPayment(booking.id, client);
  renderApp(<HoldPanel initial={snapshotOf(booking)} returned />);
  expect(screen.getByText("Đang xác nhận thanh toán")).toBeVisible();
  expect(screen.queryByText("Đặt phòng thành công")).toBeNull();
  state.db.settlePayment(txnRef, true);
  expect(await screen.findByText("Đặt phòng thành công", undefined, { timeout: 4000 })).toBeVisible();
});

it("quay về với query string nhưng chưa trả lần nào thì không báo đang xác nhận", async () => {
  renderApp(<HoldPanel initial={createBooking()} returned />);
  await waitFor(() => expect(payButton()).toBeEnabled());
  expect(screen.queryByText("Đang xác nhận thanh toán")).toBeNull();
});

it("bị từ chối thì nêu lý do và cho trả lại", async () => {
  const booking = createBooking();
  state.db.settlePayment(state.db.startPayment(booking.id, client).txnRef, false);
  renderApp(<HoldPanel initial={snapshotOf(booking)} returned />);
  expect(await screen.findByText(/Thẻ của bạn bị ngân hàng từ chối/)).toBeVisible();
  expect(screen.getByRole("button", { name: /^Thanh toán lại/ })).toBeVisible();
});

it("hết giờ khi lần trả chưa có kết quả thì không khẳng định chưa bị trừ tiền", async () => {
  state.db.holdSeconds = 1;
  const booking = createBooking();
  state.db.startPayment(booking.id, client);
  renderApp(<HoldPanel initial={snapshotOf(booking)} />);
  expect(await screen.findByText(/tiền sẽ được hoàn lại 100%/, undefined, { timeout: 3000 })).toBeVisible();
  expect(screen.queryByText(/chưa bị trừ tiền/)).toBeNull();
});

it("tiền về sau khi hủy thì báo khoản hoàn ở cả hai trang", async () => {
  const booking = createBooking();
  const { txnRef } = state.db.startPayment(booking.id, client);
  state.db.cancelBooking(booking.id, client, "Đổi kế hoạch");
  state.db.settlePayment(txnRef, true);
  const { unmount } = renderApp(<HoldPanel initial={snapshotOf(booking)} />);
  expect(await screen.findByText(/^Đã hoàn .*₫$/)).toBeVisible();
  unmount();
  renderApp(<BookingDetail initial={snapshotOf(booking)} />);
  expect(await screen.findByText(/^Đã hoàn .*₫$/)).toBeVisible();
});

it("chỗ nghỉ xác nhận thủ công thì chưa cho trả tiền", async () => {
  const booking = createBooking();
  booking.confirmationMode = "MANUAL";
  renderApp(<HoldPanel initial={snapshotOf(booking)} />);
  expect(await screen.findByText("Chưa thanh toán được cho chỗ nghỉ này")).toBeVisible();
  expect(screen.queryByRole("button", { name: /^Thanh toán/ })).toBeNull();
});
