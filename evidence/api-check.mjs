const base = 'http://localhost:5191';
const call = async (method, path, body, raw) => {
  const res = await fetch(base + path, {method, body: raw ?? (body ? JSON.stringify(body) : undefined)});
  return {status: res.status, body: await res.json()};
};
const show = (label, r) => console.log(label.padEnd(44), r.status, JSON.stringify(r.body));

await call('POST', '/api/bookings', {roomId: 1, owner: 'Nam', title: 'Họp dự án', date: '2026-12-28', startTime: '09:00', endTime: '10:00'});
await call('POST', '/api/bookings', {roomId: 3, owner: 'Nam', title: 'Họp khách', date: '2026-12-28', startTime: '13:00', endTime: '14:00'});
await call('POST', '/api/bookings', {roomId: 2, owner: 'Hà', title: 'Việc của Hà', date: '2026-12-28', startTime: '13:30', endTime: '14:30'});
const nam = (await call('GET', '/api/bookings?owner=Nam')).body;
const A = nam.find((b) => b.title === 'Họp dự án').id;
const B = nam.find((b) => b.title === 'Họp khách').id;

show('TC10 lịch đã qua (id 1)', await call('PATCH', '/api/bookings/1/transfer', {currentOwner: 'Nam', newOwner: 'Lan'}));
show('TC11 không phải chủ (B, currentOwner Hà)', await call('PATCH', `/api/bookings/${B}/transfer`, {currentOwner: 'Hà', newOwner: 'Lan'}));
show('TC11 thân không phải JSON', await call('PATCH', `/api/bookings/${B}/transfer`, null, 'abc'));
show('TC11 id 999', await call('PATCH', '/api/bookings/999/transfer', {currentOwner: 'Nam', newOwner: 'Lan'}));
show('TC7 B cho Hà (Hà bận)', await call('PATCH', `/api/bookings/${B}/transfer`, {currentOwner: 'Nam', newOwner: 'Hà'}));
show('Chuyển A cho HÀ', await call('PATCH', `/api/bookings/${A}/transfer`, {currentOwner: 'Nam', newOwner: 'HÀ'}));
const ha = (await call('GET', '/api/bookings?owner=h%C3%A0')).body;
show('GET owner=hà', {status: 200, body: ha.map((b) => [b.title, b.owner, b.transferredFrom])});
const moved = ha.find((b) => b.title === 'Họp dự án');
show('Đổi giờ lịch nhận được', await call('PATCH', `/api/bookings/${moved.id}/reschedule`, {startTime: '10:00', endTime: '11:00'}));
