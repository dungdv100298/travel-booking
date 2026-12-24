import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, expect, it, vi } from "vitest";
import { addDays, todayInVietnam } from "@/lib/dates";
import { client, mockApi, renderApp } from "@/test/render";
import { CheckoutForm } from "./checkout-form";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const { server, state } = mockApi(client);
beforeEach(() => vi.clearAllMocks());

const checkIn = addDays(todayInVietnam(), 5);
const stay = { checkIn, checkOut: addDays(checkIn, 2), adults: 2, children: 0, rooms: 1 };
const property = {
  id: 1,
  slug: "the-grand-ha-noi",
  name: "The Grand Hà Nội",
  roomTypes: [
    { id: 11, name: "Deluxe Room" },
    { id: 12, name: "Suite Premier" },
  ],
};

function setup(totalAmount?: number) {
  const total = totalAmount ?? state.db.availability(state.db.findRoom(11).room, stay).price!.totalAmount;
  renderApp(
    <CheckoutForm
      property={property}
      roomTypeId={11}
      stay={stay}
      totalAmount={total}
      defaults={{ fullName: "Nguyễn Văn An", email: "an@example.com" }}
    />,
  );
  return userEvent.setup();
}

const submit = () => screen.getByRole("button", { name: /Giữ chỗ|Đang giữ chỗ/ });

it("báo lỗi từng ô, không gửi khi thông tin sai", async () => {
  const user = setup();
  await user.clear(screen.getByLabelText(/Họ và tên/));
  await user.type(screen.getByLabelText(/Số điện thoại/), "12");
  await user.click(submit());
  expect(await screen.findByText("Nhập họ và tên.")).toBeVisible();
  expect(screen.getByText(/Số điện thoại chưa đúng/)).toBeVisible();
  expect(state.db.listBookings(client, null)).toHaveLength(0);
});

it("giữ chỗ xong thì mở trang giữ chỗ và khóa nút", async () => {
  const user = setup();
  await user.type(screen.getByLabelText(/Số điện thoại/), "0912345678");
  await user.dblClick(submit());
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/checkout\/\d+$/)));
  expect(submit()).toBeDisabled();
  expect(state.db.listBookings(client, null)).toHaveLength(1);
});

it("gửi lại sau khi mất mạng thì dùng đúng Idempotency-Key cũ", async () => {
  const keys: (string | null)[] = [];
  server.use(
    http.post(
      "*/api/v1/bookings",
      ({ request }) => {
        keys.push(request.headers.get("idempotency-key"));
        return HttpResponse.error();
      },
      { once: true },
    ),
    http.post("*/api/v1/bookings", ({ request }) => {
      keys.push(request.headers.get("idempotency-key"));
    }),
  );
  const user = setup();
  await user.type(screen.getByLabelText(/Số điện thoại/), "0912345678");
  await user.click(submit());
  expect(await screen.findByText("Chưa giữ được chỗ")).toBeVisible();
  await user.click(submit());
  await waitFor(() => expect(router.replace).toHaveBeenCalled());
  expect(keys).toHaveLength(2);
  expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
  expect(keys[1]).toBe(keys[0]);
});

it("hết phòng thì nêu đêm hết và gợi ý loại phòng khác", async () => {
  const user = setup();
  state.db.sellOut(11);
  await user.type(screen.getByLabelText(/Số điện thoại/), "0912345678");
  await user.click(submit());
  expect(await screen.findByText("Phòng vừa hết")).toBeVisible();
  const other = await screen.findByRole("link", { name: /Suite Premier/ });
  expect(other).toHaveAttribute("href", expect.stringContaining("roomType=12"));
});

it("giá đổi thì không giữ chỗ, cho xem giá mới", async () => {
  const user = setup(1);
  await user.type(screen.getByLabelText(/Số điện thoại/), "0912345678");
  await user.click(submit());
  expect(await screen.findByText("Giá vừa thay đổi")).toBeVisible();
  expect(state.db.listBookings(client, null)).toHaveLength(0);
  await user.click(screen.getByRole("button", { name: "Xem giá mới" }));
  expect(router.refresh).toHaveBeenCalledOnce();
});

it("hết phiên thì hỏi đăng nhập lại", async () => {
  server.use(
    http.post("*/api/v1/bookings", () =>
      HttpResponse.json(
        { type: "about:blank", title: "Unauthorized", status: 401, code: "UNAUTHENTICATED" },
        { status: 401, headers: { "content-type": "application/problem+json" } },
      ),
    ),
  );
  const user = setup();
  await user.type(screen.getByLabelText(/Số điện thoại/), "0912345678");
  await user.click(submit());
  expect(await screen.findByRole("dialog", { name: "Phiên đăng nhập đã hết" })).toBeVisible();
});
