'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ChevronDown, AlertTriangle, LogOut, Search, ChevronLeft, ChevronRight,
  CalendarCheck2, TrendingUp, AlertCircle, ListChecks, Receipt,
  MapPin, User, RefreshCw, Mail,
} from 'lucide-react';
import { logoutAction } from '@/app/admin/login/actions';
import { Badge, type badgeVariants } from '@/components/ui/badge';
import { type VariantProps } from 'class-variance-authority';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from '@/components/ui/sheet';
import {
  AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader,
  AlertDialogFooter, AlertDialogTitle, AlertDialogDescription,
  AlertDialogAction, AlertDialogCancel,
} from '@/components/ui/alert-dialog';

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
  journeyType?: string;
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

type BadgeVariant = VariantProps<typeof badgeVariants>['variant'];

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  Pending: 'warning',
  Confirmed: 'success',
  Completed: 'info',
  Cancelled: 'destructive',
  Paid: 'success',
  Failed: 'destructive',
  Manual: 'purple',
  Issued: 'success',
  Required: 'warning',
  None: 'muted',
};

function StatusBadge({ label }: { label: string }) {
  return (
    <Badge variant={STATUS_VARIANT[label] ?? 'muted'} className="gap-1.5">
      <span className="w-1.5 h-1.5 rounded-full bg-current/70 shrink-0" />
      {label}
    </Badge>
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
        toast.error(data.error ?? 'Status change failed.');
        return;
      }
      setBooking(b => b ? {
        ...b,
        status: data.status,
        payment_status: data.payment_status ?? b.payment_status,
        refund_status: data.refund_status ?? b.refund_status,
        refund_reference: data.refund_reference ?? b.refund_reference,
      } : b);
      toast.success(`Booking marked ${newStatus}.`);
      onStatusChanged();
    } catch {
      setStatusError('Network error. Please try again.');
      toast.error('Network error. Please try again.');
    } finally {
      setUpdating(false);
    }
  };

  const issueRefund = async () => {
    setRefundUpdating(true);
    setRefundError('');
    try {
      const res = await fetch(`/api/admin/bookings/${bookingRef}/refund`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setRefundError(data.error ?? 'Refund could not be initiated.');
        toast.error(data.error ?? 'Refund could not be initiated.');
        setBooking(b => b ? { ...b, refund_status: data.refund_status ?? b.refund_status } : b);
        return;
      }
      setBooking(b => b ? {
        ...b,
        refund_status: data.refund_status,
        refund_reference: data.refund_reference,
      } : b);
      toast.success('Refund issued.');
    } catch {
      setRefundError('Network error. Please try again.');
      toast.error('Network error. Please try again.');
    } finally {
      setRefundUpdating(false);
    }
  };

  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent className="w-full sm:max-w-xl p-0 flex flex-col border-neutral-800">
        <SheetHeader className="sticky top-0 bg-neutral-900 border-b border-neutral-800 px-6 py-4 flex-row items-center justify-between space-y-0 z-10">
          <div>
            <SheetDescription className="text-xs text-neutral-500 tracking-widest uppercase">Booking Detail</SheetDescription>
            <SheetTitle className="text-white font-mono font-bold text-sm">{bookingRef}</SheetTitle>
          </div>
        </SheetHeader>

        <ScrollArea className="flex-1">
          {loading && (
            <div className="flex-1 flex items-center justify-center text-neutral-500 text-sm py-20">Loading…</div>
          )}
          {error && (
            <div className="flex-1 flex items-center justify-center text-red-400 text-sm py-20">{error}</div>
          )}

          {booking && (
            <div className="px-6 py-5 space-y-6">
              {/* Status card */}
              <Card className="border-neutral-700/50 bg-neutral-800/60 py-0 gap-0">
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
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          disabled={refundUpdating || booking.refund_status === 'Pending'}
                          className="w-full bg-amber-700 hover:bg-amber-600 text-white text-xs font-semibold tracking-wide"
                        >
                          {refundUpdating ? 'Issuing refund…' : booking.refund_status === 'Failed' ? 'Retry full refund' : 'Issue full refund'}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="border-neutral-800 bg-neutral-900">
                        <AlertDialogHeader>
                          <AlertDialogTitle className="text-white">Issue full refund?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This issues a full Stripe refund for <span className="font-mono text-neutral-300">{booking.ref}</span>. This cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={issueRefund}
                            className="bg-amber-700 hover:bg-amber-600 text-white"
                          >
                            Issue refund
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                )}
              </Card>

              {/* Journey */}
              <Section icon={MapPin} title="Journey">
                <Row label="Service" value={booking.serviceType} />
                <Row label="Vehicle" value={`${booking.vehicleName} (${booking.vehicleTier})`} />
                <Row label="Pickup" value={booking.pickup} />
                <Row label="Dropoff" value={booking.dropoff} />
                <Row label="Date" value={`${booking.date} at ${booking.time}`} />
                {booking.flightNumber && <Row label="Flight" value={booking.flightNumber} />}
                {booking.journeyType && <Row label="Journey" value={booking.journeyType === 'two-way' ? 'Two way' : 'One way'} />}
                {booking.durationHours && <Row label="Duration" value={`${booking.durationHours} hrs`} />}
              </Section>

              <Separator className="bg-neutral-800" />

              {/* Passenger */}
              <Section icon={User} title="Passenger">
                <Row label="Name" value={booking.passengerName} />
                <Row label="Email" value={booking.passengerEmail} />
                <Row label="Phone" value={booking.passengerPhone} />
                <Row label="Passengers" value={String(booking.passengerCount)} />
                <Row label="Luggage" value={String(booking.luggageCount)} />
                {booking.notes && <Row label="Notes" value={booking.notes} />}
              </Section>

              <Separator className="bg-neutral-800" />

              {/* Pricing */}
              <Section icon={Receipt} title="Pricing">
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
                <>
                  <Separator className="bg-neutral-800" />
                  <Section icon={RefreshCw} title="Change Status">
                    {statusError && (
                      <p className="text-red-400 text-xs mb-3">{statusError}</p>
                    )}
                    <div className="flex gap-3">
                      {booking.status === 'Pending' && (
                        <Button
                          disabled={updating}
                          onClick={() => changeStatus('Confirmed')}
                          className="flex-1 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold tracking-wide"
                        >
                          Confirm Booking
                        </Button>
                      )}
                      {booking.status === 'Confirmed' && (
                        <Button
                          disabled={updating}
                          onClick={() => changeStatus('Completed')}
                          className="flex-1 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold tracking-wide"
                        >
                          Mark Completed
                        </Button>
                      )}
                      <Button
                        disabled={updating}
                        onClick={() => changeStatus('Cancelled')}
                        variant="outline"
                        className="flex-1 bg-red-900/60 hover:bg-red-700 text-red-200 text-xs font-semibold tracking-wide border-red-700/40"
                      >
                        Cancel Booking
                      </Button>
                    </div>
                  </Section>
                </>
              )}

              <Separator className="bg-neutral-800" />

              {/* Email log */}
              <Section icon={Mail} title={`Email Log (${emailLogs.length})`}>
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
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

