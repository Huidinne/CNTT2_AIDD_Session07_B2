# Chuyển lịch cho đồng nghiệp — Plan

> **Cho agent thực hiện:** làm lần lượt từng task, kiểm xong task này mới sang task sau. Mỗi task kết thúc bằng một commit. Các bước dùng ô `- [ ]` để đánh dấu.

**Mục tiêu:** Người đặt chuyển một lịch chưa bắt đầu sang tên đồng nghiệp. Thẻ của người nhận hiện "Nhận từ …".

**Kiến trúc:**
- Logic nghiệp vụ tách ra `server/bookings.js` (hàm thuần, nhận `db` và `now`) để kiểm tự động bằng `node:test` trên SQLite trong bộ nhớ.
- Lược đồ tách ra `server/schema.js` để `db.js` và bài kiểm dùng chung.
- `server/index.js` chỉ nối route vào các hàm đó.
- Giao diện sửa trong `src/MyBookings.jsx`.

**Công nghệ:** Node ≥ 22.13 (`node:sqlite`, `node:test`), React 19, Vite 7. Không thêm thư viện.

**Spec:** `docs/specs/transfer-booking.md` (bản 2)

## Ràng buộc chung
- Chữ giao diện và lời báo bằng tiếng Việt, đúng nguyên văn trong spec. Tên biến, hàm, file bằng tiếng Anh.
- Ngày hiện dạng `Thứ Hai, 28/12`. API và DB giữ `YYYY-MM-DD`, giờ `HH:MM`.
- Không xóa dòng lịch. Chuyển và đổi giờ đều theo cách hủy dòng cũ (`cancelled_at`), thêm dòng mới.
- Nút chính màu `#b3121b`, bo góc 8px. Trình bày bằng thẻ, không dùng bảng.
- So tên bằng JavaScript (NFC + trim + `toLowerCase()`), **không** so bằng `lower()` của SQLite. Đã thử: `lower('HÀ')` cho ra `hÀ`.
- `package.json` chỉ được thêm script `test`, không thêm phụ thuộc.

## Chỗ dễ sai (Review Focus)
1. `newOwner` không phải chuỗi (số, `null`) hoặc chỉ toàn khoảng trắng: phải trả 400 "Vui lòng nhập tên đồng nghiệp", không được văng lỗi 500. Test ở Task 2.
2. Hai lần chuyển cùng một lịch liên tiếp (bấm đúp): lần hai trả 404 và không sinh dòng thứ ba. Test ở Task 2.
3. Lịch **đã hủy** của người nhận chồng giờ thì **không** chặn. Test ở Task 2.
4. Hai lịch chỉ chạm nhau ở mép giờ (13:00 kết thúc, 13:00 bắt đầu) không tính là trùng. Test ở Task 2.
5. Thiếu `currentOwner`: trả 403, không được coi là "ai cũng chuyển được". Test ở Task 2.

---

### Task 1: Lược đồ và hàm so tên

**Files:**
- Tạo: `server/schema.js`, `server/bookings.js`, `server/bookings.test.js`
- Sửa: `server/db.js` (gọi `applySchema`, giữ nguyên dữ liệu mẫu), `package.json` (thêm `"test": "node --test server/"`)

**Interfaces:**
- Tạo ra:
  - `applySchema(db: DatabaseSync): void`: tạo bảng `rooms`, `bookings`. Thêm cột `cancelled_at`, `transferred_from`, `transferred_at` nếu thiếu (cách `PRAGMA table_info` như `db.js` đang làm).
  - `cleanName(name: unknown): string`: chuỗi thì trả `name.normalize('NFC').trim()`, còn lại trả `''`.
  - `nameKey(name: unknown): string`: `cleanName(name).toLowerCase()`.
  - `resolveStoredName(db, name: string): string`: `owner` đã có trong `bookings` (kể cả dòng đã hủy) có `nameKey` trùng thì trả đúng cách viết đó. Có nhiều cách viết thì lấy cách của dòng có `id` nhỏ nhất, tức cách viết xuất hiện đầu tiên *(bản 2)*. Không có thì trả `cleanName(name)`.
- Bài kiểm có helper `makeDb()`: tạo `DatabaseSync(':memory:')`, chạy `applySchema`, thêm 3 phòng id 1–3. Helper `addBooking(db, {roomId, owner, title, date, startTime, endTime, cancelledAt?}) → id`.

