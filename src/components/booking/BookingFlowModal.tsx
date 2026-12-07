'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { loadStripe } from '@stripe/stripe-js';
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from '@stripe/react-stripe-js';
import { X, ChevronRight, CheckCircle2, User, ShieldCheck, Mail, ChevronDown, Search } from 'lucide-react';
import { usePhoneInput, defaultCountries, parseCountry, FlagImage } from 'react-international-phone';
import { normalizePhone } from '@/lib/phone';
import { BookingState, Vehicle } from '@/types/booking';
import { calculatePrice } from '@/data/fleet';

const MONTH_MAP: Record<string, string> = {
  January: '01', February: '02', March: '03', April: '04',
  May: '05', June: '06', July: '07', August: '08',
  September: '09', October: '10', November: '11', December: '12',
}

// Convert display date "27 November 2026" → "2026-11-27" for the API
function displayDateToIso(displayDate: string): string {
  const m = displayDate.match(/^(\d{1,2})\s+(\w+)\s+(\d{4})$/)
  if (!m) return displayDate
  const month = MONTH_MAP[m[2]]
  if (!month) return displayDate
  return `${m[3]}-${month}-${m[1].padStart(2, '0')}`
}

// Load Stripe.js once — publishable key only, never the secret
const stripePromise = loadStripe(
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ''
)
// A failed Stripe.js download is surfaced by the form's load timeout; this stops it being an unhandled rejection.
stripePromise.catch(() => {})

type Step = 'contact' | 'payment' | 'processing' | 'success' | 'error';

interface BookingFlowModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: BookingState;
  vehicle: Vehicle;
}

const LABEL = 'block text-[11px] font-semibold text-zinc-500 uppercase tracking-wider mb-1.5';
const INPUT = 'w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-3 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900/20 focus:border-zinc-900 transition-all';

