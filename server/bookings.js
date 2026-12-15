export function cleanName(name) {
  return typeof name === 'string' ? name.normalize('NFC').trim() : '';
}

export function nameKey(name) {
  return cleanName(name).toLowerCase();
}

export function resolveStoredName(db, name) {
  const key = nameKey(name);
  const owners = db.prepare('SELECT owner FROM bookings ORDER BY id ASC').all();
  const match = owners.find((row) => nameKey(row.owner) === key);
  return match ? match.owner : cleanName(name);
}

export const BOOKING_SELECT = `
  SELECT b.id, b.room_id AS roomId, r.name AS roomName, b.owner, b.title,
         b.date, b.start_time AS startTime, b.end_time AS endTime,
         b.transferred_from AS transferredFrom
  FROM bookings b
  JOIN rooms r ON r.id = b.room_id
`;

const pad = (n) => String(n).padStart(2, '0');

function localStamp(now) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function hasStarted(date, startTime, now) {
  return `${date}T${startTime}` <= localStamp(now);
}

export function listBookings(db, owner) {
  const rows = db
    .prepare(`${BOOKING_SELECT} WHERE b.cancelled_at IS NULL ORDER BY b.date ASC, b.start_time ASC`)
    .all();
  if (owner === undefined || owner === null) return rows;
  const key = nameKey(owner);
  return rows.filter((row) => nameKey(row.owner) === key);
}

const fail = (status, error) => ({status, body: {error}});

export function transferBooking(db, id, body, now) {
  const newOwner = cleanName(body?.newOwner);
  if (!newOwner) return fail(400, 'Vui lòng nhập tên đồng nghiệp');

  const existing = db
    .prepare('SELECT id, room_id, owner, title, date, start_time, end_time FROM bookings WHERE id = ? AND cancelled_at IS NULL')
    .get(id);
  if (!existing) return fail(404, 'Không tìm thấy');
  if (!nameKey(body?.currentOwner) || nameKey(body.currentOwner) !== nameKey(existing.owner)) {
    return fail(403, 'Bạn chỉ có thể chuyển lịch của chính mình');
  }
  if (nameKey(newOwner) === nameKey(existing.owner)) return fail(400, 'Không thể chuyển lịch cho chính mình');
  if (hasStarted(existing.date, existing.start_time, now)) return fail(409, 'Lịch đã bắt đầu, không chuyển được');

  const storedName = resolveStoredName(db, newOwner);
  const busy = db
    .prepare('SELECT owner FROM bookings WHERE date = ? AND cancelled_at IS NULL AND start_time < ? AND end_time > ?')
    .all(existing.date, existing.end_time, existing.start_time)
    .some((row) => nameKey(row.owner) === nameKey(storedName));
  if (busy) return fail(409, `${storedName} đã có lịch khác trong giờ này`);

  const stamp = now.toISOString();
  let newId;
  db.exec('BEGIN');
  try {
    const updated = db.prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL').run(stamp, id);
    if (updated.changes === 0) {
      db.exec('ROLLBACK');
      return fail(404, 'Không tìm thấy');
    }
    const inserted = db
      .prepare(`INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, transferred_from, transferred_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(existing.room_id, storedName, existing.title, existing.date, existing.start_time, existing.end_time, existing.owner, stamp);
    newId = Number(inserted.lastInsertRowid);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  const booking = db.prepare(`${BOOKING_SELECT} WHERE b.id = ?`).get(newId);
  return {status: 200, body: {ok: true, booking}};
}
