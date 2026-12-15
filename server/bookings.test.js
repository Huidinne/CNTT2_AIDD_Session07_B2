import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {applySchema} from './schema.js';
import {nameKey, resolveStoredName} from './bookings.js';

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
