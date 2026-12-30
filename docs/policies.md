# Chính sách khách hàng và nhà cung cấp

30/12/2026 · Phiên bản 1.0 · **Bản nháp nghiệp vụ, chưa được luật sư rà soát**

| | Khách hàng | Nhà cung cấp |
| --- | --- | --- |
| Nội dung gốc | [chinh-sach-khach-hang.md](../frontend/content/policies/chinh-sach-khach-hang.md) | [chinh-sach-nha-cung-cap.md](../frontend/content/policies/chinh-sach-nha-cung-cap.md) |
| PDF | [chinh-sach-khach-hang.pdf](../frontend/public/policies/chinh-sach-khach-hang.pdf) | [chinh-sach-nha-cung-cap.pdf](../frontend/public/policies/chinh-sach-nha-cung-cap.pdf) |
| Trang web | `/policies`, ai cũng xem được | `/supplier/policies`, cần đăng nhập bằng tài khoản nhà cung cấp |

Trang web và PDF đều sinh từ file Markdown. Sửa nội dung thì chỉ sửa Markdown, tăng `version`, rồi chạy `pnpm gen:policies` trong `frontend/` để tạo lại PDF.

Mã điều khoản (`KH-5.2`, `NCC-9.3`) cũng là neo trên trang web (`/policies#kh-5-2`) và được các điều khoản khác dẫn tới. Đổi mã sẽ làm hỏng link cũ, nên điều khoản mới thêm vào cuối mục.

## Chỗ khác với business rules

| Business rules | Chính sách | Lý do |
| --- | --- | --- |
| Nhận sổ hộ khẩu, CMND | Căn cước, giấy tờ quyền sở hữu hoặc hợp đồng thuê | Sổ hộ khẩu giấy và CMND không còn dùng |
| Nghị định 13/2023 về dữ liệu cá nhân | Luật số 91/2025/QH15 | Luật có hiệu lực từ 01/01/2026 |
| Staff được sửa nội dung đánh giá | Chỉ đăng hoặc từ chối | Sửa lời của khách làm đánh giá mất tin cậy |
| Khách `no_show` có thể được đánh giá | Không | Khách chưa ở nên không có trải nghiệm để đánh giá |

## Quy định tự đề xuất, cần duyệt

Business rules chưa nói hoặc nói chưa rõ. Đổi ý thì sửa ở điều khoản ghi bên cạnh.

| Quy định | Điều khoản |
| --- | --- |
| Hoa hồng tính trên tiền phòng cộng VAT, không gồm phí dịch vụ | NCC-1.3, NCC-9.3 |
| Khoản phạt khi nhà cung cấp hủy là 10% doanh thu của chính đặt phòng đó | NCC-7.1 |
| Nhà cung cấp vẫn nhận phần không hoàn khi khách hủy, sau khi trừ hoa hồng | NCC-6.2 |
| Bất khả kháng: hoàn 100% tiền phòng và VAT, không hoàn phí dịch vụ | KH-5.9, KH-6.1 |
| Đổi ngày không làm mới mốc hủy | KH-7.3 |
| Khách đến mà không có phòng: nhà cung cấp trả chênh lệch đêm đầu | KH-5.8, NCC-7.3 |
| Giá nhập sai dưới 50% giá thấp nhất 90 ngày thì được miễn phạt | NCC-4.3 |
| Chỉ tiêu chất lượng, bốn mức xử lý vi phạm | NCC-13 |
| Phản hồi khiếu nại 24 giờ, quyết định 48 giờ, xem xét lại trong 7 ngày | KH-10.4, KH-10.6, NCC-11 |
| Báo trước khi đổi chính sách: khách 7 ngày, nhà cung cấp 15 ngày, hoa hồng 30 ngày | KH-14.3, NCC-15.1 |

## Phần hệ thống chưa làm được

Chính sách mô tả sản phẩm đầy đủ, nên một số điều khoản đi trước code:

- Khách hủy đặt phòng đã xác nhận và hoàn theo tỷ lệ; nhà cung cấp xác nhận, từ chối (đợt 3 và 4 trong [payment-flow.md](payment-flow.md)).
- Khiếu nại, yêu cầu thay đổi, đánh giá, mã giảm giá, chi trả, hoa hồng, xử lý vi phạm.
- Xác minh email, quên mật khẩu, xóa tài khoản, đăng ký nhà cung cấp, gửi email.
- Ô đồng ý điều khoản ở trang thanh toán (C-D06) và kênh liên hệ hỗ trợ.
