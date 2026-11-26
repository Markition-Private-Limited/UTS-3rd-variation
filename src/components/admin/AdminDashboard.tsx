'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { logoutAction } from '@/app/admin/login/actions';

// ── Types ─────────────────────────────────────────────────────────────────

type BookingRow = {
  ref: string;
  serviceType: string;
  vehicleName: string;
  vehicleTier: string;
  pickup: string;
  dropoff: string;
  date: string;
  time: string;
  passengerName: string;
  passengerEmail: string;
  status: string;
  payment_status: string;
  price: number;
  currency: string;
  createdAt: string;
};

type BookingDetail = BookingRow & {
  passengerPhone: string;
  passengerCount: number;
  luggageCount: number;
  notes: string;
  flightNumber: string;
  durationHours: number | null;
  transaction_reference: string;
  priceBreakdown: Record<string, unknown>;
};

type Stats = {
  todayCount: number;
  weekCount: number;
  awaitingCount: number;
};

type EmailLogEntry = {
  _id: string;
  bookingRef: string;
  type: string;
  to: string;
  subject: string;
  body: string;
  createdAt: string;
};

// ── Helpers ───────────────────────────────────────────────────────────────

const STATUS_COLOR: Record<string, string> = {
  Pending:   'bg-amber-900/30 text-amber-300 border border-amber-700/40',
  Confirmed: 'bg-emerald-900/30 text-emerald-300 border border-emerald-700/40',
  Completed: 'bg-blue-900/30 text-blue-300 border border-blue-700/40',
  Cancelled: 'bg-red-900/30 text-red-300 border border-red-700/40',
  Paid:      'bg-emerald-900/30 text-emerald-300 border border-emerald-700/40',
  Failed:    'bg-red-900/30 text-red-300 border border-red-700/40',
};