function Section({
  title, children, icon: Icon,
}: { title: string; children: React.ReactNode; icon?: React.ComponentType<{ className?: string }> }) {
  return (
    <div>
      <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.2em] uppercase text-neutral-500 mb-2.5">
        {Icon && <Icon className="w-3 h-3" />}
        {title}
      </p>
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
      if (!res.ok) { setTaxError(data.error ?? 'Failed to add tax.'); toast.error(data.error ?? 'Failed to add tax.'); return; }
      setTaxName('');
      setTaxPct('');
      await fetchTaxes();
      toast.success(`Added tax "${name}".`);
    } catch {
      setTaxError('Network error.');
      toast.error('Network error.');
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
      if (res.ok) {
        await fetchTaxes();
        toast.success(active ? 'Tax activated.' : 'Tax deactivated.');
      } else {
        toast.error('Could not update tax.');
      }
    } catch { toast.error('Network error.'); }
  };

  const handleDeleteTax = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/taxes/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchTaxes();
        toast.success('Tax deleted.');
      } else {
        toast.error('Could not delete tax.');
      }
    } catch { toast.error('Network error.'); }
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
  const activeTaxCount = taxes.filter(t => t.active).length;

  return (
    <div className="min-h-screen bg-neutral-950 flex flex-col">
      {dbStatus === 'error' && (
        <Alert variant="destructive" className="rounded-none border-x-0 border-t-0 bg-red-950 border-red-800 px-6 py-2.5">
          <AlertTriangle className="text-red-400" />
          <AlertDescription className="text-xs text-red-300">
            <span className="font-bold text-red-200">Database unreachable.</span>{' '}
            The site is running on static seed data — bookings, pricing and admin actions will not work. Check your MongoDB Atlas network access list.
          </AlertDescription>
        </Alert>
      )}

      {/* Top bar */}
      <header className="sticky top-0 z-20 border-b border-neutral-800 bg-neutral-950/90 backdrop-blur px-6 py-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-white to-neutral-400 flex items-center justify-center shrink-0 shadow-lg shadow-black/40">
            <span className="text-neutral-950 font-serif font-black text-sm">U</span>
          </div>
          <div>
            <p className="text-[10px] tracking-[0.25em] uppercase text-neutral-500">United Travel Services</p>
            <h1 className="text-sm font-semibold text-white mt-0.5 tracking-wide">Admin Dashboard</h1>
          </div>
        </div>
        <form action={logoutAction}>
          <Button type="submit" variant="outline" size="sm" className="gap-1.5 text-xs tracking-wide text-neutral-300 bg-neutral-900 border-neutral-800 hover:bg-neutral-800 hover:text-white">
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </Button>
        </form>
      </header>

      <main className="flex-1 px-6 py-8 space-y-8 overflow-x-hidden max-w-[1400px] w-full mx-auto">
        {/* Overview */}
        <Card className="border-neutral-800 p-0 overflow-hidden gap-0">
          <div className="grid grid-cols-3 divide-x divide-neutral-800">
            <StatSegment label="Today's Bookings" value={stats?.todayCount} icon={CalendarCheck2} />
            <StatSegment label="This Week" value={stats?.weekCount} icon={TrendingUp} />
            <StatSegment label="Awaiting Action" value={stats?.awaitingCount} icon={AlertCircle} accent={!!stats && stats.awaitingCount > 0} />
          </div>
        </Card>

        <Tabs defaultValue="bookings">
          <TabsList className="bg-neutral-900 border border-neutral-800 p-1 h-11 rounded-xl">
            <TabsTrigger value="bookings" className="gap-1.5 rounded-lg text-neutral-400 data-[state=active]:bg-neutral-800 data-[state=active]:text-white px-4">
              <ListChecks className="w-3.5 h-3.5" />
              Bookings
            </TabsTrigger>
            <TabsTrigger value="taxes" className="gap-1.5 rounded-lg text-neutral-400 data-[state=active]:bg-neutral-800 data-[state=active]:text-white px-4">
              <Receipt className="w-3.5 h-3.5" />
              Tax Configuration
              {activeTaxCount > 0 && (
                <Badge variant="warning" className="ml-0.5 px-1.5 py-0 h-4 text-[9px]">{activeTaxCount}</Badge>
              )}
            </TabsTrigger>
          </TabsList>

          {/* ── Bookings tab ─────────────────────────────────────────── */}
          <TabsContent value="bookings" className="mt-6 space-y-5">
            <Card className="border-neutral-800 py-5 gap-4">
              <CardContent className="px-5 space-y-4">
                {/* Toolbar */}
                <div className="flex gap-3 flex-wrap items-center">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-500 pointer-events-none" />
                    <Input
                      type="text"
                      placeholder="Search by customer name…"
                      value={filterCustomer}
                      onChange={e => handleFilterChange(filterDate, e.target.value)}
                      className="bg-neutral-800 border-neutral-700 text-white text-xs h-9 w-56 pl-8 placeholder:text-neutral-500"
                    />
                  </div>
                  <Input
                    type="date"
                    value={filterDate}
                    onChange={e => handleFilterChange(e.target.value, filterCustomer)}
                    className="bg-neutral-800 border-neutral-700 text-white text-xs h-9 w-auto"
                  />
                  {anyFilterActive && (
                    <Button variant="ghost" size="sm" onClick={clearFilters} className="text-xs text-neutral-400 hover:text-white">
                      Clear all
                    </Button>
                  )}
                  <span className="ml-auto text-xs text-neutral-500 self-center">
                    {total} booking{total !== 1 ? 's' : ''}
                  </span>
                </div>

                {/* Status pill filters */}
                <div className="flex flex-wrap gap-4">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[9px] font-bold tracking-[0.15em] uppercase text-neutral-600 mr-1">Booking</span>
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      size="sm"
                      value={filterStatus}
                      onValueChange={(v) => handleStatusFilter(v ?? '', filterPaymentStatus)}
                      className="flex-wrap"
                    >
                      {BOOKING_STATUSES.map(s => (
                        <ToggleGroupItem key={s} value={s} className="rounded-full border-neutral-700 bg-neutral-900 text-neutral-400 data-[state=on]:bg-neutral-700 data-[state=on]:text-white text-[10px] font-semibold tracking-wide h-7">
                          {s}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>

                  <div className="w-px h-5 bg-neutral-800 self-center hidden sm:block" />

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[9px] font-bold tracking-[0.15em] uppercase text-neutral-600 mr-1">Payment</span>
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      size="sm"
                      value={filterPaymentStatus}
                      onValueChange={(v) => handleStatusFilter(filterStatus, v ?? '')}
                      className="flex-wrap"
                    >
                      {PAYMENT_STATUSES.map(s => (
                        <ToggleGroupItem key={s} value={s} className="rounded-full border-neutral-700 bg-neutral-900 text-neutral-400 data-[state=on]:bg-neutral-700 data-[state=on]:text-white text-[10px] font-semibold tracking-wide h-7">
                          {s}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Bookings table */}
            <Card className="border-neutral-800 py-0 gap-0 overflow-hidden">
              <Table>
                <TableHeader className="bg-neutral-900">
                  <TableRow className="border-neutral-800 hover:bg-transparent">
                    {['Reference', 'Customer', 'Journey', 'Date', 'Vehicle', 'Price', 'Status', 'Payment', 'Refund'].map(h => (
                      <TableHead key={h} className="text-[10px] font-semibold tracking-[0.15em] uppercase text-neutral-500">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-neutral-800/60">
                  {loading && Array.from({ length: 6 }).map((_, i) => (
                    <TableRow key={i} className="border-neutral-800/60 hover:bg-transparent">
                      {Array.from({ length: 9 }).map((_, j) => (
                        <TableCell key={j}><Skeleton className="h-4 w-full max-w-24 bg-neutral-800" /></TableCell>
                      ))}
                    </TableRow>
                  ))}
                  {!loading && bookings.length === 0 && (
                    <TableRow className="border-neutral-800/60 hover:bg-transparent">
                      <TableCell colSpan={9} className="px-4 py-10 text-center text-neutral-500">No bookings found.</TableCell>
                    </TableRow>
                  )}
                  {!loading && bookings.map(b => (
                    <TableRow
                      key={b.ref}
                      onClick={() => setSelectedRef(b.ref)}
                      className="border-neutral-800/60 hover:bg-neutral-800/40 cursor-pointer"
                    >
                      <TableCell className="font-mono text-white font-semibold">{b.ref}</TableCell>
                      <TableCell>
                        <span className="text-neutral-100">{b.passengerName}</span>
                        <span className="block text-neutral-500 text-[10px]">{b.passengerEmail}</span>
                      </TableCell>
                      <TableCell className="text-neutral-300 max-w-[180px] truncate">
                        <span className="block truncate">{b.pickup}</span>
                        <span className="block text-neutral-500 truncate">→ {b.dropoff}</span>
                      </TableCell>
                      <TableCell className="text-neutral-300 whitespace-nowrap">{b.date}<span className="text-neutral-500"> {b.time}</span></TableCell>
                      <TableCell className="text-neutral-300 max-w-[140px] truncate">{b.vehicleName}</TableCell>
                      <TableCell className="text-neutral-100 font-semibold whitespace-nowrap">{fmt(b.price, b.currency)}</TableCell>
                      <TableCell><StatusBadge label={b.status} /></TableCell>
                      <TableCell><StatusBadge label={b.payment_status} /></TableCell>
                      <TableCell><StatusBadge label={b.refund_status || (b.status === 'Cancelled' && b.payment_status === 'Paid' ? 'Required' : 'None')} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 border-t border-neutral-800 py-3">
                  <Button variant="outline" size="sm" onClick={() => handlePageChange(page - 1)} disabled={page <= 1}
                    className="gap-1 bg-neutral-800 text-neutral-300 hover:bg-neutral-700 border-neutral-700">
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </Button>
                  <span className="text-xs text-neutral-500 px-2">{page} / {totalPages}</span>
                  <Button variant="outline" size="sm" onClick={() => handlePageChange(page + 1)} disabled={page >= totalPages}
                    className="gap-1 bg-neutral-800 text-neutral-300 hover:bg-neutral-700 border-neutral-700">
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              )}
            </Card>
          </TabsContent>

          {/* ── Tax Configuration tab ────────────────────────────────── */}
          <TabsContent value="taxes" className="mt-6">
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Receipt className="w-4 h-4 text-neutral-400" />
                  Tax Configuration
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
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
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleToggleTax(t._id, !t.active)}
                            className={`h-auto text-[10px] font-semibold tracking-wide px-2.5 py-1 ${
                              t.active
                                ? 'text-amber-300 bg-amber-900/30 hover:bg-amber-900/60 border-amber-700/40'
                                : 'text-emerald-300 bg-emerald-900/30 hover:bg-emerald-900/60 border-emerald-700/40'
                            }`}
                          >
                            {t.active ? 'Deactivate' : 'Activate'}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDeleteTax(t._id)}
                            className="h-auto text-[10px] font-semibold tracking-wide px-2.5 py-1 text-red-300 bg-red-900/20 hover:bg-red-900/50 border-red-700/30"
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add new tax */}
                <div className="border-t border-neutral-800 pt-4">
                  <p className="text-[10px] font-semibold tracking-[0.18em] uppercase text-neutral-500 mb-3">Add Tax</p>
                  {taxError && <p className="text-red-400 text-xs mb-2">{taxError}</p>}
                  <div className="flex gap-2 flex-wrap items-end">
                    <div className="space-y-1">
                      <Label htmlFor="tax-name" className="text-[9px] tracking-widest uppercase text-neutral-500">Name</Label>
                      <Input
                        id="tax-name"
                        type="text"
                        placeholder="Name (e.g. VAT)"
                        value={taxName}
                        onChange={e => setTaxName(e.target.value)}
                        className="bg-neutral-800 border-neutral-700 text-white text-xs h-9 w-40 placeholder:text-neutral-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="tax-pct" className="text-[9px] tracking-widest uppercase text-neutral-500">Percentage</Label>
                      <div className="relative">
                        <Input
                          id="tax-pct"
                          type="number"
                          placeholder="5"
                          min={0}
                          max={100}
                          step={0.1}
                          value={taxPct}
                          onChange={e => setTaxPct(e.target.value)}
                          className="bg-neutral-800 border-neutral-700 text-white text-xs h-9 w-24 placeholder:text-neutral-500 pr-6"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 text-xs pointer-events-none">%</span>
                      </div>
                    </div>
                    <Button
                      onClick={handleAddTax}
                      disabled={taxAdding}
                      className="h-9 bg-amber-700/80 hover:bg-amber-600 text-white text-xs font-semibold tracking-wide"
                    >
                      {taxAdding ? 'Adding…' : 'Add Tax'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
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

function StatSegment({
  label, value, accent = false, icon: Icon,
}: { label: string; value?: number; accent?: boolean; icon: React.ComponentType<{ className?: string }> }) {
  const isHot = accent && (value ?? 0) > 0;
  return (
    <div className={`relative flex items-center gap-4 px-6 py-6 overflow-hidden ${isHot ? 'bg-gradient-to-br from-amber-500/10 via-transparent to-transparent' : ''}`}>
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${isHot ? 'bg-amber-500/15' : 'bg-neutral-800'}`}>
        <Icon className={`w-5 h-5 ${isHot ? 'text-amber-400' : 'text-neutral-400'}`} />
      </div>
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.18em] uppercase text-neutral-500 mb-1.5">
          {label}
          {isHot && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />}
        </p>
        {value === undefined ? (
          <Skeleton className="h-9 w-16 bg-neutral-800" />
        ) : (
          <p className={`text-4xl font-light leading-none tabular-nums ${isHot ? 'text-amber-300' : 'text-white'}`}>{value}</p>
        )}
      </div>
    </div>
  );
}
