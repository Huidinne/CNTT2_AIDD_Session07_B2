import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {applySchema} from './schema.js';
import {listBookings, nameKey, resolveStoredName, transferBooking} from './bookings.js';

export function makeDb() {
  const db = new DatabaseSync(':memory:');
  applySchema(db);
  const addRoom = db.prepare('INSERT INTO rooms (id, name, capacity) VALUES (?, ?, ?)');
  [[1, 'Phòng Sen', 6], [2, 'Phòng Trúc', 10], [3, 'Phòng Mai', 20]].forEach((room) => addRoom.run(...room));
  return db;
}

export function addBooking(db, {roomId = 1, owner, title = 'Họp', date, startTime, endTime, cancelledAt = null}) {
  const result = db
    .prepare('INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, cancelled_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(roomId, owner, title, date, startTime, endTime, cancelledAt);
  return Number(result.lastInsertRowid);
}

test('applySchema adds transfer columns', () => {
  const db = makeDb();
  applySchema(db);
  const names = db.prepare('PRAGMA table_info(bookings)').all().map((col) => col.name);
  assert.ok(names.includes('transferred_from'));
  assert.ok(names.includes('transferred_at'));
});

test('nameKey treats case, spaces and NFC alike', () => {
  assert.equal(nameKey(' HÀ '), nameKey('Hà'));
  assert.equal(nameKey('Hà'), nameKey('Hà'));
  assert.equal(nameKey(42), '');
});

test('resolveStoredName reuses existing spelling', () => {
  const db = makeDb();
  addBooking(db, {owner: 'Hà', date: '2026-12-20', startTime: '09:00', endTime: '10:00'});
  assert.equal(resolveStoredName(db, 'HÀ'), 'Hà');
  assert.equal(resolveStoredName(db, '  Lan '), 'Lan');
  addBooking(db, {owner: 'HÀ', date: '2026-12-21', startTime: '09:00', endTime: '10:00'});
  assert.equal(resolveStoredName(db, 'hà'), 'Hà');
});

const NOW = new Date(2026, 11, 15, 10, 0);

function setup() {
  const db = makeDb();
  const a = addBooking(db, {roomId: 1, owner: 'Nam', title: 'Họp dự án', date: '2026-12-28', startTime: '09:00', endTime: '10:00'});
  return {db, a};
}

const transfer = (db, id, body) => transferBooking(db, id, body, NOW);

test('transfers and keeps a trace', () => {
  const {db, a} = setup();
  addBooking(db, {roomId: 2, owner: 'Hà', date: '2026-12-20', startTime: '09:00', endTime: '10:00'});
  const result = transfer(db, a, {currentOwner: 'Nam', newOwner: 'HÀ'});
  assert.equal(result.status, 200);
  assert.equal(result.body.booking.owner, 'Hà');
  assert.equal(result.body.booking.transferredFrom, 'Nam');
  assert.ok(db.prepare('SELECT cancelled_at FROM bookings WHERE id = ?').get(a).cancelled_at);
  assert.ok(db.prepare('SELECT transferred_at FROM bookings WHERE id = ?').get(result.body.booking.id).transferred_at);
  assert.equal(listBookings(db, 'Nam').some((b) => b.title === 'Họp dự án'), false);
});

test('rejects empty or non-string recipient', () => {
  const {db, a} = setup();
  for (const newOwner of ['   ', 42, null]) {
    const result = transfer(db, a, {currentOwner: 'Nam', newOwner});
    assert.equal(result.status, 400);
    assert.equal(result.body.error, 'Vui lòng nhập tên đồng nghiệp');
  }
  assert.equal(transfer(db, a, null).status, 400);
});

test('404 for unknown or already transferred', () => {
  const {db, a} = setup();
  assert.equal(transfer(db, 999, {currentOwner: 'Nam', newOwner: 'Lan'}).status, 404);
  assert.equal(transfer(db, a, {currentOwner: 'Nam', newOwner: 'Lan'}).status, 200);
  const again = transfer(db, a, {currentOwner: 'Nam', newOwner: 'Lan'});
  assert.equal(again.status, 404);
  assert.equal(again.body.error, 'Không tìm thấy');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 2);
});

test('403 when not owner or owner missing', () => {
  const {db, a} = setup();
  for (const body of [{currentOwner: 'Hà', newOwner: 'Lan'}, {newOwner: 'Lan'}]) {
    const result = transfer(db, a, body);
    assert.equal(result.status, 403);
    assert.equal(result.body.error, 'Bạn chỉ có thể chuyển lịch của chính mình');
  }
});

test('400 when transferring to self', () => {
  const {db, a} = setup();
  const result = transfer(db, a, {currentOwner: 'Nam', newOwner: ' nam '});
  assert.equal(result.status, 400);
  assert.equal(result.body.error, 'Không thể chuyển lịch cho chính mình');
});

test('409 when already started', () => {
  const {db} = setup();
  const past = addBooking(db, {owner: 'Nam', date: '2026-12-14', startTime: '09:00', endTime: '10:00'});
  const startsNow = addBooking(db, {owner: 'Nam', date: '2026-12-15', startTime: '10:00', endTime: '11:00'});
  for (const id of [past, startsNow]) {
    const result = transfer(db, id, {currentOwner: 'Nam', newOwner: 'Lan'});
    assert.equal(result.status, 409);
    assert.equal(result.body.error, 'Lịch đã bắt đầu, không chuyển được');
  }
});

test('409 when recipient busy, any room', () => {
  const {db, a} = setup();
  addBooking(db, {roomId: 3, owner: 'Hà', date: '2026-12-28', startTime: '09:30', endTime: '10:30'});
  const result = transfer(db, a, {currentOwner: 'Nam', newOwner: 'hà'});
  assert.equal(result.status, 409);
  assert.equal(result.body.error, 'Hà đã có lịch khác trong giờ này');
  assert.equal(listBookings(db, 'Nam').length, 1);
});

test('no clash for cancelled or touching bookings', () => {
  const {db, a} = setup();
  addBooking(db, {roomId: 3, owner: 'Hà', date: '2026-12-28', startTime: '09:00', endTime: '10:00', cancelledAt: '2026-12-01T00:00:00Z'});
  addBooking(db, {roomId: 2, owner: 'Hà', date: '2026-12-28', startTime: '10:00', endTime: '11:00'});
  assert.equal(transfer(db, a, {currentOwner: 'Nam', newOwner: 'Hà'}).status, 200);
});

test('listBookings matches name loosely', () => {
  const db = makeDb();
  addBooking(db, {owner: 'Hà', title: 'Việc của Hà', date: '2026-12-28', startTime: '13:30', endTime: '14:30'});
  assert.deepEqual(listBookings(db, 'hà').map((b) => b.title), ['Việc của Hà']);
  assert.equal(listBookings(db).length, 1);
});
