import {useEffect, useState} from 'react';

const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

function formatDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const weekday = WEEKDAYS[date.getDay()];
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  return `${weekday}, ${dd}/${mm}`;
}

const pad = (n) => String(n).padStart(2, '0');

// Cùng quy tắc với hasStarted() ở server/bookings.js, nhưng đảo nghĩa.
function isUpcoming(booking, now = new Date()) {
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return `${booking.date}T${booking.startTime}` > stamp;
}

export default function MyBookings({onBookRoom}) {
  const [viewer, setViewer] = useState('Nam');
  const [viewerInput, setViewerInput] = useState('Nam');
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmingId, setConfirmingId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [editError, setEditError] = useState('');
  const [transferringId, setTransferringId] = useState(null);
  const [transferName, setTransferName] = useState('');
  const [confirmTransfer, setConfirmTransfer] = useState(false);
  const [transferError, setTransferError] = useState('');
  const [sendingTransfer, setSendingTransfer] = useState(false);

  const closeAll = () => {
    setConfirmingId(null);
    setEditingId(null);
    setEditError('');
    setTransferringId(null);
    setConfirmTransfer(false);
    setTransferError('');
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetch(`/api/bookings?owner=${encodeURIComponent(viewer)}`)
      .then((response) => {
        if (!response.ok) throw new Error('Không tải được danh sách lịch');
        return response.json();
      })
      .then((data) => {
        if (active) {
          setBookings(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [viewer]);

  const changeViewer = (event) => {
    event.preventDefault();
    const name = viewerInput.trim();
    if (!name) return;
    closeAll();
    setNotice('');
    setViewer(name);
  };

  const cancelBooking = async (id) => {
    setCancellingId(id);
    setError('');
    try {
      const response = await fetch(`/api/bookings/${id}/cancel`, {method: 'PATCH'});
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || 'Không thể hủy lịch');
      }
      setBookings((prev) => prev.filter((item) => item.id !== id));
      setConfirmingId(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setCancellingId(null);
    }
  };

  const startEditing = (booking) => {
    closeAll();
    setNotice('');
    setEditingId(booking.id);
    setEditStartTime(booking.startTime);
    setEditEndTime(booking.endTime);
  };

  const saveTimeChange = async (event, id) => {
    event.preventDefault();
    if (!editStartTime || !editEndTime) {
      setEditError('Vui lòng chọn đầy đủ giờ bắt đầu và giờ kết thúc.');
      return;
    }
    if (editEndTime <= editStartTime) {
      setEditError('Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }
    setSavingId(id);
    setEditError('');
    try {
      const response = await fetch(`/api/bookings/${id}/reschedule`, {
        method: 'PATCH',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({startTime: editStartTime, endTime: editEndTime}),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || 'Không thể đổi giờ');
      }
      setBookings((prev) =>
        prev
          .map((item) => (item.id === id ? result.booking : item))
          .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)),
      );
      setEditingId(null);
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSavingId(null);
    }
  };

  const startTransfer = (booking) => {
    closeAll();
    setNotice('');
    setTransferringId(booking.id);
    setTransferName('');
  };

  const askTransfer = (event) => {
    event.preventDefault();
    if (!transferName.trim()) {
      setTransferError('Vui lòng nhập tên đồng nghiệp');
      return;
    }
    setTransferError('');
    setConfirmTransfer(true);
  };

  const sendTransfer = async (booking) => {
    setSendingTransfer(true);
    setTransferError('');
    try {
      const response = await fetch(`/api/bookings/${booking.id}/transfer`, {
        method: 'PATCH',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({currentOwner: viewer, newOwner: transferName.trim()}),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || 'Không thể chuyển lịch');
      }
      setBookings((prev) => prev.filter((item) => item.id !== booking.id));
      closeAll();
      setNotice(`Đã chuyển lịch “${booking.title}” cho ${result.booking.owner}`);
    } catch (err) {
      setConfirmTransfer(false);
      setTransferError(err.message);
    } finally {
      setSendingTransfer(false);
    }
  };

  return (
    <section className="my-bookings">
      <form className="viewer-form" onSubmit={changeViewer}>
        <label>
          Xem lịch của
          <input value={viewerInput} onChange={(event) => setViewerInput(event.target.value)} />
        </label>
        <button type="submit" className="btn-secondary">Xem</button>
      </form>
      {notice && <p className="notice-text">{notice}</p>}
      {error && <p className="error-text">{error}</p>}
      {loading ? (
        <p className="status-text">Đang tải lịch đặt phòng...</p>
      ) : bookings.length === 0 ? (
        <div className="empty-state">
          <p>Bạn chưa có lịch đặt phòng nào.</p>
          <button type="button" className="btn-primary" onClick={onBookRoom}>
            Đặt phòng
          </button>
        </div>
      ) : (
        <div className="booking-list">
          {bookings.map((booking) => {
            const isEditing = editingId === booking.id;
            const isConfirming = confirmingId === booking.id;
            const isTransferring = transferringId === booking.id;

            return (
              <article key={booking.id} className="booking-card">
                <div className="booking-card-main">
                  <div className="booking-info">
                    <h2 className="booking-title">{booking.title}</h2>
                    <p className="booking-room">{booking.roomName}</p>
                    <p className="booking-time">
                      {formatDate(booking.date)} · {booking.startTime}–{booking.endTime}
                    </p>
                    {booking.transferredFrom && (
                      <p className="booking-received">Nhận từ {booking.transferredFrom}</p>
                    )}
                  </div>
                  <div className="booking-actions">
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={cancellingId === booking.id}
                          onClick={() => cancelBooking(booking.id)}
                        >
                          Chắc chắn hủy
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={cancellingId === booking.id}
                          onClick={() => setConfirmingId(null)}
                        >
                          Giữ lại
                        </button>
                      </>
                    ) : (
                      !isEditing &&
                      !isTransferring && (
                        <>
                          <button type="button" className="btn-secondary" onClick={() => startEditing(booking)}>
                            Đổi giờ
                          </button>
                          {isUpcoming(booking) && (
                            <button type="button" className="btn-secondary" onClick={() => startTransfer(booking)}>
                              Chuyển lịch
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                              closeAll();
                              setNotice('');
                              setConfirmingId(booking.id);
                            }}
                          >
                            Hủy lịch
                          </button>
                        </>
                      )
                    )}
                  </div>
                </div>
                {isEditing && (
                  <form className="booking-edit-form" onSubmit={(event) => saveTimeChange(event, booking.id)}>
                    <div className="booking-edit-fields">
                      <label>
                        Từ
                        <input
                          type="time"
                          value={editStartTime}
                          onChange={(event) => setEditStartTime(event.target.value)}
                        />
                      </label>
                      <label>
                        Đến
                        <input
                          type="time"
                          value={editEndTime}
                          onChange={(event) => setEditEndTime(event.target.value)}
                        />
                      </label>
                    </div>
                    {editError && <p className="booking-edit-error">{editError}</p>}
                    <div className="booking-edit-actions">
                      <button type="submit" className="btn-primary" disabled={savingId === booking.id}>
                        Lưu giờ
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={savingId === booking.id}
                        onClick={closeAll}
                      >
                        Đóng
                      </button>
                    </div>
                  </form>
                )}
                {isTransferring &&
                  (confirmTransfer ? (
                    <div className="booking-transfer-form">
                      <p>
                        Chuyển lịch “{booking.title}” cho {transferName.trim()}?
                      </p>
                      <div className="booking-edit-actions">
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={sendingTransfer}
                          onClick={() => sendTransfer(booking)}
                        >
                          Chắc chắn chuyển
                        </button>
                        <button type="button" className="btn-secondary" disabled={sendingTransfer} onClick={closeAll}>
                          Giữ lại
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form className="booking-transfer-form" onSubmit={askTransfer}>
                      <label>
                        Chuyển cho
                        <input value={transferName} onChange={(event) => setTransferName(event.target.value)} />
                      </label>
                      {transferError && <p className="booking-edit-error">{transferError}</p>}
                      <div className="booking-edit-actions">
                        <button type="submit" className="btn-primary">
                          Chuyển
                        </button>
                        <button type="button" className="btn-secondary" onClick={closeAll}>
                          Đóng
                        </button>
                      </div>
                    </form>
                  ))}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
