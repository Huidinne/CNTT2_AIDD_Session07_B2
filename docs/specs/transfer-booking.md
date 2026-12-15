# Spec: Chuyển lịch cho đồng nghiệp

## Vấn đề
Người đặt bận đột xuất, muốn giao buổi họp đã đặt cho đồng nghiệp chủ trì. Hiện tại họ phải hủy lịch rồi nhờ người kia đặt lại. Trong lúc đó người khác có thể đặt mất phòng.

## Phạm vi
**Làm:**
- Chuyển một lịch **chưa bắt đầu** sang tên đồng nghiệp. Có hiệu lực ngay, có hỏi xác nhận.
- Chặn khi người nhận đã có lịch khác chồng giờ, ở bất kỳ phòng nào.
- Thẻ lịch của người nhận hiện "Nhận từ <người chuyển>".
- Ô "Xem lịch của" ở màn "Lịch của tôi" để đổi người đang xem.

**Không làm:**
- Người nhận chấp nhận hoặc từ chối. Thông báo, email, tin nhắn.
- Tài khoản, đăng nhập. Ô "Xem lịch của" chỉ để chọn người xem, không phải đăng nhập.
- Mục "Đã chuyển đi" cho người chuyển. Lịch sử nhiều lần chuyển trên giao diện.
- Đổi phòng, giờ hay nội dung trong lúc chuyển. Chuyển nhiều lịch một lúc.

## Quyết định từ hỏi đáp
| # | Câu hỏi | Chốt |
|---|---|---|
| 1 | Người nhận có phải đồng ý? | Không, chuyển ngay |
| 2 | Người nhận trùng giờ ở phòng khác? | Chặn, báo lỗi |
| 3 | Lịch nào được chuyển? | Chỉ lịch chưa bắt đầu |
| 4 | Dấu vết | Lưu người chuyển và thời điểm; thẻ hiện "Nhận từ …" |
| 5 | Tên | Gõ tự do, bỏ khoảng trắng thừa, không phân biệt hoa thường (kể cả chữ có dấu: "HÀ" = "Hà") |
| 6 | Người chuyển còn thấy lịch? | Không |
| 7 | Đổi người đang xem | Thêm ô "Xem lịch của", mặc định Nam |
| 8 | Người nhận chuyển tiếp được? | Được, như lịch bình thường |
| — | Cách lưu | Hủy dòng cũ, thêm dòng mới (như đổi giờ), thêm cột `transferred_from`, `transferred_at` |

## Hành vi
1. **Cùng một người:** hai tên được coi là một người khi giống nhau sau khi chuẩn hóa Unicode NFC, bỏ khoảng trắng đầu/cuối và đưa về chữ thường. Chuẩn hóa NFC để "Hà" gõ bằng bộ gõ tổ hợp vẫn khớp "Hà" dựng sẵn *(bản 2)*. Dùng chung một hàm cho cả lọc danh sách, kiểm chủ lịch, kiểm chuyển cho chính mình, kiểm trùng giờ và chọn tên lưu.
2. **Tên lưu:** nếu tên người nhận trùng (theo mục 1) với một `owner` đã có, lưu đúng cách viết đã có. Nếu chưa có ai, lưu như người dùng gõ sau khi bỏ khoảng trắng thừa.
3. **Chưa bắt đầu:** `date` + `start_time` sau thời điểm hiện tại theo giờ máy chủ.
4. **API** `PATCH /api/bookings/:id/transfer`, thân `{currentOwner, newOwner}`. Kiểm theo thứ tự, gặp lỗi đầu tiên thì dừng:
   | Điều kiện | Mã | Lời báo |
   |---|---|---|
   | Thân không phải JSON | 400 | Thông tin chưa hợp lệ |
   | `newOwner` rỗng | 400 | Vui lòng nhập tên đồng nghiệp |
   | Không có lịch chưa hủy với id này | 404 | Không tìm thấy |
   | `currentOwner` không phải chủ lịch | 403 | Bạn chỉ có thể chuyển lịch của chính mình |
   | Người nhận là chính chủ lịch | 400 | Không thể chuyển lịch cho chính mình |
   | Lịch đã bắt đầu hoặc đã qua | 409 | Lịch đã bắt đầu, không chuyển được |
   | Người nhận có lịch chưa hủy chồng giờ cùng ngày, phòng nào cũng tính | 409 | <Tên> đã có lịch khác trong giờ này (<Tên> là tên đã lưu, xem mục 2) |