- [ ] **Bước 1: Viết test (chưa có code nên phải đỏ)**
  - `applySchema adds transfer columns`: `PRAGMA table_info(bookings)` có `transferred_from` và `transferred_at`. Chạy `applySchema` hai lần không lỗi.
  - `nameKey treats case, spaces and NFC alike`: `nameKey(' HÀ ') === nameKey('Hà')`. `nameKey('Hà') === nameKey('Hà')`. `nameKey(42) === ''`.
  - `resolveStoredName reuses existing spelling`: có lịch owner `Hà` thì `resolveStoredName(db,'HÀ') === 'Hà'`. `resolveStoredName(db,'  Lan ') === 'Lan'`. Thêm dòng sau với owner `HÀ` thì vẫn ra `'Hà'` *(bản 2)*.
- [ ] **Bước 2:** `npm test`: FAIL (không import được `./schema.js`, `./bookings.js`).
- [ ] **Bước 3:** Viết `schema.js`, ba hàm tên trong `bookings.js`. Sửa `db.js` cho gọi `applySchema(db)` trước phần dữ liệu mẫu.
- [ ] **Bước 4:** `npm test`: PASS. Chạy `npm run server` với `data.db` **cũ** (đã có từ trước): khởi động được, `npm run show:bookings` vẫn ra dữ liệu cũ.
- [ ] **Bước 5:** Commit `feat(server): lược đồ chuyển lịch + hàm so tên`.

### Task 2: `transferBooking` và `listBookings`

**Files:** Sửa `server/bookings.js`, `server/bookings.test.js`

**Interfaces:**
- Dùng: `cleanName`, `nameKey`, `resolveStoredName` (Task 1).
- Tạo ra:
  - `BOOKING_SELECT: string`: như trong `index.js` hiện tại, thêm `b.transferred_from AS transferredFrom`.
  - `hasStarted(date: string, startTime: string, now: Date): boolean`: `` `${date}T${startTime}` <= `` giờ địa phương của `now` dạng `YYYY-MM-DDTHH:MM`.
  - `listBookings(db, owner?: string): Booking[]`: các lịch chưa hủy, sắp theo ngày rồi giờ. Có `owner` thì lọc bằng `nameKey`.
  - `transferBooking(db, id: number, body: unknown, now: Date): {status: number, body: object}`: kiểm theo **đúng thứ tự** bảng ở mục Hành vi 4 của spec, với lời báo nguyên văn. Phần "thân không phải JSON" do route xử lý, ở đây coi `body` đã là object hoặc `null`. Thành công thì chạy trong `BEGIN/COMMIT` (lỗi thì `ROLLBACK`), trả `{status: 200, body: {ok: true, booking}}` với `booking` lấy bằng `BOOKING_SELECT`.
  - Kiểm trùng giờ của người nhận: lấy các lịch chưa hủy **cùng ngày** có `start_time < end AND end_time > start`, rồi lọc bằng `nameKey(owner) === nameKey(newOwner)`.

- [ ] **Bước 1: Viết test.** `now = new Date(2026, 11, 15, 10, 0)`. Lịch Nam id A: 28/12 09:00–10:00.
  - `transfers and keeps a trace`: chuyển A cho `'HÀ'` khi đã có lịch của `Hà` ở ngày khác → status 200, `body.booking.owner === 'Hà'`, `transferredFrom === 'Nam'`. Dòng A có `cancelled_at`. `listBookings(db,'Nam')` không còn A.
  - `rejects empty or non-string recipient`: `newOwner` là `'   '`, `42`, `null` → 400 "Vui lòng nhập tên đồng nghiệp".
  - `404 for unknown or already transferred`: id 999 → 404. Chuyển A hai lần → lần hai 404, bảng chỉ có 2 dòng liên quan.
  - `403 when not owner or owner missing`: luôn gửi kèm `newOwner: 'Lan'`. Nếu thiếu, bước kiểm 400 đứng trước sẽ chặn và test không bao giờ chạm tới 403 *(bản 2)*. `currentOwner` là `'Hà'` hoặc không có → 403 "Bạn chỉ có thể chuyển lịch của chính mình".
  - `400 when transferring to self`: `newOwner ' nam '` → 400 "Không thể chuyển lịch cho chính mình".
  - `409 when already started`: lịch 14/12 → 409 "Lịch đã bắt đầu, không chuyển được". Lịch 15/12 10:00 (đúng bằng `now`) cũng 409.
  - `409 when recipient busy, any room`: Hà có lịch 28/12 09:30–10:30 ở phòng khác → 409 "Hà đã có lịch khác trong giờ này".
  - `no clash for cancelled or touching bookings`: lịch đã hủy của Hà chồng giờ, và lịch 10:00–11:00 của Hà (chạm mép) → đều chuyển được (200).
  - `listBookings matches name loosely`: `listBookings(db,'hà')` thấy lịch của `Hà`.
