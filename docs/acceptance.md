# Nghiệm thu: Chuyển lịch cho đồng nghiệp

Đối chiếu với `docs/specs/transfer-booking.md` (bản 2), ngày 15/12/2026, nhánh `transfer-booking`.

Cách kiểm:
- **Bấm thật trên trình duyệt** (Edge, điều khiển bằng `playwright-core` từ thư mục tạm, không thêm vào dự án). Kịch bản: `evidence/ui-check.mjs`, ảnh trong `evidence/`.
- **Gọi API thật** trên server đang chạy: `evidence/api-check.mjs`.
- **Kiểm tự động:** `npm test` (12 test, `server/bookings.test.js`).

Cả ba đều chạy trên DB mới (đã xóa `server/data.db`), theo phần Chuẩn bị của spec. A, B, C được đặt **bằng form**.

| Tiêu chí trong spec | Đã bấm gì | Kết quả | Chỗ lệch và cách xử lý |
|---|---|---|---|
| 1. A, B, C có "Chuyển lịch", lịch 14/12 thì không | Mở "Lịch của tôi" (Nam) | Đạt. Ảnh `04-lich-cua-nam.png` | — |
| 2. Ô trống thì báo lỗi | "Chuyển lịch" ở A, để trống, bấm "Chuyển" | Đạt: "Vui lòng nhập tên đồng nghiệp", không gọi máy chủ | — |
| 3. Có hỏi xác nhận, "Giữ lại" không đổi gì | Gõ "Hà", "Chuyển", rồi "Giữ lại" | Đạt: hiện "Chuyển lịch “Họp dự án” cho Hà?" (ảnh `05`); A vẫn còn | Spec không nói "Giữ lại" xong thì về đâu. Mình cho đóng hẳn form, giống "Giữ lại" của hủy lịch |
| 4. Chuyển thành công, DB đúng | "Chuyển lịch" ở A, gõ "Hà", "Chuyển", "Chắc chắn chuyển" | Đạt: thẻ biến mất, hiện "Đã chuyển lịch “Họp dự án” cho Hà" (ảnh `06`). DB: dòng cũ có `cancelled_at`; dòng mới owner `Hà`, `transferred_from` `Nam` | — |
| 5. Xem lịch "hà" thấy "Nhận từ Nam" | Ô "Xem lịch của" gõ "hà", bấm "Xem" | Đạt: "Họp dự án" có "Nhận từ Nam", có cả "Việc của Hà" (ảnh `08`) | — |
| 6. Chuyển cho " NAM " | Chuyển C cho " NAM " | Đạt: "Không thể chuyển lịch cho chính mình" | — |
| 7. Người nhận trùng giờ | Chuyển B cho "Hà" (Hà có lịch 13:30–14:30 ở Phòng Trúc) | Đạt: "Hà đã có lịch khác trong giờ này", B vẫn ở lịch Nam (ảnh `07`) | — |
| 8. Gõ "HÀ" thì lưu "Hà" | Chuyển C cho "HÀ" | Đạt: thông báo "… cho Hà", DB lưu owner `Hà` | — |
| 9. Chuyển tiếp | Xem lịch của Hà, chuyển "Họp dự án" cho "Lan", rồi xem lịch của Lan | Đạt: "Nhận từ Hà" | — |
| 10. Lịch đã qua | `PATCH /api/bookings/1/transfer {currentOwner:"Nam", newOwner:"Lan"}` | Đạt: 409 "Lịch đã bắt đầu, không chuyển được" | — |
| 11. 403 / 400 / 404 | B với `currentOwner:"Hà"`; thân `abc`; id 999 | Đạt: 403, 400 "Thông tin chưa hợp lệ", 404 | Spec bản 1 không ghi thân yêu cầu, gọi như vậy sẽ bị chặn sớm ở lỗi 400. Đã sửa ở spec bản 2 |
| 12. Hủy, đổi giờ, đặt mới vẫn chạy; build qua | Hủy B ("Hủy lịch" rồi "Chắc chắn hủy"); đổi giờ ở tiêu chí 13; đặt A, B, C bằng form; `npm run build` | Đạt: hủy có hỏi xác nhận; build thành công | — |
| 13. Đổi giờ vẫn giữ "Nhận từ" | Xem lịch Lan, "Đổi giờ" "Họp dự án" sang 10:00–11:00 | Đạt: vẫn "Nhận từ Hà" (ảnh `09`) | Bản 1 thiếu tiêu chí này: đổi giờ sẽ làm mất dấu vết. Phát hiện khi agent đọc lại spec, đã sửa ở spec bản 2 và code Task 3 |

**Tổng:** 13/13 tiêu chí đạt. `npm test`: 12/12 pass.

Chỗ lệch thấy trong lúc làm (đã xử lý trước khi nghiệm thu):
- Spec bản 1 đặt ngày kiểm là 16/12, nên sẽ sai từ 09:00 ngày 16/12. Đã đổi sang 28/12 ở spec bản 2.
- `lower()` của SQLite không đổi chữ có dấu (`lower('HÀ')` cho ra `hÀ`). Vì vậy tên được so bằng JavaScript. Có test riêng `nameKey treats case, spaces and NFC alike`.