function PhoneField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState<React.CSSProperties>({});
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const fieldRef = React.useRef<HTMLDivElement>(null);

  const openPicker = () => {
    if (open) { setOpen(false); return; }
    const r = fieldRef.current?.getBoundingClientRect();
    if (r) {
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      const openUp = below < 260 && above > below;
      const maxH = Math.max(180, Math.min(340, openUp ? above : below));
      setPos({
        position: 'fixed',
        left: r.left,
        width: Math.min(r.width, 380),
        maxHeight: maxH,
        ...(openUp ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
      });
    }
    setQuery('');
    setOpen(true);
  };

  const { inputValue, handlePhoneValueChange, inputRef, country, setCountry } = usePhoneInput({
    defaultCountry: 'gb',
    forceDialCode: true,
    value,
    onChange: ({ phone }) => onChange(phone),
  });

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const q = query.trim().toLowerCase();
  const countries = defaultCountries
    .map(parseCountry)
    .filter(c => !q || c.name.toLowerCase().includes(q) || c.dialCode.includes(q.replace('+', '')) || c.iso2 === q);

  return (
    <div ref={wrapRef} className="relative">
      <label className={LABEL}>Phone Number</label>
      <div ref={fieldRef} className={`flex bg-zinc-50 border ${error ? 'border-red-300' : 'border-zinc-200'} rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-zinc-900/20 focus-within:border-zinc-900 transition-all`}>
        <button type="button" onClick={openPicker}
          aria-label="Select country"
          className="flex items-center gap-2 pl-3.5 pr-3 py-3 border-r border-zinc-200 bg-white hover:bg-zinc-50 transition-colors shrink-0">
          <FlagImage iso2={country.iso2} size={22} />
          <ChevronDown className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <input
          ref={inputRef}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={inputValue}
          onChange={handlePhoneValueChange}
          placeholder="Phone number"
          className="flex-1 min-w-0 bg-transparent px-3.5 py-3 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none"
        />
      </div>
      {open && (
        <div style={pos} className="z-[70] flex flex-col bg-white border border-zinc-200 rounded-2xl shadow-xl overflow-hidden">
          <div className="p-2.5 border-b border-zinc-100 shrink-0">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" />
              <input
                autoFocus
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search country or code"
                className="w-full bg-zinc-50 border border-zinc-200 rounded-lg pl-9 pr-3 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
              />
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto py-1">
            {countries.length === 0 && <p className="px-4 py-3 text-sm text-zinc-400">No countries found</p>}
            {countries.map(c => (
              <button key={c.iso2} type="button"
                onClick={() => { setCountry(c.iso2); setOpen(false); inputRef.current?.focus(); }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left hover:bg-zinc-50 transition-colors ${country.iso2 === c.iso2 ? 'bg-zinc-50 font-semibold' : ''}`}>
                <FlagImage iso2={c.iso2} size={22} className="shrink-0" />
                <span className="flex-1 text-zinc-800 truncate">{c.name}</span>
                <span className="text-xs text-zinc-400 shrink-0">+{c.dialCode}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  );
}

function ProcessingScreen() {
  const [msgIdx, setMsgIdx] = useState(0);
  const MSGS = ['Verifying your details…', 'Securing your reservation…', 'Confirming vehicle…', 'Almost there…'];

  useEffect(() => {
    const id = setInterval(() => setMsgIdx(i => (i + 1) % MSGS.length), 500);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex-1 flex flex-col items-center justify-center py-16 px-8 gap-8 bg-zinc-950">
      <div className="relative w-24 h-24 flex items-center justify-center">
        <div className="absolute inset-0 rounded-full border border-white/5 animate-ping" style={{ animationDuration: '2s' }} />
        <div className="absolute inset-2 rounded-full border border-white/8 animate-ping" style={{ animationDuration: '1.6s', animationDelay: '0.2s' }} />
        <div className="absolute inset-4 rounded-full border-2 border-white/10" />
        <div className="absolute inset-4 rounded-full border-2 border-t-white border-r-white/20 border-b-transparent border-l-transparent animate-spin" style={{ animationDuration: '1.1s' }} />
        <div className="w-10 h-10 rounded-full bg-white/10 border border-white/20 flex items-center justify-center">
          <span className="text-sm font-bold text-white">U</span>
        </div>
      </div>
      <div className="text-center space-y-2">
        <p className="text-lg font-bold text-white">Processing Reservation</p>
        <p key={msgIdx} className="text-sm text-zinc-400 transition-opacity duration-300">{MSGS[msgIdx]}</p>
        <div className="flex items-center justify-center gap-1.5 pt-1">
          {[0,1,2].map(i => (
            <div key={i} className="w-1.5 h-1.5 rounded-full bg-white/30 animate-pulse"
              style={{ animationDelay: `${i * 0.3}s` }} />
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Inner payment form — rendered inside <Elements> so it can call useStripe ──

interface PaymentFormProps {
  onSuccess: (data: { paymentIntentId: string }) => void
  onError: (msg: string) => void
  onProcessing: () => void
  onBack: () => void
  confirmedPrice: {
    price: number;
    currency: string;
    priceBreakdown?: {
      baseFare?: number;
      taxes?: Array<{ name: string; percentage: number; amount: number }>;
    };
  }
}

function StripePaymentForm({ onSuccess, onError, onProcessing, onBack, confirmedPrice }: PaymentFormProps) {
  const priceStr = `£${confirmedPrice.price.toFixed(2)}`
  const baseFare = confirmedPrice.priceBreakdown?.baseFare ?? null
  const taxes = confirmedPrice.priceBreakdown?.taxes ?? []
  const stripe = useStripe()
  const elements = useElements()
  const [submitting, setSubmitting] = useState(false)
  const [stripeError, setStripeError] = useState('')
  const [elementReady, setElementReady] = useState(false)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    if (elementReady) return
    const id = setTimeout(() => {
      setLoadError('Stripe took too long to load. Please refresh the page and try again')
    }, 20000)
    return () => clearTimeout(id)
  }, [elementReady])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!stripe || !elements) return
    setSubmitting(true)
    setStripeError('')

    // Confirm with Stripe first — keep the form visible so errors show inline
    const result = await stripe.confirmPayment({
      elements,
      redirect: 'if_required',
    })

    if (result.error) {
      // Show the error on the form; don't navigate away
      setStripeError(result.error.message ?? 'Payment could not be processed. Please try again.')
      setSubmitting(false)
      return
    }

    const piId = result.paymentIntent?.id
    if (!piId) {
      setStripeError('Payment confirmation failed. Please try again.')
      setSubmitting(false)
      return
    }

    // Stripe confirmed — hand off to outer component to create the booking
    onProcessing()
    onSuccess({ paymentIntentId: piId })
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
      <div className="overflow-y-auto flex-1 px-5 sm:px-7 py-5 space-y-4">

        {/* Stripe PaymentElement — renders card fields, Apple Pay, etc. */}
        <div>
          <label className={LABEL}>Payment Details</label>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 min-h-[120px] relative">
            {!elementReady && !loadError && (
              <div className="absolute inset-0 flex items-center justify-center gap-2 text-xs text-zinc-500 pointer-events-none">
                <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                  <path className="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Loading secure payment form…
              </div>
            )}
            {loadError && (
              <p className="text-xs text-red-600 leading-relaxed">
                The payment form could not be loaded ({loadError}). Check your connection, disable any ad blocker for this site, and go Back to try again.
              </p>
            )}
            <PaymentElement
              onReady={() => { setLoadError(''); setElementReady(true); }}
              onLoadError={(e) => setLoadError(e.error?.message ?? 'unknown error')}
              options={{
                layout: 'tabs',
                fields: { billingDetails: { name: 'auto' } },
              }}
            />
          </div>
        </div>

        {stripeError && (
          <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
            <X className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <p className="text-[11px] text-red-700 leading-relaxed">{stripeError}</p>
          </div>
        )}

        <div className="flex items-start gap-2.5 bg-emerald-50 border border-emerald-100 rounded-xl px-3.5 py-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <p className="text-[11px] text-emerald-800 leading-relaxed">256-bit SSL · Payments processed securely by Stripe</p>
        </div>

        <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 space-y-2">
          <div className="flex justify-between text-xs text-zinc-600">
            <span>Base fare</span>
            <span className="font-semibold text-zinc-900">{baseFare !== null ? `£${baseFare.toFixed(2)}` : priceStr}</span>
          </div>
          {taxes.map((t) => (
            <div key={t.name} className="flex justify-between text-xs text-zinc-600">
              <span>{t.name} ({t.percentage}%)</span>
              <span className="font-semibold text-zinc-900">£{t.amount.toFixed(2)}</span>
            </div>
          ))}
          <div className="border-t border-zinc-200 pt-2 flex justify-between items-baseline">
            <span className="font-bold text-sm text-zinc-950">Total</span>
            <span className="font-black text-xl text-zinc-950">{priceStr}</span>
          </div>
        </div>
      </div>

      <div className="shrink-0 px-5 sm:px-7 py-4 bg-zinc-50 border-t border-zinc-100 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          disabled={submitting}
          className="px-4 py-3 rounded-xl text-xs font-semibold text-zinc-600 border border-zinc-200 bg-white hover:bg-zinc-100 transition-colors disabled:opacity-50"
        >
          Back
        </button>
        <button
          type="submit"
          disabled={!stripe || !elementReady || submitting}
          className="flex-1 py-3 rounded-xl bg-zinc-950 text-white text-sm font-bold tracking-wide hover:bg-zinc-800 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-md disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {submitting ? 'Processing…' : `Confirm & Pay ${priceStr}`}
          {!submitting && <ChevronRight className="w-4 h-4" />}
        </button>
      </div>
    </form>
  )
}

// ── Main modal ─────────────────────────────────────────────────────────────

export const BookingFlowModal: React.FC<BookingFlowModalProps> = ({ isOpen, onClose, state, vehicle }) => {
  const router = useRouter();
  const [step, setStep] = useState<Step>('contact');

  const [contact, setContact] = useState({ name: '', email: '', phone: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bookingResult, setBookingResult] = useState<{
    ref: string;
    price: number;
    currency: string;
    vehicleName: string;
    priceBreakdown?: {
      baseFare?: number;
      taxes?: Array<{ name: string; percentage: number; amount: number }>;
    };
  } | null>(null);
  const [apiError, setApiError] = useState('');
  const [contactLoading, setContactLoading] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  // clientSecret for Stripe Elements (set once prepare-payment succeeds)
  const [clientSecret, setClientSecret] = useState('');

  // All booking fields sent to prepare-payment — stored so confirm can resend them
  const [pendingBookingData, setPendingBookingData] = useState<Record<string, unknown> | null>(null);

  // Active taxes fetched once — applied to priceCalc.baseFare for the contact-step header.
  const [previewTaxes, setPreviewTaxes] = useState<Array<{ name: string; percentage: number }>>([]);
  useEffect(() => {
    fetch('/api/taxes')
      .then((r) => r.json())
      .then((d) => setPreviewTaxes(d.taxes ?? []))
      .catch(() => {});
  }, []);

  // Server-confirmed price stored after booking creation — authoritative source of truth
  // for the payment step display (replaces stale client-side priceCalc).
  const [confirmedBookingPrice, setConfirmedBookingPrice] = useState<{
    price: number;
    currency: string;
    priceBreakdown?: {
      baseFare?: number;
      taxes?: Array<{ name: string; percentage: number; amount: number }>;
    };
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep('contact');
      setContact({ name: '', email: '', phone: '' });
      setErrors({});
      setBookingResult(null);
      setConfirmedBookingPrice(null);
      setApiError('');
      setClientSecret('');
      setPendingBookingData(null);
      setContactLoading(false);
      setShowExitConfirm(false);
    }
  }, [isOpen]);

  // Guard close attempts on contact/payment steps
  const handleCloseRequest = useCallback(() => {
    if (step === 'contact' || step === 'payment') {
      setShowExitConfirm(true);
    } else {
      onClose();
    }
  }, [step, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prevOverflow; };
  }, [isOpen]);

  const priceCalc = calculatePrice(state.serviceType, vehicle, {
    distanceKm: state.sampleDistanceKm ?? undefined,
    durationHours: state.durationHours,
    flatFare: state.flatFare,
    twoWay: state.serviceType === 'sightseeing-chauffeur' && state.journeyType === 'two-way',
  });

  const validateContact = () => {
    const e: Record<string, string> = {};
    if (!contact.name.trim()) e.name = 'Full name is required';
    if (!contact.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) e.email = 'Valid email required';
    if (!normalizePhone(contact.phone)) e.phone = 'Enter a valid phone number for the selected country';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleContactNext = useCallback(async () => {
    if (!validateContact()) return;
    setErrors({});
    setContactLoading(true);

    const bookingFields = {
      serviceType: state.serviceType,
      vehicleSlug: vehicle.id,
      pickup: state.pickupAddress,
      dropoff: state.destinationAddress?.trim() || (state.serviceType !== 'sightseeing-chauffeur' && state.serviceType !== 'one-way-transfer' ? state.pickupAddress : ''),
      date: displayDateToIso(state.pickupDate),
      time: state.pickupTime,
      flightNumber: state.flightNumber || undefined,
      tripType: state.serviceType === 'airport-transfer' ? state.transferDirection : undefined,
      durationHours:
        state.serviceType === 'day-booking' || state.serviceType === 'sightseeing-chauffeur'
          ? state.durationHours
          : undefined,
      routeSlug: state.serviceType === 'city-to-city' ? state.routeSlug : undefined,
      journeyType: state.serviceType === 'sightseeing-chauffeur' ? state.journeyType : undefined,
      passengerName: contact.name,
      passengerEmail: contact.email,
      passengerPhone: contact.phone,
      passengerCount: state.passengers,
      luggageCount: state.luggageCount,
      notes: state.specialInstructions || undefined,
    };

    try {
      // Validate + price-calc + create Stripe PI — no booking record written yet
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bookingFields),
      });
      const data = await res.json();
      if (!res.ok) {
        setApiError(data.error ?? 'Could not initialise payment. Please try again.');
        setContactLoading(false);
        setStep('error');
        return;
      }

      setPendingBookingData(bookingFields);
      setClientSecret(data.clientSecret);
      setConfirmedBookingPrice({
        price: data.price,
        currency: data.currency,
        priceBreakdown: data.priceBreakdown,
      });
      setContactLoading(false);
      setStep('payment');
    } catch {
      setApiError('A network error occurred. Please check your connection and try again.');
      setContactLoading(false);
      setStep('error');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact, state, vehicle]);

  // Called after Stripe payment succeeds client-side — creates the booking record
  const handlePaymentSuccess = useCallback(async ({ paymentIntentId }: { paymentIntentId: string }) => {
    if (!pendingBookingData) {
      setApiError('Booking data missing. Please start over.');
      setStep('error');
      return;
    }
    try {
      const res = await fetch('/api/bookings/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentIntentId, ...pendingBookingData }),
      });
      const data = await res.json();
      if (!res.ok) {
        setApiError(data.error ?? 'Booking could not be confirmed. Please contact us quoting your payment reference.');
        setStep('error');
        return;
      }
      setBookingResult(data);
      setStep('success');
    } catch {
      setApiError('A network error occurred. Your payment was taken — please contact us to confirm your booking.');
      setStep('error');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingBookingData]);

  if (!isOpen) return null;

  const short = (v: string, n = 28) => v.length > n ? v.slice(0, n - 1) + '…' : v;

  // Tax-aware display total for the contact step — applies active taxes to the
  // client-side base fare so the header matches the price breakdown on the page.
  const previewBase = priceCalc.baseFare;
  const previewTotal = previewBase != null
    ? Math.round(
        (previewBase + previewTaxes.reduce((s, t) => s + Math.round(previewBase * t.percentage / 100 * 100) / 100, 0))
        * 100,
      ) / 100
    : priceCalc.total;

  // Use the server-confirmed price once available; fall back to tax-adjusted client estimate.
  const totalStr = confirmedBookingPrice
    ? `£${confirmedBookingPrice.price.toFixed(2)}`
    : previewTotal !== null ? `£${previewTotal.toFixed(2)}` : 'TBC';

  const isProcessingOrDone = step === 'processing' || step === 'success' || step === 'error';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/70 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) handleCloseRequest(); }}
    >
      <div className={`relative bg-white w-full sm:rounded-3xl shadow-2xl overflow-hidden border border-zinc-100 flex flex-col
        ${isProcessingOrDone ? 'sm:max-w-[400px]' : 'sm:max-w-[540px]'}
        rounded-t-3xl sm:rounded-3xl max-h-[96vh] sm:max-h-[90vh]`}>

        {/* ── Exit confirmation overlay ── */}
        {showExitConfirm && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 backdrop-blur-sm rounded-t-3xl sm:rounded-3xl">
            <div className="bg-white rounded-2xl shadow-2xl mx-6 p-6 flex flex-col gap-4 max-w-xs w-full border border-zinc-100">
              <div className="text-center space-y-1.5">
                <div className="w-11 h-11 rounded-full bg-amber-50 border border-amber-100 flex items-center justify-center mx-auto mb-3">
                  <X className="w-5 h-5 text-amber-500" />
                </div>
                <p className="text-base font-bold text-zinc-950">Leave booking?</p>
                <p className="text-sm text-zinc-500 leading-relaxed">
                  Your details will be lost and you&apos;ll need to start over.
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                <button
                  onClick={() => { setShowExitConfirm(false); onClose(); }}
                  className="w-full py-3 rounded-xl bg-zinc-950 text-white text-sm font-bold hover:bg-zinc-800 transition-colors"
                >
                  Yes, leave
                </button>
                <button
                  onClick={() => setShowExitConfirm(false)}
                  className="w-full py-3 rounded-xl border border-zinc-200 bg-white text-sm font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors"
                >
                  Continue booking
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── Dark header (contact + payment only) ── */}
        {!isProcessingOrDone && (
          <div className="bg-zinc-950 px-5 sm:px-7 pt-5 sm:pt-6 pb-5 shrink-0">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-sm font-bold text-white shrink-0">U</div>
                <div>
                  <span className="text-[9px] uppercase tracking-widest text-zinc-500 font-bold block">United Travel Services</span>
                  <span className="text-sm font-bold text-white leading-none">{step === 'contact' ? 'Contact Details' : 'Secure Payment'}</span>
                </div>
              </div>
              <button onClick={handleCloseRequest} className="text-zinc-500 hover:text-white transition-colors p-1.5 rounded-xl hover:bg-white/10 shrink-0 ml-2">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 mb-4">
              {(['contact', 'payment'] as const).map((s, i) => {
                const done = step === 'payment' && s === 'contact';
                const active = step === s;
                return (
                  <React.Fragment key={s}>
                    <div className={`flex items-center gap-1.5 ${active || done ? 'opacity-100' : 'opacity-30'}`}>
                      <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border transition-all ${
                        done ? 'bg-emerald-500 border-emerald-400 text-white' : active ? 'bg-white border-white text-zinc-950' : 'border-zinc-600 text-zinc-500'
                      }`}>
                        {done ? '✓' : i + 1}
                      </div>
                      <span className="text-[10px] font-semibold text-zinc-300 capitalize">{s}</span>
                    </div>
                    {i === 0 && <div className="flex-1 h-px bg-zinc-700 mx-1" />}
                  </React.Fragment>
                );
              })}
            </div>

            <div className="bg-white/5 border border-white/10 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[9px] uppercase tracking-wider text-zinc-500 font-bold block mb-0.5">Your Journey</span>
                <span className="text-xs text-white font-medium block truncate">{short(state.pickupAddress, 24)}{(state.destinationAddress) ? ` → ${short(state.destinationAddress, 18)}` : ''}</span>
                <span className="text-[10px] text-zinc-400">{state.pickupDate} · {state.pickupTime}</span>
              </div>
              <div className="text-right shrink-0 pl-2 border-l border-white/10">
                <span className="text-[9px] uppercase tracking-wider text-zinc-500 font-bold block mb-0.5">Total</span>
                <span className="text-lg font-black text-white leading-none">{totalStr}</span>
              </div>
            </div>
          </div>
        )}

        {/* ── Contact step ── */}
        {step === 'contact' && (
          <div className="overflow-y-auto flex-1 px-5 sm:px-7 py-5 space-y-4">
            <div>
              <label className={LABEL}>Full Name</label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" />
                <input className={`${INPUT} pl-10 ${errors.name ? 'border-red-300 focus:ring-red-200' : ''}`}
                  placeholder="e.g. James Harrison" value={contact.name}
                  onChange={e => setContact(c => ({ ...c, name: e.target.value }))} />
              </div>
              {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name}</p>}
            </div>

            <div>
              <label className={LABEL}>Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" />
                <input className={`${INPUT} pl-10 ${errors.email ? 'border-red-300 focus:ring-red-200' : ''}`}
                  type="email" placeholder="e.g. james@example.com" value={contact.email}
                  onChange={e => setContact(c => ({ ...c, email: e.target.value }))} />
              </div>
              {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email}</p>}
            </div>

            <div className="relative">
              <PhoneField
                value={contact.phone}
                onChange={v => setContact(c => ({ ...c, phone: v }))}
                error={errors.phone}
              />
            </div>

            <p className="text-[11px] text-zinc-400 leading-relaxed pb-1">
              Your details are used solely to confirm and coordinate your booking. We never share your information with third parties.
            </p>
          </div>
        )}

        {/* ── Payment step — Stripe Elements ── */}
        {step === 'payment' && clientSecret && (
          <div className="flex-1 min-h-0 flex flex-col [&>div]:flex-1 [&>div]:min-h-0 [&>div]:flex [&>div]:flex-col">
          <Elements
            stripe={stripePromise}
            options={{
              clientSecret,
              appearance: {
                theme: 'stripe',
                variables: {
                  colorPrimary: '#09090b',
                  colorBackground: '#fafafa',
                  colorText: '#09090b',
                  colorDanger: '#ef4444',
                  fontFamily: 'ui-sans-serif, system-ui, sans-serif',
                  borderRadius: '12px',
                },
              },
            }}
          >
            <StripePaymentForm
              confirmedPrice={confirmedBookingPrice ?? { price: priceCalc.total ?? 0, currency: 'GBP' }}
              onProcessing={() => setStep('processing')}
              onSuccess={handlePaymentSuccess}
              onError={(msg) => { setApiError(msg); setStep('error'); }}
              onBack={() => setStep('contact')}
            />
          </Elements>
          </div>
        )}

        {/* ── Processing ── */}
        {step === 'processing' && <ProcessingScreen />}

        {/* ── Success ── */}
        {step === 'success' && (
          <div className="flex-1 flex flex-col items-center justify-center py-10 px-6 sm:px-8 gap-5 text-center">
            <div className="relative w-20 h-20">
              <div className="absolute inset-0 rounded-full bg-emerald-50 border-2 border-emerald-100" />
              <div className="absolute inset-0 flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10 text-emerald-500" />
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-2xl font-bold text-zinc-950">Booking Confirmed!</p>
              <p className="text-sm text-zinc-500 max-w-xs leading-relaxed">
                Thank you, <span className="font-semibold text-zinc-700">{contact.name || 'valued guest'}</span>. A confirmation has been sent to{' '}
                <span className="font-semibold text-zinc-700">{contact.email || 'your email'}</span>.
              </p>
            </div>

            <div className="w-full bg-zinc-50 border border-zinc-200 rounded-2xl p-4 space-y-3">
              <div className="text-center pb-3 border-b border-zinc-100">
                <span className="text-[9px] uppercase tracking-wider font-bold text-zinc-400 block mb-1">Booking Reference</span>
                <span className="text-base font-black text-zinc-950 font-mono tracking-wide">{bookingResult?.ref}</span>
              </div>
              <div className="pb-3 border-b border-zinc-100">
                {bookingResult?.priceBreakdown?.baseFare != null && (bookingResult.priceBreakdown.taxes ?? []).length > 0 ? (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-zinc-500">
                      <span>Base fare</span>
                      <span>£{bookingResult.priceBreakdown.baseFare.toFixed(2)}</span>
                    </div>
                    {(bookingResult.priceBreakdown.taxes ?? []).map((t) => (
                      <div key={t.name} className="flex justify-between text-xs text-zinc-500">
                        <span>{t.name} ({t.percentage}%)</span>
                        <span>£{t.amount.toFixed(2)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between pt-1.5 border-t border-zinc-200">
                      <span className="text-[9px] uppercase tracking-wider font-bold text-zinc-400">Total</span>
                      <span className="text-xl font-black text-zinc-950">£{bookingResult.price.toFixed(2)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="text-center">
                    <span className="text-[9px] uppercase tracking-wider font-bold text-zinc-400 block mb-1">Confirmed Price</span>
                    <span className="text-xl font-black text-zinc-950">£{bookingResult?.price.toFixed(2)}</span>
                  </div>
                )}
              </div>
              <div className="text-left space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <div className="w-2 h-2 rounded-full bg-zinc-900 mt-1.5 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[9px] uppercase tracking-wider font-bold text-zinc-400 block">Pickup</span>
                    <span className="text-xs font-medium text-zinc-900 break-words">{state.pickupAddress}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 pt-1 border-t border-zinc-100">
                  <span>{state.pickupDate}</span>
                  <span>·</span>
                  <span>{state.pickupTime}</span>
                  <span>·</span>
                  <span className="font-semibold text-zinc-700">{vehicle.name}</span>
                </div>
              </div>
            </div>

            <button onClick={() => router.push('/')}
              className="w-full py-3.5 rounded-2xl bg-zinc-950 text-white text-sm font-bold tracking-wide hover:bg-zinc-800 transition-colors shadow-lg">
              Back to Home
            </button>
          </div>
        )}

        {/* ── Error ── */}
        {step === 'error' && (
          <div className="flex-1 flex flex-col items-center justify-center py-10 px-6 sm:px-8 gap-5 text-center">
            <div className="w-16 h-16 rounded-full bg-red-50 border-2 border-red-100 flex items-center justify-center">
              <X className="w-8 h-8 text-red-400" />
            </div>
            <div className="space-y-2">
              <p className="text-xl font-bold text-zinc-950">Booking Failed</p>
              <p className="text-sm text-zinc-500 max-w-xs leading-relaxed">{apiError}</p>
            </div>
            <button
              onClick={() => { setApiError(''); setStep(clientSecret ? 'payment' : 'contact'); }}
              className="w-full py-3.5 rounded-2xl bg-zinc-950 text-white text-sm font-bold tracking-wide hover:bg-zinc-800 transition-colors shadow-lg"
            >
              Try Again
            </button>
          </div>
        )}

        {/* ── Contact footer CTA ── */}
        {step === 'contact' && (
          <div className="shrink-0 px-5 sm:px-7 py-4 bg-zinc-50 border-t border-zinc-100 flex items-center gap-3">
            <button onClick={handleContactNext} disabled={contactLoading}
              className="flex-1 py-3 rounded-xl bg-zinc-950 text-white text-sm font-bold tracking-wide hover:bg-zinc-800 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-md disabled:opacity-70 disabled:cursor-not-allowed disabled:active:scale-100">
              {contactLoading ? (
                <>
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                    <path className="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Setting up payment…
                </>
              ) : (
                <>
                  Continue to Payment
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        )}

        {/* Payment footer (Back + Pay) is rendered inside StripePaymentForm */}

      </div>
    </div>
  );
};
