import { addDays, expect, login, test, today } from "./helpers";

const description =
  "Căn homestay mới sửa, nằm trong ngõ yên tĩnh, cách chợ đêm Đà Lạt mười phút đi bộ. Phòng có cửa sổ lớn nhìn ra vườn, có bếp chung và chỗ để xe.";

test("supplier tạo chỗ nghỉ, mở bán, gửi duyệt; staff duyệt; khách tìm thấy", async ({ page, browser, baseURL }) => {
  await login(page, "supplier1@travelbook.dev", "/supplier/properties");
  await page.getByRole("link", { name: "Thêm chỗ nghỉ mới" }).click();

  await page.getByRole("button", { name: "Lưu và thêm loại phòng" }).click();
  await expect(page.getByText("Tên cần ít nhất 3 ký tự.")).toBeVisible();

  await page.getByLabel("Loại hình").selectOption("HOMESTAY");
  await page.getByLabel("Tên chỗ nghỉ").fill("Nhà Bên Đồi Đà Lạt");
  await page.getByLabel("Mô tả ngắn").fill("Homestay yên tĩnh gần chợ đêm");
  await page.getByLabel("Mô tả đầy đủ").fill(description);
  await page.getByLabel("Số nhà, tên đường").fill("7 Hoa Hồng");
  await page.getByLabel("Quận, huyện").fill("Phường 4");
  await page.getByLabel("Tỉnh, thành phố").fill("Đà Lạt");
  await page.getByLabel("Vĩ độ").fill("11.94");
  await page.getByLabel("Kinh độ").fill("108.44");
  for (let index = 0; index < 5; index++) {
    await page.getByRole("button", { name: "Thêm ảnh" }).click();
    await page
      .getByLabel(index === 0 ? "Đường dẫn ảnh bìa" : `Đường dẫn ảnh ${index + 1}`)
      .fill(`https://picsum.photos/seed/doi-${index}/1200/800`);
  }
  await page.getByLabel("Wifi miễn phí").check();
  await page.getByLabel("Nội quy").fill("Không hút thuốc\nGiữ yên lặng sau 22:00");
  await page.getByRole("button", { name: "Lưu và thêm loại phòng" }).click();
  await page.waitForURL(/\/supplier\/properties\/\d+\/rooms$/);

  await expect(page.getByRole("button", { name: "Gửi duyệt" })).toBeDisabled();
  await page.getByRole("button", { name: "Thêm loại phòng" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên loại phòng").fill("Phòng nhìn vườn");
  await dialog.getByLabel("Loại giường").fill("1 giường đôi");
  await dialog.getByLabel("Giá gốc mỗi đêm").fill("400,000");
  await dialog.getByLabel("Số phòng thực tế").fill("2");
  await dialog.getByRole("button", { name: "Lưu loại phòng" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("2 phòng, giá gốc 400,000₫/đêm")).toBeVisible();

  // Mở bán một ngày với giá riêng, rồi chặn ngày đó.
  await page.getByRole("link", { name: "Lịch giá của Phòng nhìn vườn" }).click();
  await page.getByRole("button", { name: "Tháng sau" }).click();
  const day = page.getByRole("button", { name: /15\/\d\d\/\d{4}:/ });
  await expect(day).toHaveAccessibleName(/chưa mở bán/);
  await day.click();
  await page.getByLabel("Giá mỗi đêm").fill("550000");
  await page.getByRole("button", { name: "Áp dụng", exact: true }).click();
  await expect(day).toHaveAccessibleName(/550,000₫, còn 2\/2 phòng/);
  await page.getByLabel("Trạng thái").selectOption("block");
  await page.getByLabel("Lý do chặn").fill("Bảo trì");
  await page.getByRole("button", { name: "Áp dụng", exact: true }).click();
  await expect(day).toHaveAccessibleName(/đã chặn \(Bảo trì\)/);

  await page.getByRole("link", { name: "Loại phòng", exact: true }).click();
  await page.getByRole("button", { name: "Gửi duyệt" }).click();
  await expect(page.getByText("Chỗ nghỉ đang chờ nhân viên TravelBook duyệt.")).toBeVisible();

  const staffContext = await browser.newContext({ baseURL, viewport: page.viewportSize() });
  const staff = await staffContext.newPage();
  await login(staff, "staff1@travelbook.dev", "/admin/listings");
  await staff.getByRole("link", { name: "Xem và duyệt Nhà Bên Đồi Đà Lạt" }).click();
  await staff.getByRole("button", { name: "Duyệt chỗ nghỉ" }).click();
  await expect(staff.getByText("Đã duyệt. Chỗ nghỉ được hiển thị trên trang tìm kiếm.")).toBeVisible();
  await staffContext.close();

  await page.goto("/search?city=da-lat");
  await expect(page.getByRole("link", { name: "Nhà Bên Đồi Đà Lạt" })).toBeVisible();
});

test("staff từ chối phải có lý do, supplier thấy lý do", async ({ page, browser, baseURL }) => {
  await login(page, "staff1@travelbook.dev", "/admin/listings");
  await page.getByRole("link", { name: "Xem và duyệt Villa Sunset Mũi Né" }).click();
  await page.getByRole("button", { name: "Từ chối" }).click();
  await page.getByRole("button", { name: "Xác nhận từ chối" }).click();
  await expect(page.getByText("Nhập lý do từ 10 ký tự")).toBeVisible();
  await page.getByLabel("Lý do từ chối").fill("Ảnh mờ, cần chụp lại phòng ngủ.");
  await page.getByRole("button", { name: "Xác nhận từ chối" }).click();
  await expect(page.getByText("Ảnh mờ, cần chụp lại phòng ngủ.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Duyệt chỗ nghỉ" })).toHaveCount(0);

  const supplierContext = await browser.newContext({ baseURL });
  const supplier = await supplierContext.newPage();
  await login(supplier, "supplier1@travelbook.dev", "/supplier/properties");
  await expect(supplier.getByText("Lý do từ chối: Ảnh mờ")).toBeVisible();
  await supplierContext.close();
});

test("hai người cùng sửa: người lưu sau được báo, không ghi đè", async ({ page, context }) => {
  await login(page, "supplier1@travelbook.dev", "/supplier/properties/2");
  const second = await context.newPage();
  await second.goto("/supplier/properties/2");
  await second.getByLabel("Mô tả ngắn").fill("Bản sửa thứ hai");
  await second.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(second.getByText("Đã lưu thay đổi.")).toBeVisible();

  await page.getByLabel("Mô tả ngắn").fill("Bản sửa thứ nhất");
  await page.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(page.getByText("Chỗ nghỉ vừa được sửa ở nơi khác")).toBeVisible();
  await page.getByRole("button", { name: "Tải bản mới nhất" }).click();
  await expect(page.getByLabel("Mô tả ngắn")).toHaveValue("Bản sửa thứ hai");
});

test("không giảm số phòng xuống dưới số đã đặt", async ({ page, browser, baseURL }) => {
  const client = await (await browser.newContext({ baseURL })).newPage();
  const from = addDays(today, 10);
  await login(client, "client1@travelbook.dev", `/checkout?property=the-grand-ha-noi&roomType=11&checkin=${from}&checkout=${addDays(from, 1)}&adults=2`);
  await client.getByLabel("Số điện thoại").fill("0912345678");
  await client.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();
  await client.waitForURL(/\/checkout\/\d+$/);
  await client.context().close();

  await login(page, "supplier1@travelbook.dev", "/supplier/properties/1/calendar?roomType=11");
  if (from.slice(0, 7) !== today.slice(0, 7)) await page.getByRole("button", { name: "Tháng sau" }).click();
  const [year, month, dayOfMonth] = from.split("-");
  await page.getByRole("button", { name: new RegExp(`${dayOfMonth}/${month}/${year}`) }).click();
  await page.getByLabel("Số phòng mở bán").fill("0");
  await page.getByRole("button", { name: "Áp dụng", exact: true }).click();
  await expect(page.getByText("Số phòng nhỏ hơn số đã giữ")).toBeVisible();
});

test("vào khu vực không có quyền", async ({ page }) => {
  await login(page, "client1@travelbook.dev", "/supplier/properties");
  await expect(page.getByText("Tài khoản của bạn không có quyền vào")).toBeVisible();
  await page.goto("/admin/listings");
  await expect(page.getByText("Tài khoản của bạn không có quyền vào")).toBeVisible();
});