- [ ] **Bước 2:** `npm test`: các test mới FAIL.
- [ ] **Bước 3:** Viết các hàm.
- [ ] **Bước 4:** `npm test`: PASS hết, kể cả test của Task 1.
- [ ] **Bước 5:** Commit `feat(server): transferBooking + listBookings`.

### Task 3: Nối API

**Files:** Sửa `server/index.js`

**Interfaces:**
- Dùng: `BOOKING_SELECT`, `listBookings`, `transferBooking` (Task 2).
- Tạo ra:
  - `PATCH /api/bookings/:id/transfer`: thân lỗi JSON thì 400 "Thông tin chưa hợp lệ", còn lại `send(response, r.status, r.body)` với `r = transferBooking(db, id, body, new Date())`.
  - `GET /api/bookings?owner=` dùng `listBookings`. Mỗi lịch có thêm `transferredFrom`.
  - Đổi giờ: câu `INSERT` chép thêm `transferred_from`, `transferred_at` của dòng cũ.

- [ ] **Bước 1:** Sửa ba chỗ trên. Bỏ `BOOKING_SELECT` cũ trong `index.js`, import từ `bookings.js`.
- [ ] **Bước 2:** `npm test` vẫn PASS. Xóa `data.db`, chạy server, gọi bằng `fetch`/`curl`:
  - tiêu chí 10, 11 của spec (409, 403, 400, 404);
  - chuyển một lịch 28/12 cho "Hà" → 200;
  - `GET /api/bookings?owner=hà` có lịch đó với `transferredFrom: "Nam"`;
  - đổi giờ lịch đó → lịch mới vẫn có `transferredFrom: "Nam"`.
- [ ] **Bước 3:** Commit `feat(api): route chuyển lịch, lọc tên, giữ dấu vết khi đổi giờ`.

### Task 4: Giao diện "Lịch của tôi"

**Files:** Sửa `src/MyBookings.jsx`, `src/styles.css`

**Interfaces:**
- Dùng: API của Task 3.
- State mới: `viewer` (mặc định `'Nam'`), `viewerInput`, `transferringId`, `transferName`, `confirmTransfer` (bool), `transferError`, `notice`.
- Hàm mới trong `MyBookings.jsx`: `isUpcoming(booking, now = new Date()): boolean`, cùng quy tắc với `hasStarted` của máy chủ nhưng đảo nghĩa. Giao diện không import được code máy chủ nên phải viết riêng *(bản 2)*.

- [ ] **Bước 1:** Thêm ô "Xem lịch của" cùng nút "Xem". Tải danh sách theo `viewer` (thay chuỗi `owner=Nam` đang gắn cứng, nhớ `encodeURIComponent`). Ô trống thì bấm "Xem" không làm gì, giữ người đang xem *(bản 2)*. Đổi người xem thì đóng mọi thao tác đang mở.
- [ ] **Bước 2:** Thẻ có `transferredFrom` thì hiện dòng "Nhận từ {transferredFrom}".
- [ ] **Bước 3:** Nút "Chuyển lịch" chỉ hiện khi `isUpcoming(booking)`. Mở form "Chuyển cho" với nút "Chuyển" và "Đóng". Ô trống thì báo lỗi tại chỗ. Bấm "Chuyển" thì hiện câu hỏi xác nhận với "Chắc chắn chuyển" và "Giữ lại". Gửi `{currentOwner: viewer, newOwner}`. Thành công thì bỏ thẻ, hiện `notice` dùng `result.booking.owner`. Lỗi thì hiện `result.error` dưới form.
- [ ] **Bước 4:** Mỗi lúc chỉ mở một thao tác: mở "Chuyển lịch" thì đóng đổi giờ và hủy, và ngược lại.
- [ ] **Bước 5:** CSS cho `.booking-transfer-form`, `.booking-received`, `.notice-text`, dùng lại `.btn-primary`, `.btn-secondary`.
- [ ] **Bước 6:** `npm run build`: thành công. Chạy `npm run server` + `npm run dev`, bấm tiêu chí 1–9 và 13 của spec trên trình duyệt.
- [ ] **Bước 7:** Commit `feat(ui): chuyển lịch, xem lịch của người khác, nhãn Nhận từ`.

### Task 5: Nghiệm thu

**Files:** Tạo `docs/acceptance.md`

- [ ] **Bước 1:** Xóa `data.db`, làm phần Chuẩn bị của spec. Chạy lần lượt 13 tiêu chí, ghi bảng "Tiêu chí / Đã bấm gì / Kết quả / Chỗ lệch và cách xử lý".
- [ ] **Bước 2:** Có lệch thì sửa ở task tương ứng, chạy lại `npm test` và tiêu chí đó, rồi ghi vào bảng.
- [ ] **Bước 3:** Commit `docs: bảng nghiệm thu`.
