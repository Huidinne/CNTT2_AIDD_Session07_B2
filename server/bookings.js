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
