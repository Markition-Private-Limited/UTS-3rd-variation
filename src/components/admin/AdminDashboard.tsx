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
  refund_status?: string;
  refund_reference?: string;
  price: number;
  currency: string;
  createdAt: string;
};

type TaxLine = {
  name: string;
  percentage: number;
  amount: number;
};

type BookingDetail = BookingRow & {
  passengerPhone: string;
  passengerCount: number;
  luggageCount: number;
  notes: string;
  flightNumber: string;
  durationHours: number | null;
  transaction_reference: string;
  refund_status?: string;
  refund_reference?: string;
  priceBreakdown: {
    baseFare?: number;
    taxes?: TaxLine[];
    ratePerUnit?: number;
    unitCount?: number;
    unit?: string;
    routeLabel?: string;
  };
};

type Stats = {
  todayCount: number;
  weekCount: number;
  awaitingCount: number;
};

type TaxRow = {
  _id: string;
  name: string;
  percentage: number;
  active: boolean;
};

type EmailLogEntry = {
  _id: string;
  bookingRef: string;
  type: string;
  to: string;
  subject: string;
  body: string;
  resendId?: string | null;
  sendError?: string | null;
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
  Manual:    'bg-purple-900/30 text-purple-300 border border-purple-700/40',
  Issued:    'bg-emerald-900/30 text-emerald-300 border border-emerald-700/40',
  Required:  'bg-amber-900/30 text-amber-300 border border-amber-700/40',
  None:      'bg-neutral-800 text-neutral-400 border border-neutral-700/40',
};

const STATUS_DOT: Record<string, string> = {
  Pending:   'bg-amber-400',
  Confirmed: 'bg-emerald-400',
  Completed: 'bg-blue-400',
  Cancelled: 'bg-red-400',
  Paid:      'bg-emerald-400',
  Failed:    'bg-red-400',
  Manual:    'bg-purple-400',
  Issued:    'bg-emerald-400',
  Required:  'bg-amber-400',
};