5. **Thành công (200):** trong một giao dịch, ghi `cancelled_at` cho dòng cũ, rồi thêm dòng mới cùng phòng, ngày, giờ, nội dung, với `owner` = người nhận, `transferred_from` = chủ cũ, `transferred_at` = bây giờ. Trả `{ok: true, booking}`.
6. `GET /api/bookings?owner=` lọc theo mục 1, nên "hà" cũng thấy lịch của "Hà". Mỗi lịch trả thêm `transferredFrom`.
7. **Màn "Lịch của tôi":**
   - Đầu màn có ô **"Xem lịch của"** (mặc định `Nam`) và nút "Xem". Danh sách và mọi thao tác dùng tên này.
   - Thẻ lịch có `transferredFrom` hiện dòng **"Nhận từ Nam"**.
   - Lịch chưa bắt đầu có nút **"Chuyển lịch"**, cạnh "Đổi giờ" và "Hủy lịch". Lịch đã bắt đầu không có nút này.
   - Bấm "Chuyển lịch" mở ô **"Chuyển cho"** cùng hai nút "Chuyển" và "Đóng". Ô trống mà bấm "Chuyển" thì báo "Vui lòng nhập tên đồng nghiệp", không gọi máy chủ.
   - Bấm "Chuyển" thì hỏi **"Chuyển lịch “<nội dung>” cho <tên>?"** với hai nút "Chắc chắn chuyển" và "Giữ lại". Ở đây <tên> là tên đã gõ, đã bỏ khoảng trắng thừa.
   - Thành công: thẻ biến mất, hiện "Đã chuyển lịch “<nội dung>” cho <tên>". Ở đây <tên> là `booking.owner` máy chủ trả về, tức tên đã lưu *(bản 2)*. Lỗi: hiện lời báo của máy chủ ngay dưới ô, thẻ giữ nguyên.
   - Mỗi lúc chỉ mở một thao tác trên trang: đổi giờ, chuyển hoặc hủy.
8. Hủy và đặt mới giữ nguyên cách chạy hiện tại. **Đổi giờ** cũng vậy, chỉ thêm một điểm: dòng mới chép lại `transferred_from` và `transferred_at` của dòng cũ, để "Nhận từ …" không mất khi người nhận đổi giờ *(bản 2, suy từ quyết định #4)*.

## Tiêu chí nghiệm thu
**Chuẩn bị:** xóa `server/data.db` rồi chạy lại server. Ngày kiểm là **28/12/2026**: còn ở tương lai so với lúc làm bài (15/12/2026), nên kết quả không phụ thuộc giờ chạy. Nếu kiểm sau ngày đó thì thay bằng một ngày tương lai bất kỳ *(bản 2: bản 1 dùng 16/12, sẽ sai từ 09:00 ngày 16/12)*. Ở form đặt phòng (người đặt là Nam), đặt:
- **A:** Phòng Sen, 28/12, 09:00–10:00, "Họp dự án"
- **B:** Phòng Mai, 28/12, 13:00–14:00, "Họp khách"
- **C:** Phòng Trúc, 28/12, 15:00–16:00, "Review"

Đặt cho Hà qua API: `POST /api/bookings {roomId:2, owner:"Hà", title:"Việc của Hà", date:"2026-12-28", startTime:"13:30", endTime:"14:30"}`.

1. "Lịch của tôi" (Nam): A, B, C có nút "Chuyển lịch". "Họp nhóm tuần" 14/12 (đã qua) không có. Có nút hay không ở "Demo cho khách" (15/12, 14:00) tùy giờ kiểm, nên không xét.
2. Mở chuyển A, ô trống, bấm "Chuyển": báo "Vui lòng nhập tên đồng nghiệp".
3. Chuyển A cho "Hà": hiện câu hỏi xác nhận. Bấm "Giữ lại": A vẫn còn, không có gì đổi.
4. Chuyển A cho "Hà", "Chắc chắn chuyển": A biến mất, hiện "Đã chuyển lịch “Họp dự án” cho Hà". Trong DB, dòng A cũ có `cancelled_at`; dòng mới có owner `Hà`, `transferred_from` `Nam`.
5. "Xem lịch của" gõ "hà": thấy "Họp dự án" với dòng "Nhận từ Nam", và "Việc của Hà".
6. Nam chuyển C cho " NAM ": báo "Không thể chuyển lịch cho chính mình".
7. Nam chuyển B cho "Hà": báo "Hà đã có lịch khác trong giờ này". B vẫn của Nam.
8. Nam chuyển C cho "HÀ": thành công. Lịch mới lưu owner `Hà` (cách viết đã có), không phải `HÀ`.
9. Xem lịch của Hà, chuyển tiếp "Họp dự án" cho "Lan". Xem lịch của Lan: thấy "Họp dự án", "Nhận từ Hà".
10. API `PATCH /api/bookings/1/transfer {currentOwner:"Nam", newOwner:"Lan"}`, trong đó lịch 1 là "Họp nhóm tuần" 14/12: 409 "Lịch đã bắt đầu, không chuyển được".
11. API: `{currentOwner:"Hà", newOwner:"Lan"}` cho lịch B của Nam: 403. Thân `abc` (không phải JSON): 400. Id 999 với `{currentOwner:"Nam", newOwner:"Lan"}`: 404 *(bản 2: ghi đủ thân yêu cầu để không bị chặn sớm ở lỗi 400)*.
12. Hủy (có xác nhận), đổi giờ và đặt mới vẫn chạy như cũ. `npm run build` qua.
13. Xem lịch của Lan, đổi giờ "Họp dự án" sang 10:00–11:00: thẻ vẫn hiện "Nhận từ Hà" *(bản 2)*.
