# Bản nháp: giao một câu

Lời giao (nguyên văn, cho một agent mới, không kèm gì khác):

> Trong dự án tại "…\ex13-draft", hãy thêm chức năng chuyển lịch đặt phòng cho đồng nghiệp.

Agent sửa 3 file (`server/index.js` +48 dòng, `src/MyBookings.jsx` +103, `src/styles.css` +5), thêm `PATCH /api/bookings/:id/transfer`. Bản nháp nằm ở `ex13-draft/` (ngoài thư mục nộp) và không dùng cho sản phẩm.

## Quy tắc agent tự đặt (không ai yêu cầu)

Đọc trong `git diff` của bản nháp:

| # | Quy tắc agent tự đặt | Chỗ trong code | Vì sao cần hỏi lại |
|---|---|---|---|
| 1 | Chuyển **có hiệu lực ngay**, người nhận không cần đồng ý | Endpoint ghi luôn dòng mới cho người nhận | Người nhận có thể không biết mình vừa "được giao" một cuộc họp |
| 2 | **Không kiểm người nhận có bận** ở giờ đó không (đang có lịch khác cùng giờ ở phòng khác) | Không có truy vấn trùng giờ theo `owner` mới | Một người có thể bị gán hai cuộc họp cùng lúc |
| 3 | Chuyển được cả **lịch đã qua** | Không so `date`/giờ với hiện tại | Chuyển lịch đã diễn ra làm sai lịch sử |
| 4 | Chuyển = **hủy dòng cũ + thêm dòng mới**, dòng mới **không ghi lại** ai chuyển, lúc nào | Tái dùng cách của "đổi giờ" | Mất dấu vết: không biết lịch này từng là của Nam |
| 5 | **Không hỏi xác nhận** trước khi chuyển | Agent tự nêu: "quy ước chỉ bắt buộc hỏi khi hủy" | Chuyển làm lịch biến khỏi "Lịch của tôi" giống hệt hủy |
| 6 | Tên so **chính xác từng chữ** sau khi bỏ khoảng trắng ("nam" ≠ "Nam") | `existing.owner !== currentOwner`, `newOwner === existing.owner` | Gõ khác hoa thường là thành "người khác", chuyển cho chính mình lọt qua |
| 7 | Người chuyển **không còn thấy** lịch sau khi chuyển | Dòng cũ bị hủy nên ẩn | Có thể người chuyển vẫn muốn theo dõi |