function StatusBadge({ label }: { label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold tracking-wide ${STATUS_COLOR[label] ?? 'bg-neutral-800 text-neutral-400 border border-neutral-700/40'}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_DOT[label] ?? 'bg-neutral-500'}`} />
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
  const [refundUpdating, setRefundUpdating] = useState(false);
  const [error, setError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [refundError, setRefundError] = useState('');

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
      setBooking(b => b ? {
        ...b,
        status: data.status,
        payment_status: data.payment_status ?? b.payment_status,
        refund_status: data.refund_status ?? b.refund_status,
        refund_reference: data.refund_reference ?? b.refund_reference,
      } : b);
      onStatusChanged();
    } catch {
      setStatusError('Network error. Please try again.');
    } finally {
      setUpdating(false);
    }
  };

  const issueRefund = async () => {
    if (!booking || !window.confirm(`Issue a full Stripe refund for ${booking.ref}?`)) return;
    setRefundUpdating(true);
    setRefundError('');
    try {
      const res = await fetch(`/api/admin/bookings/${bookingRef}/refund`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setRefundError(data.error ?? 'Refund could not be initiated.');
        setBooking(b => b ? { ...b, refund_status: data.refund_status ?? b.refund_status } : b);
        return;
      }
      setBooking(b => b ? {
        ...b,
        refund_status: data.refund_status,
        refund_reference: data.refund_reference,
      } : b);
    } catch {
      setRefundError('Network error. Please try again.');
    } finally {
      setRefundUpdating(false);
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
            {/* Status card */}
            <div className="bg-neutral-800/60 border border-neutral-700/50 rounded-xl overflow-hidden">
              <div className="grid grid-cols-3 divide-x divide-neutral-700/50">
                <div className="px-4 py-3">
                  <p className="text-[9px] font-bold tracking-[0.15em] uppercase text-neutral-500 mb-2">Booking</p>
                  <StatusBadge label={booking.status} />
                </div>
                <div className="px-4 py-3">
                  <p className="text-[9px] font-bold tracking-[0.15em] uppercase text-neutral-500 mb-2">Payment</p>
                  <StatusBadge label={booking.payment_status} />
                </div>
                <div className="px-4 py-3">
                  <p className="text-[9px] font-bold tracking-[0.15em] uppercase text-neutral-500 mb-2">Refund</p>
                  <StatusBadge label={booking.refund_status || (booking.status === 'Cancelled' && booking.payment_status === 'Paid' ? 'Required' : 'None')} />
                </div>
              </div>
              {booking.transaction_reference && (
                <div className="border-t border-neutral-700/50 px-4 py-2.5">
                  <p className="text-[9px] font-bold tracking-[0.15em] uppercase text-neutral-500 mb-1">Transaction Reference</p>
                  <p className="text-[11px] text-neutral-300 font-mono break-all">{booking.transaction_reference}</p>
                </div>
              )}
              {booking.refund_reference && (
                <div className="border-t border-neutral-700/50 px-4 py-2.5">
                  <p className="text-[9px] font-bold tracking-[0.15em] uppercase text-neutral-500 mb-1">Refund Reference</p>
                  <p className="text-[11px] text-neutral-300 font-mono break-all">{booking.refund_reference}</p>
                </div>
              )}
              {booking.status === 'Cancelled' && booking.payment_status === 'Paid' && booking.refund_status !== 'Issued' && (
                <div className="border-t border-neutral-700/50 px-4 py-3">
                  {refundError && <p className="text-red-400 text-xs mb-2">{refundError}</p>}
                  <button
                    disabled={refundUpdating || booking.refund_status === 'Pending'}
                    onClick={issueRefund}
                    className="w-full py-2.5 rounded-lg bg-amber-700 hover:bg-amber-600 text-white text-xs font-semibold tracking-wide transition-colors disabled:opacity-50"
                  >
                    {refundUpdating ? 'Issuing refund…' : booking.refund_status === 'Failed' ? 'Retry full refund' : 'Issue full refund'}
                  </button>
                </div>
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
              {booking.priceBreakdown?.baseFare != null && (
                <Row label="Base fare" value={fmt(booking.priceBreakdown.baseFare, booking.currency)} />
              )}
              {(booking.priceBreakdown?.taxes ?? []).map((t) => (
                <Row
                  key={t.name}
                  label={`${t.name} (${t.percentage}%)`}
                  value={fmt(t.amount, booking.currency)}
                />
              ))}
              <Row label="Total" value={fmt(booking.price, booking.currency)} />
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
                      {log.sendError ? (
                        <p className="text-red-400 text-[10px]">Delivery failed: {log.sendError}</p>
                      ) : log.resendId ? (
                        <p className="text-emerald-400 text-[10px]">Accepted by email provider</p>
                      ) : (
                        <p className="text-amber-400 text-[10px]">Delivery not confirmed</p>
                      )}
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

  // Tax config state
  const [taxes, setTaxes] = useState<TaxRow[]>([]);
  const [taxSectionOpen, setTaxSectionOpen] = useState(false);
  const [taxName, setTaxName] = useState('');
  const [taxPct, setTaxPct] = useState('');
  const [taxAdding, setTaxAdding] = useState(false);
  const [taxError, setTaxError] = useState('');

  // Filters
  const [filterDate, setFilterDate] = useState('');
  const [filterCustomer, setFilterCustomer] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPaymentStatus, setFilterPaymentStatus] = useState('');
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const BOOKING_STATUSES  = ['Pending', 'Confirmed', 'Completed', 'Cancelled'] as const;
  const PAYMENT_STATUSES  = ['Paid', 'Pending', 'Failed', 'Manual'] as const;

  const LIMIT = 20;

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/stats');
      if (res.ok) setStats(await res.json());
    } catch { /* silent */ }
  }, []);

  const fetchTaxes = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/taxes');
      if (res.ok) {
        const data = await res.json();
        setTaxes(data.taxes ?? []);
      }
    } catch { /* silent */ }
  }, []);

  const handleAddTax = async () => {
    setTaxError('');
    const name = taxName.trim();
    const percentage = parseFloat(taxPct);
    if (!name) { setTaxError('Name is required.'); return; }
    if (isNaN(percentage) || percentage < 0 || percentage > 100) { setTaxError('Percentage must be 0–100.'); return; }
    setTaxAdding(true);
    try {
      const res = await fetch('/api/admin/taxes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, percentage }),
      });
      const data = await res.json();
      if (!res.ok) { setTaxError(data.error ?? 'Failed to add tax.'); return; }
      setTaxName('');
      setTaxPct('');
      await fetchTaxes();
    } catch {
      setTaxError('Network error.');
    } finally {
      setTaxAdding(false);
    }
  };

  const handleToggleTax = async (id: string, active: boolean) => {
    try {
      const res = await fetch(`/api/admin/taxes/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active }),
      });
      if (res.ok) await fetchTaxes();
    } catch { /* silent */ }
  };

  const handleDeleteTax = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/taxes/${id}`, { method: 'DELETE' });
      if (res.ok) await fetchTaxes();
    } catch { /* silent */ }
  };

  const fetchBookings = useCallback(async (
    p = 1,
    date = filterDate,
    customer = filterCustomer,
    status = filterStatus,
    paymentStatus = filterPaymentStatus,
  ) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(p), limit: String(LIMIT) });
      if (date)          qs.set('date', date);
      if (customer)      qs.set('customer', customer);
      if (status)        qs.set('status', status);
      if (paymentStatus) qs.set('paymentStatus', paymentStatus);
      const res = await fetch(`/api/admin/bookings?${qs}`);
      if (res.ok) {
        const data = await res.json();
        setBookings(data.bookings);
        setTotal(data.total);
      }
    } catch { /* silent */ } finally {
      setLoading(false);
    }
  }, [filterDate, filterCustomer, filterStatus, filterPaymentStatus]);

  // Initial load + DB health check
  useEffect(() => {
    fetchStats();
    fetchBookings(1);
    fetchTaxes();
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setDbStatus(d.db?.connected ? 'ok' : 'error'))
      .catch(() => setDbStatus('error'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFilterChange = (date: string, customer: string) => {
    setFilterDate(date);
    setFilterCustomer(customer);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setPage(1);
      fetchBookings(1, date, customer, filterStatus, filterPaymentStatus);
    }, 400);
  };

  const handleStatusFilter = (status: string, paymentStatus: string) => {
    setFilterStatus(status);
    setFilterPaymentStatus(paymentStatus);
    setPage(1);
    fetchBookings(1, filterDate, filterCustomer, status, paymentStatus);
  };

  const anyFilterActive = filterDate || filterCustomer || filterStatus || filterPaymentStatus;
  const clearFilters = () => {
    setFilterDate('');
    setFilterCustomer('');
    setFilterStatus('');
    setFilterPaymentStatus('');
    setPage(1);
    fetchBookings(1, '', '', '', '');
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

        {/* Tax Configuration */}
        <div className="border border-neutral-800 rounded-xl overflow-hidden">
          <button
            onClick={() => setTaxSectionOpen(o => !o)}
            className="w-full flex items-center justify-between px-5 py-3.5 bg-neutral-900 hover:bg-neutral-800/60 transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <span className="text-[10px] font-semibold tracking-[0.18em] uppercase text-neutral-500">Tax Configuration</span>
              {taxes.filter(t => t.active).length > 0 && (
                <span className="text-[10px] text-amber-400 bg-amber-900/30 border border-amber-700/40 px-1.5 py-0.5 rounded-full">
                  {taxes.filter(t => t.active).length} active
                </span>
              )}
            </div>
            <svg
              width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
              className={`text-neutral-500 transition-transform ${taxSectionOpen ? 'rotate-180' : ''}`}
            >
              <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          {taxSectionOpen && (
            <div className="px-5 py-4 space-y-4 bg-neutral-900/40">
              {/* Existing taxes */}
              {taxes.length === 0 ? (
                <p className="text-xs text-neutral-500">No taxes configured. Add one below.</p>
              ) : (
                <div className="space-y-2">
                  {taxes.map((t) => (
                    <div key={t._id} className="flex items-center justify-between gap-3 bg-neutral-800/60 rounded-lg px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${t.active ? 'bg-emerald-400' : 'bg-neutral-600'}`} />
                        <span className="text-xs text-neutral-100 font-medium truncate">{t.name}</span>
                        <span className="text-xs text-neutral-400 shrink-0">{t.percentage}%</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => handleToggleTax(t._id, !t.active)}
                          className={`text-[10px] font-semibold tracking-wide px-2.5 py-1 rounded-md transition-colors ${
                            t.active
                              ? 'text-amber-300 bg-amber-900/30 hover:bg-amber-900/60 border border-amber-700/40'
                              : 'text-emerald-300 bg-emerald-900/30 hover:bg-emerald-900/60 border border-emerald-700/40'
                          }`}
                        >
                          {t.active ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          onClick={() => handleDeleteTax(t._id)}
                          className="text-[10px] font-semibold tracking-wide px-2.5 py-1 rounded-md text-red-300 bg-red-900/20 hover:bg-red-900/50 border border-red-700/30 transition-colors"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Add new tax */}
              <div className="border-t border-neutral-800 pt-4">
                <p className="text-[10px] font-semibold tracking-[0.18em] uppercase text-neutral-500 mb-3">Add Tax</p>
                {taxError && <p className="text-red-400 text-xs mb-2">{taxError}</p>}
                <div className="flex gap-2 flex-wrap">
                  <input
                    type="text"
                    placeholder="Name (e.g. VAT)"
                    value={taxName}
                    onChange={e => setTaxName(e.target.value)}
                    className="bg-neutral-800 border border-neutral-700 text-white text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-neutral-500 w-40 placeholder-neutral-500"
                  />
                  <div className="relative">
                    <input
                      type="number"
                      placeholder="5"
                      min={0}
                      max={100}
                      step={0.1}
                      value={taxPct}
                      onChange={e => setTaxPct(e.target.value)}
                      className="bg-neutral-800 border border-neutral-700 text-white text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-neutral-500 w-24 placeholder-neutral-500 pr-6"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 text-xs pointer-events-none">%</span>
                  </div>
                  <button
                    onClick={handleAddTax}
                    disabled={taxAdding}
                    className="px-4 py-2 rounded-lg bg-amber-700/80 hover:bg-amber-600 text-white text-xs font-semibold tracking-wide transition-colors disabled:opacity-50"
                  >
                    {taxAdding ? 'Adding…' : 'Add Tax'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="space-y-3">
          {/* Text + date row */}
          <div className="flex gap-3 flex-wrap items-center">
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
            {anyFilterActive && (
              <button
                onClick={clearFilters}
                className="text-xs text-neutral-400 hover:text-white transition-colors px-2"
              >
                Clear all
              </button>
            )}
            <span className="ml-auto text-xs text-neutral-500 self-center">
              {total} booking{total !== 1 ? 's' : ''}
            </span>
          </div>

          {/* Status pill filters */}
          <div className="flex flex-wrap gap-4">
            {/* Booking status */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[9px] font-bold tracking-[0.15em] uppercase text-neutral-600 mr-1">Booking</span>
              {BOOKING_STATUSES.map(s => (
                <button
                  key={s}
                  onClick={() => handleStatusFilter(filterStatus === s ? '' : s, filterPaymentStatus)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold tracking-wide transition-colors border ${
                    filterStatus === s
                      ? (STATUS_COLOR[s] ?? 'bg-neutral-700 text-white border-neutral-600')
                      : 'bg-neutral-900 border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-neutral-200'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${filterStatus === s ? (STATUS_DOT[s] ?? 'bg-neutral-400') : 'bg-neutral-600'}`} />
                  {s}
                </button>
              ))}
            </div>

            <div className="w-px h-5 bg-neutral-800 self-center hidden sm:block" />

            {/* Payment status */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[9px] font-bold tracking-[0.15em] uppercase text-neutral-600 mr-1">Payment</span>
              {PAYMENT_STATUSES.map(s => (
                <button
                  key={s}
                  onClick={() => handleStatusFilter(filterStatus, filterPaymentStatus === s ? '' : s)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold tracking-wide transition-colors border ${
                    filterPaymentStatus === s
                      ? (STATUS_COLOR[s] ?? 'bg-neutral-700 text-white border-neutral-600')
                      : 'bg-neutral-900 border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-neutral-200'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${filterPaymentStatus === s ? (STATUS_DOT[s] ?? 'bg-neutral-400') : 'bg-neutral-600'}`} />
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Bookings table */}
        <div className="border border-neutral-800 rounded-xl overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-neutral-900 border-b border-neutral-800">
              <tr>
                {['Reference', 'Customer', 'Journey', 'Date', 'Vehicle', 'Price', 'Status', 'Payment', 'Refund'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-[10px] font-semibold tracking-[0.15em] uppercase text-neutral-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/60">
              {loading && (
                <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-neutral-500">Loading…</td>
                </tr>
              )}
              {!loading && bookings.length === 0 && (
                <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-neutral-500">No bookings found.</td>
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
                  <td className="px-4 py-3"><StatusBadge label={b.payment_status} /></td>
                  <td className="px-4 py-3"><StatusBadge label={b.refund_status || (b.status === 'Cancelled' && b.payment_status === 'Paid' ? 'Required' : 'None')} /></td>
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
