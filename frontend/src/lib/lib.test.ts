import { describe, expect, it } from "vitest";
import {
  addDays,
  formatDateTime,
  formatDateWithWeekday,
  isIsoDate,
  mondayIndex,
  monthRange,
  nightsBetween,
  todayInVietnam,
} from "./dates";
import { formatMoney, formatMoneyShort } from "./money";
import { formatPhone, isPhone, normalizePhone } from "./phone";
import { safeReturnTo } from "./return-to";

describe("ngày", () => {
  it("tính theo ngày lịch, không lệch múi giờ", () => {
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01");
    expect(nightsBetween("2027-01-20", "2027-01-23")).toBe(3);
    expect(formatDateWithWeekday("2027-01-20")).toBe("Thứ Tư, 20/01/2027");
    expect(monthRange("2028-02")).toEqual({ first: "2028-02-01", last: "2028-02-29", days: 29 });
    expect(mondayIndex("2027-01-04")).toBe(0);
  });

  it("từ chối ngày không tồn tại", () => {
    expect(isIsoDate("2027-02-30")).toBe(false);
    expect(isIsoDate("20/01/2027")).toBe(false);
    expect(isIsoDate("2027-02-28")).toBe(true);
  });

  it("dùng giờ Việt Nam cho hôm nay và timestamp", () => {
    expect(todayInVietnam(new Date("2026-12-24T18:00:00Z"))).toBe("2026-12-25");
    expect(formatDateTime("2027-01-20T02:32:00Z")).toBe("20/01/2027 09:32");
  });
});

it("định dạng tiền", () => {
  expect(formatMoney(1500000)).toBe("1,500,000₫");
  expect(formatMoneyShort(850000)).toBe("850k");
  expect(formatMoneyShort(1200000)).toBe("1.2M");
});

it("chuẩn hóa số điện thoại Việt Nam", () => {
  expect(normalizePhone("0912 345 678")).toBe("+84912345678");
  expect(normalizePhone("+84 912 345 678")).toBe("+84912345678");
  expect(normalizePhone("12345")).toBeNull();
  expect(formatPhone("+84912345678")).toBe("0912 345 678");
  expect(isPhone("+1 415 555 2671")).toBe(true);
  expect(isPhone("0912")).toBe(false);
});

describe("safeReturnTo", () => {
  it("giữ đường dẫn nội bộ", () => {
    expect(safeReturnTo("/checkout?a=1&b=2#x")).toBe("/checkout?a=1&b=2#x");
  });

  it.each([null, "", "https://evil.example", "//evil.example", "/\\evil.example", "/api/auth/logout", "javascript:alert(1)", "/x/..//evil.example"])(
    "chặn %s",
    (value) => {
      expect(safeReturnTo(value)).toBe("/");
    },
  );
});
