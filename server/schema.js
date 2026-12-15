export function applySchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS rooms (id INTEGER PRIMARY KEY, name TEXT NOT NULL, capacity INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY, room_id INTEGER NOT NULL REFERENCES rooms(id), owner TEXT NOT NULL,
      title TEXT NOT NULL, date TEXT NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL,
      cancelled_at TEXT
    );
  `);
  const columns = db.prepare('PRAGMA table_info(bookings)').all().map((col) => col.name);
  for (const name of ['cancelled_at', 'transferred_from', 'transferred_at']) {
    if (!columns.includes(name)) db.exec(`ALTER TABLE bookings ADD COLUMN ${name} TEXT`);
  }
}