function StatusBadge({ label }: { label: string }) {
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide ${STATUS_COLOR[label] ?? 'bg-neutral-800 text-neutral-400'}`}>
      {label}
    </span>
  );
}

function fmt(price: number, currency: string) {
  return `${currency === 'GBP' ? '£' : currency}${price.toFixed(2)}`;
}

// ── Booking Detail Panel ──────────────────────────────────────────────────

function BookingDetailPanel({
  bookingRef,
  onClose,
  onStatusChanged,
}: {
  bookingRef: string;
  onClose: () => void;
  onStatusChanged: () => void;
}) {
  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [emailLogs, setEmailLogs] = useState<EmailLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');
  const [statusError, setStatusError] = useState('');

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetch(`/api/admin/bookings/${bookingRef}`).then(r => r.json()),
      fetch(`/api/admin/email-log?bookingRef=${bookingRef}`).then(r => r.json()),
    ]).then(([bData, eData]) => {
      setBooking(bData);
      setEmailLogs(eData.logs ?? []);
    }).catch(() => setError('Failed to load booking.'))
      .finally(() => setLoading(false));
  }, [bookingRef]);

  const changeStatus = async (newStatus: 'Confirmed' | 'Completed' | 'Cancelled') => {
    setUpdating(true);
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/bookings/${bookingRef}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusError(data.error ?? 'Status change failed.');
        return;
      }
      setBooking(b => b ? { ...b, status: data.status } : b);
      onStatusChanged();
    } catch {
      setStatusError('Network error. Please try again.');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-xl bg-neutral-900 border-l border-neutral-800 h-full overflow-y-auto flex flex-col">
        {/* Header */}
        <div className="sticky top-0 bg-neutral-900 border-b border-neutral-800 px-6 py-4 flex items-center justify-between z-10">
          <div>
            <p className="text-xs text-neutral-500 tracking-widest uppercase">Booking Detail</p>
            <p className="text-white font-mono font-bold text-sm">{bookingRef}</p>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-white transition-colors p-1.5 rounded-lg hover:bg-white/5">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12" strokeLinecap="round"/></svg>
          </button>
        </div>

        {loading && (
          <div className="flex-1 flex items-center justify-center text-neutral-500 text-sm">Loading…</div>
        )}
        {error && (
          <div className="flex-1 flex items-center justify-center text-red-400 text-sm">{error}</div>
        )}

        {booking && (
          <div className="flex-1 px-6 py-5 space-y-6">
            {/* Status row */}
            <div className="flex items-center gap-3">
              <StatusBadge label={booking.status} />
              <StatusBadge label={booking.payment_status} />
              {booking.transaction_reference && (
                <span className="text-[10px] text-neutral-500 font-mono">{booking.transaction_reference}</span>
              )}
            </div>

            {/* Journey */}
            <Section title="Journey">
              <Row label="Service" value={booking.serviceType} />
              <Row label="Vehicle" value={`${booking.vehicleName} (${booking.vehicleTier})`} />
              <Row label="Pickup" value={booking.pickup} />
              <Row label="Dropoff" value={booking.dropoff} />
              <Row label="Date" value={`${booking.date} at ${booking.time}`} />
              {booking.flightNumber && <Row label="Flight" value={booking.flightNumber} />}
              {booking.durationHours && <Row label="Duration" value={`${booking.durationHours} hrs`} />}
            </Section>

            {/* Passenger */}
            <Section title="Passenger">
              <Row label="Name" value={booking.passengerName} />
              <Row label="Email" value={booking.passengerEmail} />
              <Row label="Phone" value={booking.passengerPhone} />
              <Row label="Passengers" value={String(booking.passengerCount)} />
              <Row label="Luggage" value={String(booking.luggageCount)} />
              {booking.notes && <Row label="Notes" value={booking.notes} />}
            </Section>

            {/* Pricing */}
            <Section title="Pricing">
              <Row label="Total" value={fmt(booking.price, booking.currency)} />
              <Row label="Payment" value={booking.payment_status} />
              {booking.transaction_reference && <Row label="Txn ref" value={booking.transaction_reference} />}
            </Section>

            {/* Status change — Pending and Confirmed bookings */}
            {(booking.status === 'Pending' || booking.status === 'Confirmed') && (
              <Section title="Change Status">
                {statusError && (
                  <p className="text-red-400 text-xs mb-3">{statusError}</p>
                )}
                <div className="flex gap-3">
                  {booking.status === 'Pending' && (
                    <button
                      disabled={updating}
                      onClick={() => changeStatus('Confirmed')}
                      className="flex-1 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold tracking-wide transition-colors disabled:opacity-50"
                    >
                      Confirm Booking
                    </button>
                  )}
                  {booking.status === 'Confirmed' && (
                    <button
                      disabled={updating}
                      onClick={() => changeStatus('Completed')}
                      className="flex-1 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold tracking-wide transition-colors disabled:opacity-50"
                    >
                      Mark Completed
                    </button>
                  )}
                  <button
                    disabled={updating}
                    onClick={() => changeStatus('Cancelled')}
                    className="flex-1 py-2.5 rounded-lg bg-red-900/60 hover:bg-red-700 text-red-200 text-xs font-semibold tracking-wide transition-colors disabled:opacity-50 border border-red-700/40"
                  >
                    Cancel Booking
                  </button>
                </div>
              </Section>
            )}

            {/* Email log */}
            <Section title={`Email Log (${emailLogs.length})`}>
              {emailLogs.length === 0 ? (
                <p className="text-neutral-500 text-xs">No emails logged yet.</p>
              ) : (
                <div className="space-y-2">
                  {emailLogs.map(log => (
                    <div key={log._id} className="bg-neutral-800 rounded-lg px-3 py-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{log.subject}</span>
                        <span className="text-neutral-500 shrink-0">{new Date(log.createdAt).toLocaleTimeString()}</span>
                      </div>
                      <p className="text-neutral-400">To: {log.to}</p>
                      <p className="text-neutral-500 uppercase tracking-wide text-[10px]">{log.type}</p>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          </div>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] font-semibold tracking-[0.2em] uppercase text-neutral-500 mb-2.5">{title}</p>
      <div className="bg-neutral-800/50 rounded-xl divide-y divide-neutral-700/50">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-3.5 py-2.5 flex items-start justify-between gap-4">
      <span className="text-xs text-neutral-500 shrink-0">{label}</span>
      <span className="text-xs text-neutral-100 text-right break-words max-w-[65%]">{value}</span>
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────

export function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [dbStatus, setDbStatus] = useState<'ok' | 'error' | null>(null);

  // Filters
  const [filterDate, setFilterDate] = useState('');
  const [filterCustomer, setFilterCustomer] = useState('');
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const LIMIT = 20;

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/stats');
      if (res.ok) setStats(await res.json());
    } catch { /* silent */ }
  }, []);

  const fetchBookings = useCallback(async (p = 1, date = filterDate, customer = filterCustomer) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(p), limit: String(LIMIT) });
      if (date)     qs.set('date', date);
      if (customer) qs.set('customer', customer);
      const res = await fetch(`/api/admin/bookings?${qs}`);
      if (res.ok) {
        const data = await res.json();
        setBookings(data.bookings);
        setTotal(data.total);
      }
    } catch { /* silent */ } finally {
      setLoading(false);
    }
  }, [filterDate, filterCustomer]);

  // Initial load + DB health check
  useEffect(() => {
    fetchStats();
    fetchBookings(1);
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setDbStatus(d.db?.connected ? 'ok' : 'error'))
      .catch(() => setDbStatus('error'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilterChange = (date: string, customer: string) => {
    setFilterDate(date);
    setFilterCustomer(customer);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setPage(1);
      fetchBookings(1, date, customer);
    }, 400);
  };

  const handlePageChange = (p: number) => {
    setPage(p);
    fetchBookings(p);
  };

  const handleStatusChanged = () => {
    fetchStats();
    fetchBookings(page);
  };

  const totalPages = Math.ceil(total / LIMIT);

  return (
    <div className="min-h-screen bg-neutral-950 flex flex-col">
      {dbStatus === 'error' && (
        <div className="bg-red-950 border-b border-red-800 px-6 py-2.5 flex items-center gap-3">
          <span className="inline-block w-2 h-2 rounded-full bg-red-500 shrink-0 animate-pulse" />
          <p className="text-xs text-red-300 font-medium">
            <span className="font-bold text-red-200">Database unreachable.</span>{' '}
            The site is running on static seed data — bookings, pricing and admin actions will not work. Check your MongoDB Atlas network access list.
          </p>
        </div>
      )}
      {/* Top bar */}
      <header className="border-b border-neutral-800 px-6 py-4 flex items-center justify-between shrink-0">
        <div>
          <p className="text-[10px] tracking-[0.25em] uppercase text-neutral-500">United Travel Services</p>
          <h1 className="text-sm font-light text-white mt-0.5">Admin Dashboard</h1>
        </div>
        <form action={logoutAction}>
          <button type="submit" className="text-xs tracking-widest uppercase text-neutral-400 hover:text-white transition-colors">
            Sign Out
          </button>
        </form>
      </header>

      <main className="flex-1 px-6 py-6 space-y-6 overflow-x-hidden">
        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-3 gap-4">
            <StatCard label="Today's Bookings" value={stats.todayCount} />
            <StatCard label="This Week" value={stats.weekCount} />
            <StatCard label="Awaiting Action" value={stats.awaitingCount} accent={stats.awaitingCount > 0} />
          </div>
        )}

        {/* Filters */}
        <div className="flex gap-3 flex-wrap">
          <input
            type="date"
            value={filterDate}
            onChange={e => handleFilterChange(e.target.value, filterCustomer)}
            className="bg-neutral-800 border border-neutral-700 text-white text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-neutral-500"
          />
          <input
            type="text"
            placeholder="Search by customer name…"
            value={filterCustomer}
            onChange={e => handleFilterChange(filterDate, e.target.value)}
            className="bg-neutral-800 border border-neutral-700 text-white text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-neutral-500 w-56 placeholder-neutral-500"
          />
          {(filterDate || filterCustomer) && (
            <button
              onClick={() => handleFilterChange('', '')}
              className="text-xs text-neutral-400 hover:text-white transition-colors px-2"
            >
              Clear
            </button>
          )}
          <span className="ml-auto text-xs text-neutral-500 self-center">
            {total} booking{total !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Bookings table */}
        <div className="border border-neutral-800 rounded-xl overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-neutral-900 border-b border-neutral-800">
              <tr>
                {['Reference', 'Customer', 'Journey', 'Date', 'Vehicle', 'Price', 'Status'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-[10px] font-semibold tracking-[0.15em] uppercase text-neutral-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/60">
              {loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Loading…</td>
                </tr>
              )}
              {!loading && bookings.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-neutral-500">No bookings found.</td>
                </tr>
              )}
              {!loading && bookings.map(b => (
                <tr
                  key={b.ref}
                  onClick={() => setSelectedRef(b.ref)}
                  className="hover:bg-neutral-800/40 cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3 font-mono text-white font-semibold">{b.ref}</td>
                  <td className="px-4 py-3">
                    <span className="text-neutral-100">{b.passengerName}</span>
                    <span className="block text-neutral-500 text-[10px]">{b.passengerEmail}</span>
                  </td>
                  <td className="px-4 py-3 text-neutral-300 max-w-[180px] truncate">
                    <span className="block truncate">{b.pickup}</span>
                    <span className="block text-neutral-500 truncate">→ {b.dropoff}</span>
                  </td>
                  <td className="px-4 py-3 text-neutral-300 whitespace-nowrap">{b.date}<span className="text-neutral-500"> {b.time}</span></td>
                  <td className="px-4 py-3 text-neutral-300 max-w-[140px] truncate">{b.vehicleName}</td>
                  <td className="px-4 py-3 text-neutral-100 font-semibold whitespace-nowrap">{fmt(b.price, b.currency)}</td>
                  <td className="px-4 py-3"><StatusBadge label={b.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2">
            <button onClick={() => handlePageChange(page - 1)} disabled={page <= 1}
              className="px-3 py-1.5 text-xs rounded-lg bg-neutral-800 text-neutral-300 hover:bg-neutral-700 disabled:opacity-30 transition-colors">
              ← Prev
            </button>
            <span className="text-xs text-neutral-500">{page} / {totalPages}</span>
            <button onClick={() => handlePageChange(page + 1)} disabled={page >= totalPages}
              className="px-3 py-1.5 text-xs rounded-lg bg-neutral-800 text-neutral-300 hover:bg-neutral-700 disabled:opacity-30 transition-colors">
              Next →
            </button>
          </div>
        )}
      </main>

      {/* Detail panel */}
      {selectedRef && (
        <BookingDetailPanel
          bookingRef={selectedRef}
          onClose={() => setSelectedRef(null)}
          onStatusChanged={handleStatusChanged}
        />
      )}
    </div>
  );
}

function StatCard({ label, value, accent = false }: { label: string; value: number; accent?: boolean }) {
  return (
    <div className={`rounded-xl border px-5 py-4 ${accent && value > 0 ? 'border-amber-700/40 bg-amber-900/10' : 'border-neutral-800 bg-neutral-900/40'}`}>
      <p className="text-[10px] font-semibold tracking-[0.18em] uppercase text-neutral-500 mb-1">{label}</p>
      <p className={`text-3xl font-light ${accent && value > 0 ? 'text-amber-300' : 'text-white'}`}>{value}</p>
    </div>
  );
}
