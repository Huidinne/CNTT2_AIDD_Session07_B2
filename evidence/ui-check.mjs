// Bấm thử theo tiêu chí nghiệm thu trong docs/specs/transfer-booking.md
import {chromium} from 'playwright-core';
import {DatabaseSync} from 'node:sqlite';

const [, , projectDir, evidenceDir] = process.argv;
const results = [];
const check = (tc, ok, detail) => {
  results.push({tc, ok, detail});
  console.log(`${ok ? 'PASS' : 'FAIL'} ${tc}: ${detail}`);
};

const browser = await chromium.launch({channel: 'msedge', headless: true});
const page = await browser.newPage({viewport: {width: 1100, height: 900}});
await page.goto('http://localhost:5190');
const shot = (name) => page.screenshot({path: `${evidenceDir}/${name}.png`, fullPage: true});
const nav = (label) => page.locator('nav').getByRole('button', {name: label}).click();
const card = (title) => page.locator('article.booking-card', {hasText: title});

// Chuẩn bị: đặt A, B, C bằng form
await nav('Đặt phòng');
const form = page.locator('form');
for (const [room, title, start, end] of [
  ['1', 'Họp dự án', '09:00', '10:00'],
  ['3', 'Họp khách', '13:00', '14:00'],
  ['2', 'Review', '15:00', '16:00'],
]) {
  await form.locator('select').selectOption(room);
  const inputs = form.locator('input');
  await inputs.nth(0).fill(title);
  await inputs.nth(1).fill('2026-12-28');
  await inputs.nth(2).fill(start);
  await inputs.nth(3).fill(end);
  await form.getByRole('button', {name: 'Đặt phòng'}).click();
  await page.getByText('Đã đặt phòng').waitFor();
  check('Chuẩn bị', true, `đặt "${title}" qua form → "Đã đặt phòng"`);
}
await fetch('http://localhost:5191/api/bookings', {
  method: 'POST',
  body: JSON.stringify({roomId: 2, owner: 'Hà', title: 'Việc của Hà', date: '2026-12-28', startTime: '13:30', endTime: '14:30'}),
});

await nav('Lịch của tôi');
await card('Họp dự án').waitFor();
await shot('04-lich-cua-nam');
// TC1
const hasTransfer = async (title) => (await card(title).getByRole('button', {name: 'Chuyển lịch'}).count()) > 0;
check('TC1', (await hasTransfer('Họp dự án')) && (await hasTransfer('Họp khách')) && (await hasTransfer('Review')) && !(await hasTransfer('Họp nhóm tuần')),
  'A, B, C có "Chuyển lịch"; "Họp nhóm tuần" không có');

// TC2
await card('Họp dự án').getByRole('button', {name: 'Chuyển lịch'}).click();
await card('Họp dự án').getByRole('button', {name: 'Chuyển', exact: true}).click();
check('TC2', await card('Họp dự án').getByText('Vui lòng nhập tên đồng nghiệp').isVisible(), 'ô trống → "Vui lòng nhập tên đồng nghiệp"');

// TC3
await card('Họp dự án').getByLabel('Chuyển cho').fill('Hà');
await card('Họp dự án').getByRole('button', {name: 'Chuyển', exact: true}).click();
const confirmText = await card('Họp dự án').getByText('Chuyển lịch “Họp dự án” cho Hà?').isVisible();
await shot('05-hoi-xac-nhan-chuyen');
await card('Họp dự án').getByRole('button', {name: 'Giữ lại'}).click();
check('TC3', confirmText && (await card('Họp dự án').count()) === 1, 'hiện câu hỏi xác nhận; "Giữ lại" → A vẫn còn');

