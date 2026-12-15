# Nhật ký giao việc: Bài 13, Chuyển lịch cho đồng nghiệp

Công cụ: Claude Code (VS Code). Dự án: bản chép của `starter-booking-app`.

Sản phẩm:
- `docs/draft-notes.md`: bản nháp và các quy tắc agent tự đặt
- `docs/specs/transfer-booking.md`: spec
- `docs/plans/transfer-booking.md`: plan
- Code trong `server/`, `src/`
- `docs/acceptance.md`: bảng nghiệm thu

Thứ tự commit (`git log`): khởi tạo → spec bản 1 → spec bản 2 → plan bản 1 → plan bản 2 → Task 1 → Task 2 → Task 3 → Task 4 → nghiệm thu. Spec và plan đều được commit **trước** code.

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào |
|---|---|---|---|
| 1 | (Cho agent mới, trên bản nháp `ex13-draft/`) "Trong dự án tại "…\ex13-draft", hãy thêm chức năng chuyển lịch đặt phòng cho đồng nghiệp." | Sửa 3 file, thêm `PATCH /api/bookings/:id/transfer` và nút "Chuyển lịch". Nó tự đặt **7 quy tắc** không ai yêu cầu: chuyển ngay, không kiểm người nhận bận, chuyển được cả lịch đã qua, không lưu dấu vết, không hỏi xác nhận, phân biệt hoa thường, người chuyển không còn thấy lịch | Đọc `git diff` của bản nháp, đối chiếu từng quy tắc với dòng code (bảng trong `docs/draft-notes.md`) |
| 2 | Hỏi đáp: agent hỏi lần lượt, bạn chọn đáp án (8 câu + 1 câu chọn cách lưu dữ liệu, xem mục 2) | Mỗi câu có 2–3 phương án, ghi rõ được và mất gì | Mỗi câu nhắm vào một quy tắc bản nháp tự đặt, hoặc một chỗ app chưa làm được (chưa có đăng nhập) |
| 3 | Viết spec từ câu trả lời; một agent khác đọc lại spec như người phải làm theo nó | Spec bản 1, sau đó agent đọc lại tìm ra 3 chỗ phải đoán và 2 tiêu chí không chạy được | Sửa thành spec bản 2 (5 chỗ, đánh dấu *(bản 2)*). Mở `git diff` giữa hai bản để xem |
| 4 | Lập plan theo spec; đối chiếu plan với spec | Plan bản 1 có 5 task. Tự soát ra 4 lỗi: test 403 không bao giờ chạm 403, chưa có quy tắc chọn cách viết tên, giao diện không import được `hasStarted`, ô xem bỏ trống | Sửa thành plan bản 2, có commit riêng |
| 5 | "Spec và plan đã đúng ý rồi, bạn làm nốt lẹ đi sắp hết giờ nộp r" | Làm lần lượt Task 1→4. Mỗi task: viết test, thấy test đỏ, viết code, thấy test xanh, rồi commit | Task 1–2: `npm test` đỏ rồi xanh (3/3, rồi 12/12). Task 1: mở một DB cũ vẫn giữ dữ liệu. Task 3: gọi API thật (`evidence/api-check.mjs`). Task 4: `npm run build`, bấm thật trên Edge 14/14 đạt (`evidence/ui-check.mjs`) |
| 6 | Cho một agent khác soát lại toàn bộ code | Xem mục 3 | Đối chiếu từng phát hiện với code, phát hiện nào thật thì sửa và thêm test |

## 2. Quyết định đã chốt

| Tình huống (có nhiều cách xử lý) | Bạn chọn | Lý do |
|---|---|---|
| Người nhận có phải đồng ý? | Chuyển ngay, có hỏi xác nhận người chuyển | Gọn, làm kịp một buổi. Bước "chờ nhận" tốn gấp đôi công |
| Người nhận đã có lịch trùng giờ (phòng khác) | Chặn, báo lỗi | Tránh một người phải ở hai cuộc họp cùng lúc |
| Lịch nào được chuyển | Chỉ lịch chưa bắt đầu | Giữ đúng lịch sử |
| Dấu vết | Lưu người chuyển và thời điểm, thẻ hiện "Nhận từ …" | Biết ai đã giao việc |
| Nhập tên | Gõ tự do, không phân biệt hoa thường, chuẩn hóa NFC, dùng lại cách viết đã có | App chưa có tài khoản; tránh "nam" thành một người khác "Nam" |
| Người chuyển còn thấy lịch? | Không | Lịch đã là của người nhận |
| Xem lịch của người khác | Thêm ô "Xem lịch của" | Để kiểm được phía người nhận trên giao diện |
| Người nhận chuyển tiếp? | Được | Lịch đã là của họ |
| Cách lưu | Hủy dòng cũ, thêm dòng mới, thêm 2 cột | Đúng quy ước AGENTS.md, giống cách đổi giờ |
| Đổi giờ một lịch đã nhận *(do agent đề xuất)* | Giữ "Nhận từ …" | Suy từ quyết định về dấu vết |

## 3. Một chỗ agent làm lệch, làm thiếu hoặc tự đoán

- **Lệch gì:** Ngay ở bản nháp, chỉ với một câu giao, agent tự đặt 7 quy tắc. Ví dụ: không kiểm người nhận bận, nên một người có thể bị gán hai cuộc họp cùng lúc; và phân biệt hoa thường, nên "nam" chuyển được lịch cho chính "Nam". Sau đó, ở bản chính, spec bản 1 do agent viết còn sót: đổi giờ làm mất "Nhận từ …", và ngày kiểm 16/12 sẽ hết hiệu lực ngay ngày hôm sau.
- **Phát hiện bằng cách nào:** Bản nháp: đọc `git diff` so với bản gốc. Spec bản 1: cho một agent khác đọc lại spec như người phải làm theo nó, không cho thấy cuộc trò chuyện.
- **Đã xử lý và kiểm lại ra sao:** Mỗi quy tắc tự đặt được đưa thành một câu hỏi cho bạn quyết (mục 2). Spec bản 2 thêm tiêu chí 13 và đổi ngày kiểm sang 28/12. Kiểm lại bằng test `transfers and keeps a trace`, bằng API (đổi giờ vẫn còn `transferredFrom: "Nam"`), và bằng bấm thật trên trình duyệt (ảnh `evidence/09-doi-gio-van-giu-nhan-tu.png`).
