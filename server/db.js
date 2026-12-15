import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {applySchema} from './schema.js';

export const db = new DatabaseSync(fileURLToPath(new URL('./data.db', import.meta.url)));

applySchema(db);

if (db.prepare('SELECT COUNT(*) AS total FROM rooms').get().total === 0) {
  const addRoom = db.prepare('INSERT INTO rooms (id, name, capacity) VALUES (?, ?, ?)');
  [[1, 'Phòng Sen', 6], [2, 'Phòng Trúc', 10], [3, 'Phòng Mai', 20]].forEach((room) => addRoom.run(...room));
  const addBooking = db.prepare('INSERT INTO bookings (room_id, owner, title, date, start_time, end_time) VALUES (?, ?, ?, ?, ?, ?)');
  addBooking.run(1, 'Nam', 'Họp nhóm tuần', '2026-12-14', '09:00', '10:00');
  addBooking.run(3, 'Nam', 'Demo cho khách', '2026-12-15', '14:00', '15:30');
  addBooking.run(2, 'Hà', 'Phỏng vấn', '2026-12-14', '13:30', '14:30');
}