// TC4
const transferVia = async (title, name) => {
  await card(title).getByRole('button', {name: 'Chuyển lịch'}).click();
  await card(title).getByLabel('Chuyển cho').fill(name);
  await card(title).getByRole('button', {name: 'Chuyển', exact: true}).click();
  await card(title).getByRole('button', {name: 'Chắc chắn chuyển'}).click();
  await page.waitForTimeout(300);
};
await transferVia('Họp dự án', 'Hà');
const notice4 = await page.getByText('Đã chuyển lịch “Họp dự án” cho Hà').isVisible();
await shot('06-da-chuyen');
const db = new DatabaseSync(`${projectDir}/server/data.db`, {readOnly: true});
const rows = db.prepare("SELECT owner, cancelled_at, transferred_from FROM bookings WHERE title = 'Họp dự án' ORDER BY id").all();
check('TC4', notice4 && (await card('Họp dự án').count()) === 0 && rows[0].cancelled_at && rows[1].owner === 'Hà' && rows[1].transferred_from === 'Nam',
  `thẻ biến mất + thông báo; DB: ${JSON.stringify(rows)}`);

// TC6
await transferVia('Review', ' NAM ');
check('TC6', await card('Review').getByText('Không thể chuyển lịch cho chính mình').isVisible(), '" NAM " → "Không thể chuyển lịch cho chính mình"');
await card('Review').getByRole('button', {name: 'Đóng'}).click();

// TC7
await transferVia('Họp khách', 'Hà');
check('TC7', await card('Họp khách').getByText('Hà đã có lịch khác trong giờ này').isVisible(), 'B cho Hà → "Hà đã có lịch khác trong giờ này", B vẫn ở lịch Nam');
await shot('07-loi-trung-gio');
await card('Họp khách').getByRole('button', {name: 'Đóng'}).click();

// TC8
await transferVia('Review', 'HÀ');
const owner8 = db.prepare("SELECT owner FROM bookings WHERE title = 'Review' AND cancelled_at IS NULL").get().owner;
check('TC8', (await page.getByText('Đã chuyển lịch “Review” cho Hà').isVisible()) && owner8 === 'Hà', `gõ "HÀ" → lưu owner "${owner8}"`);

// TC5
const viewAs = async (name) => {
  await page.getByLabel('Xem lịch của').fill(name);
  await page.getByRole('button', {name: 'Xem', exact: true}).click();
  await page.waitForTimeout(400);
};
await viewAs('hà');
check('TC5', (await card('Họp dự án').getByText('Nhận từ Nam').isVisible()) && (await card('Việc của Hà').count()) === 1,
  'xem lịch "hà": "Họp dự án" có "Nhận từ Nam", có "Việc của Hà"');
await shot('08-lich-cua-ha-nhan-tu-nam');

// TC9
await transferVia('Họp dự án', 'Lan');
await viewAs('Lan');
check('TC9', await card('Họp dự án').getByText('Nhận từ Hà').isVisible(), 'Hà chuyển tiếp cho Lan; lịch Lan hiện "Nhận từ Hà"');

// TC13 + một phần TC12 (đổi giờ)
await card('Họp dự án').getByRole('button', {name: 'Đổi giờ'}).click();
const times = card('Họp dự án').locator('input[type=time]');
await times.nth(0).fill('10:00');
await times.nth(1).fill('11:00');
await card('Họp dự án').getByRole('button', {name: 'Lưu giờ'}).click();
await page.waitForTimeout(400);
check('TC13', (await card('Họp dự án').getByText('10:00–11:00').isVisible()) && (await card('Họp dự án').getByText('Nhận từ Hà').isVisible()),
  'đổi giờ sang 10:00–11:00, vẫn "Nhận từ Hà"');
await shot('09-doi-gio-van-giu-nhan-tu');

// TC12 (hủy có xác nhận)
await viewAs('Nam');
await card('Họp khách').getByRole('button', {name: 'Hủy lịch'}).click();
const askCancel = await card('Họp khách').getByRole('button', {name: 'Chắc chắn hủy'}).isVisible();
await card('Họp khách').getByRole('button', {name: 'Chắc chắn hủy'}).click();
await page.waitForTimeout(300);
check('TC12', askCancel && (await card('Họp khách').count()) === 0, 'hủy hỏi xác nhận rồi mới hủy; đổi giờ (TC13) và đặt mới (Chuẩn bị) chạy');

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} PASS`);
process.exit(failed ? 1 : 0);
