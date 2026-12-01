'use client';

import LocationInput from '@/components/ui/LocationInput';
import PlacesInput from '@/components/ui/PlacesInput';
import React, { useEffect, useRef, useState } from 'react';
import {
  MapPin, Plane, ChevronDown, Check,
} from 'lucide-react';
import { BookingState, Vehicle } from '@/types/booking';
import { calculatePrice } from '@/data/fleet';
import { addHours } from '@/lib/booking';
import PillButtonContent from '@/components/ui/PillButtonContent';

function SidebarSelect<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', handler); document.removeEventListener('keydown', esc); };
  }, [open]);

  const selected = options.find((o) => o.value === value);

  return (
    <div ref={ref} className="relative">
      <label className="block text-[11px] text-zinc-500 mb-1.5">{label}</label>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 bg-white border border-zinc-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-zinc-900 hover:border-zinc-400 transition-colors focus:outline-none focus:ring-2 focus:ring-zinc-900/20"
      >
        <span>{selected?.label ?? '—'}</span>
        <ChevronDown className={`w-4 h-4 text-zinc-400 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute z-50 bottom-full mb-1.5 w-full rounded-xl border border-zinc-200 bg-white shadow-xl shadow-zinc-200/60 overflow-hidden">
          <div className="max-h-52 overflow-y-auto py-1">
            {options.map((o) => {
              const active = o.value === value;
              return (
                <button
                  key={String(o.value)}
                  type="button"
                  onClick={() => { onChange(o.value); setOpen(false); }}
                  className={`w-full flex items-center justify-between px-3.5 py-2 text-sm transition-colors text-left ${
                    active
                      ? 'bg-zinc-950 text-white font-semibold'
                      : 'text-zinc-800 hover:bg-zinc-50'
                  }`}
                >
                  <span>{o.label}</span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface BookingSidebarProps {
  state: BookingState;
  selectedVehicle: Vehicle;
  onUpdateState: (updates: Partial<BookingState>) => void;
  onContinue: () => void;
}

const LUGGAGE_PRESETS: { key: string; label: string; count: number; type: BookingState['luggageType'] }[] = [
  { key: 'none',       label: 'No luggage',       count: 0, type: 'carry-on' },
  { key: '2-carry-on', label: '2 × Carry-on',     count: 2, type: 'carry-on' },
  { key: '2-check-in', label: '2 × Check-in',     count: 2, type: 'check-in' },
  { key: '1-large',    label: '1 × Large Check-in', count: 1, type: 'large'  },
];

export const BookingSidebar: React.FC<BookingSidebarProps> = ({
  state,
  selectedVehicle,
  onUpdateState,
  onContinue,
}) => {
  const [editingPickup, setEditingPickup] = useState(false);
  const [editingDropoff, setEditingDropoff] = useState(false);

  // Live price estimate for airport-transfer — fetched from the server using
  // the real Google Routes API so the distance reflects the actual addresses.
  type EstimateTaxLine = { name: string; percentage: number; amount: number };
  const [estimate, setEstimate] = useState<{
    price: number;
    distanceKm?: number;
    ratePerKm?: number;
    baseFare?: number;
    taxes?: EstimateTaxLine[];
  } | null>(null);
  const [estimating, setEstimating] = useState(false);

  useEffect(() => {
    if (state.serviceType !== 'airport-transfer') return;
    const pickup  = state.pickupAddress.trim();
    const dropoff = state.destinationAddress.trim();
    if (pickup.length < 5 || dropoff.length < 5) { setEstimate(null); return; }
    setEstimating(true);
    const params = new URLSearchParams({
      serviceType: 'airport-transfer',
      vehicleSlug: selectedVehicle.id,
      pickup,
      dropoff,
    });
    const timer = setTimeout(() => {
      fetch(`/api/bookings/estimate?${params}`)
        .then((r) => r.json())
        .then((data) => {
          if (data.ok) {
            setEstimate({
              price: data.price,
              distanceKm: data.distanceKm,
              ratePerKm: data.breakdown?.ratePerUnit,
              baseFare: data.breakdown?.baseFare,
              taxes: data.breakdown?.taxes ?? [],
            });
            if (typeof data.distanceKm === 'number') {
              onUpdateState({ sampleDistanceKm: data.distanceKm });
            }
          } else {
            setEstimate(null);
          }
        })
        .catch(() => setEstimate(null))
        .finally(() => setEstimating(false));
    }, 800);
    return () => clearTimeout(timer);
  }, [state.serviceType, state.pickupAddress, state.destinationAddress, selectedVehicle.id]);

  const priceCalc = calculatePrice(state.serviceType, selectedVehicle, {
    distanceKm: state.sampleDistanceKm ?? undefined,
    durationHours: state.durationHours,
    flatFare: state.flatFare,
  });

  const isMinHoursValid = state.serviceType === 'airport-transfer' || state.serviceType === 'city-to-city' || state.durationHours >= 4;
  const isAirport = state.serviceType === 'airport-transfer';

  const passengerOptions = Array.from({ length: 10 }, (_, i) => i + 1);

  const currentLuggageKey =
    state.luggageCount === 0 ? 'none' : `${state.luggageCount}-${state.luggageType}`;
  const matchedPreset = LUGGAGE_PRESETS.find((p) => p.key === currentLuggageKey) ?? LUGGAGE_PRESETS[0];

  const passengerOverCapacity = state.passengers > selectedVehicle.passengers;
  const luggageOverCapacity   = state.luggageCount > selectedVehicle.luggage;
  const capacityError = passengerOverCapacity || luggageOverCapacity;

  const renderPassengersLuggage = (boldHeading: boolean) => (
    <div className="space-y-3">
      <div>
        {boldHeading ? (
          <span className="text-[11px] font-bold text-zinc-800 block">Passengers &amp; Luggage</span>
        ) : (
          <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 block">Passengers &amp; Luggage</span>
        )}
      </div>
      <SidebarSelect
        label="Passengers"
        value={state.passengers}
        options={passengerOptions.map((n) => ({ value: n, label: `${n} passenger${n === 1 ? '' : 's'}` }))}
        onChange={(n) => onUpdateState({ passengers: n })}
      />
      {passengerOverCapacity && (
        <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          This vehicle fits up to {selectedVehicle.passengers} passenger{selectedVehicle.passengers === 1 ? '' : 's'}. Please choose a larger vehicle or reduce the count.
        </p>
      )}
      <SidebarSelect
        label="Luggage"
        value={matchedPreset.key}
        options={LUGGAGE_PRESETS.map((p) => ({ value: p.key, label: p.label }))}
        onChange={(key) => {
          const preset = LUGGAGE_PRESETS.find((p) => p.key === key) ?? LUGGAGE_PRESETS[0];
          onUpdateState({ luggageCount: preset.count, luggageType: preset.type });
        }}
      />
      {luggageOverCapacity && (
        <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          This vehicle holds up to {selectedVehicle.luggage} bag{selectedVehicle.luggage === 1 ? '' : 's'}. Please choose a larger vehicle or reduce luggage.
        </p>
      )}
    </div>
  );

  const hasDateTime = !!state.pickupDate && !!state.pickupTime;
  const canContinue = isMinHoursValid && hasDateTime && !capacityError;

  const actions = (
    <div className="space-y-2">
      {!hasDateTime && (
        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-center">
          Please select a date and time to continue.
        </p>
      )}
      <button type="button" disabled={!canContinue} onClick={onContinue}
        className={`group relative overflow-hidden w-full py-3.5 px-4 rounded-xl text-xs sm:text-sm font-bold tracking-wide shadow-md flex items-center justify-center border-[1.5px] border-transparent transition-all duration-500 disabled:pointer-events-none ${
          canContinue ? 'bg-zinc-950 hover:border-white/30 text-white cursor-pointer' : 'bg-zinc-300 text-zinc-500 cursor-not-allowed'
        }`}>
        {canContinue ? (
          <PillButtonContent fill="white">Continue to Booking</PillButtonContent>
        ) : (
          <span>Continue to Booking</span>
        )}
      </button>
    </div>
  );

  return (
    <aside data-lenis-prevent className="no-scrollbar overscroll-contain w-full shrink-0 lg:sticky lg:top-[72px] lg:h-[calc(100vh-88px)] lg:w-[360px] lg:self-start lg:overflow-hidden xl:w-[390px]">
      <div className="bg-white border border-zinc-200/90 rounded-2xl shadow-sm lg:flex lg:flex-col lg:h-full lg:overflow-hidden">

        {isAirport ? (
          <>
          <div className="divide-y divide-zinc-100 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden">
            {/* Route Map */}
            <div className="relative bg-[#f4f4f7] p-2.5 border-b border-zinc-200/70 lg:shrink-0">
              {(() => {
                const pickup  = state.pickupAddress.trim();
                const dropoff = state.destinationAddress.trim();
                const embedKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY
                const mapSrc  = embedKey && pickup.length >= 5 && dropoff.length >= 5
                  ? `https://www.google.com/maps/embed/v1/directions?key=${embedKey}&origin=${encodeURIComponent(pickup)}&destination=${encodeURIComponent(dropoff)}&mode=driving`
                  : null;
                return (
                  <div className="relative rounded-xl overflow-hidden border border-zinc-300/60 p-3 flex flex-col justify-between" style={{minHeight: '12rem'}}>
                    {/* Fallback gradient always present; map image loads on top */}
                    <div className="absolute inset-0 bg-gradient-to-br from-zinc-100 to-zinc-200" />
                    {mapSrc && (
                      <iframe
                        src={mapSrc}
                        title="Route map"
                        className="absolute inset-0 w-full h-full border-0"
                        loading="lazy"
                      />
                    )}
                    {/* Subtle vignette so label cards stay legible over any map tile */}
                    <div className="absolute inset-0 bg-gradient-to-b from-black/5 via-transparent to-black/20 pointer-events-none" />
                    <div className="relative z-20 flex justify-between items-start">
                      <div className="bg-white/95 backdrop-blur-xs border border-zinc-300 shadow-sm rounded-lg p-1.5 text-[10px] max-w-[130px]">
                        <span className="text-[9px] uppercase font-bold text-zinc-400 block tracking-wider">Drop-off</span>
                        <span className="font-semibold text-zinc-900 truncate block">
                          {state.destinationAddress ? state.destinationAddress.slice(0, 20) + (state.destinationAddress.length > 20 ? '…' : '') : '—'}
                        </span>
                      </div>
                      <div className="bg-zinc-950 text-white border border-zinc-800 shadow-sm rounded-lg p-1.5 text-[10px] max-w-[130px] text-right">
                        <span className="text-[9px] uppercase font-bold text-zinc-400 block tracking-wider">Pickup</span>
                        <span className="font-semibold text-white truncate block">
                          {state.pickupAddress ? state.pickupAddress.slice(0, 20) + (state.pickupAddress.length > 20 ? '…' : '') : '—'}
                        </span>
                      </div>
                    </div>
                    <div className="relative z-20 self-center bg-zinc-950 text-white px-3 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 shadow-md">
                      <Plane className="w-3 h-3 text-zinc-300" />
                      <span>{estimating ? 'Calculating…' : estimate ? `${estimate.distanceKm ?? '?'} km` : 'Airport Transfer'}</span>
                    </div>
                    <div className="relative z-20 flex items-center justify-between text-[9px] text-white/70 font-medium drop-shadow">
                      <span>Route overview</span>
                      <span>© Google Maps</span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Price breakdown */}
            <div className="p-3 sm:p-3.5 lg:shrink-0">
              <div className="bg-zinc-50 rounded-xl border border-zinc-200/80 p-3 text-xs text-zinc-600 space-y-1">
                {estimating ? (
                  <div className="flex items-center gap-2 py-1 text-zinc-400">
                    <div className="w-3 h-3 rounded-full border border-zinc-300 border-t-zinc-600 animate-spin shrink-0" />
                    <span>Calculating price…</span>
                  </div>
                ) : estimate ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span>
                        {estimate.ratePerKm != null && estimate.distanceKm != null
                          ? `£${estimate.ratePerKm.toFixed(2)}/km · ${estimate.distanceKm} km`
                          : 'Base fare'}
                      </span>
                      <span className="font-semibold text-zinc-900">
                        £{(estimate.baseFare ?? estimate.price).toFixed(2)}
                      </span>
                    </div>
                    {(estimate.taxes ?? []).map((t) => (
                      <div key={t.name} className="flex items-center justify-between text-xs text-zinc-500 mt-1">
                        <span>{t.name} ({t.percentage}%)</span>
                        <span>£{t.amount.toFixed(2)}</span>
                      </div>
                    ))}
                    <div className="pt-1.5 mt-1 border-t border-zinc-200 flex items-center justify-between">
                      <span className="font-bold text-zinc-950">Total</span>
                      <span className="font-extrabold text-zinc-950 text-sm">£{estimate.price.toFixed(2)}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span>Base fare</span>
                      <span className="font-semibold text-zinc-900">{priceCalc.baseFare !== null ? `£${priceCalc.baseFare.toFixed(2)}` : 'To be confirmed'}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Booking fee</span>
                      <span className="font-semibold text-zinc-900">£{priceCalc.bookingFee.toFixed(2)}{priceCalc.bookingFee === 0 ? ' (not configured)' : ''}</span>
                    </div>
                    <div className="pt-1.5 mt-1 border-t border-zinc-200 flex items-center justify-between">
                      <span className="font-bold text-zinc-950">Total</span>
                      <span className="font-extrabold text-zinc-950 text-sm">
                        {priceCalc.total !== null ? `£${priceCalc.total.toFixed(2)}` : 'To be confirmed'}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Pickup / Drop-off */}
            <div className="p-3 sm:p-3.5 space-y-2.5 lg:shrink-0">
              <span className="text-[11px] font-bold text-zinc-800 block">Pickup / Drop-off</span>
              <div className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-full bg-zinc-100 flex items-center justify-center shrink-0 mt-0.5">
                  <div className="w-2 h-2 rounded-full bg-zinc-950" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 block">Pickup address</span>
                  <p className="text-xs font-medium text-zinc-900 truncate">{state.pickupAddress}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-full bg-zinc-100 flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-zinc-700" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 block">Airport &amp; terminal</span>
                  <p className="text-xs font-medium text-zinc-900 truncate">{state.destinationAddress}</p>
                </div>
              </div>
            </div>

            {/* Vehicle */}
            <div className="p-3 sm:p-3.5 lg:shrink-0">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-400">Selected Vehicle</span>
                <span className="text-xs font-bold text-zinc-950">
                  {estimating ? 'Calculating…' : estimate ? `£${estimate.price.toFixed(2)}` : priceCalc.total !== null ? `£${priceCalc.total.toFixed(2)}` : 'Price to be confirmed'}
                </span>
              </div>
              <div className="flex items-center gap-3 bg-zinc-50 p-2.5 rounded-xl border border-zinc-200/80">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={selectedVehicle.image.replace('-1.webp', '-1-thumb.webp')} alt={selectedVehicle.name} className="w-16 h-12 rounded-lg object-cover border border-zinc-200 shrink-0" />
                <div className="min-w-0 flex-1">
                  <h5 className="font-bold text-xs text-zinc-950 truncate">{selectedVehicle.name}</h5>
                  <p className="text-[11px] text-zinc-500 truncate">{selectedVehicle.modelExample}</p>
                </div>
              </div>
            </div>

            {/* Passengers & Luggage + instructions */}
            <div className="p-3.5 sm:p-4 space-y-3 lg:shrink-0">
              {renderPassengersLuggage(true)}
              <div>
                <label className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 block mb-1">Additional pickup instructions (optional)</label>
                <input type="text" placeholder="e.g. entrance or luggage details" value={state.specialInstructions}
                  onChange={(e) => onUpdateState({ specialInstructions: e.target.value })}
                  className="w-full text-[16px] sm:text-xs bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-2 text-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-950 placeholder:text-zinc-400" />
              </div>
            </div>

          </div>
            <div className="p-3.5 sm:p-4 bg-zinc-50/50 lg:shrink-0 border-t border-zinc-100">
              {actions}
            </div>
          </>
        ) : (
          <>
          <div className="divide-y divide-zinc-100 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden">
            {/* Route Map — shown when both pickup and destination are set */}
            {(() => {
              const pickup = state.pickupAddress.trim();
              const dropoff = state.destinationAddress.trim();
              if (pickup.length < 5 || dropoff.length < 5) return null;
              const embedKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY;
              const mapSrc = embedKey
                ? `https://www.google.com/maps/embed/v1/directions?key=${embedKey}&origin=${encodeURIComponent(pickup)}&destination=${encodeURIComponent(dropoff)}&mode=driving`
                : null;
              return (
                <div className="relative bg-[#f4f4f7] p-2.5 border-b border-zinc-200/70 lg:shrink-0">
                  <div className="relative rounded-xl overflow-hidden border border-zinc-300/60 p-3 flex flex-col justify-between" style={{minHeight: '10rem'}}>
                    <div className="absolute inset-0 bg-gradient-to-br from-zinc-100 to-zinc-200" />
                    {mapSrc && (
                      <iframe src={mapSrc} title="Route map" className="absolute inset-0 w-full h-full border-0" loading="lazy" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-b from-black/5 via-transparent to-black/20 pointer-events-none" />
                    <div className="relative z-20 flex justify-between items-start">
                      <div className="bg-white/95 backdrop-blur-xs border border-zinc-300 shadow-sm rounded-lg p-1.5 text-[10px] max-w-[130px]">
                        <span className="text-[9px] uppercase font-bold text-zinc-400 block tracking-wider">Drop-off</span>
                        <span className="font-semibold text-zinc-900 truncate block">{dropoff.slice(0, 20)}{dropoff.length > 20 ? '…' : ''}</span>
                      </div>
                      <div className="bg-zinc-950 text-white border border-zinc-800 shadow-sm rounded-lg p-1.5 text-[10px] max-w-[130px] text-right">
                        <span className="text-[9px] uppercase font-bold text-zinc-400 block tracking-wider">Pickup</span>
                        <span className="font-semibold text-white truncate block">{pickup.slice(0, 20)}{pickup.length > 20 ? '…' : ''}</span>
                      </div>
                    </div>
                    <div className="relative z-20 self-center bg-zinc-950 text-white px-3 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 shadow-md">
                      <MapPin className="w-3 h-3 text-zinc-300" />
                      <span>Route Overview</span>
                    </div>
                    <div className="relative z-20 flex items-center justify-between text-[9px] text-white/70 font-medium drop-shadow">
                      <span>Route overview</span>
                      <span>© Google Maps</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Service heading + price */}
            <div className="p-4 sm:p-5">
              <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 block">
                {state.serviceType === 'day-booking' ? 'Day Chauffeur' : state.serviceType === 'sightseeing-chauffeur' ? 'Sightseeing Chauffeur' : state.serviceType === 'city-to-city' ? 'City to City' : 'Hourly Chauffeur'}
              </span>
              <div className="flex items-start justify-between mt-1">
                <h4 className="text-xl font-bold text-zinc-950">
                  {state.serviceType === 'day-booking' ? 'At your disposal' : state.serviceType === 'city-to-city' ? 'Fixed route fare' : 'By the hour'}
                </h4>
                <span className="text-xl font-extrabold text-zinc-950 shrink-0">
                  {priceCalc.total !== null ? `£${priceCalc.total.toFixed(2)}` : 'To be confirmed'}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 mt-0.5">GBP · UTS rates apply</p>
            </div>

            {/* Vehicle */}
            <div className="p-4 sm:p-5">
              <div className="flex items-center gap-3 bg-zinc-50 p-2.5 rounded-xl border border-zinc-200/80">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={selectedVehicle.image.replace('-1.webp', '-1-thumb.webp')} alt={selectedVehicle.name} className="w-16 h-12 rounded-lg object-cover border border-zinc-200 shrink-0" />
                <div className="min-w-0 flex-1">
                  <h5 className="font-bold text-xs text-zinc-950 truncate">{selectedVehicle.name}</h5>
                  <p className="text-[11px] text-zinc-500 truncate">{selectedVehicle.modelExample}</p>
                  <p className="text-[10px] text-zinc-400 truncate">Indicative: {selectedVehicle.passengers} passengers · {selectedVehicle.luggage} bags</p>
                </div>
              </div>
            </div>

            {/* Pickup Details */}
            <div className="p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-zinc-800">Pickup Details</span>
              </div>

              <div>
                <span className="text-[11px] text-zinc-500 block">Pickup address</span>
                <p className="text-xs font-medium text-zinc-900">{state.pickupAddress}</p>
              </div>

              <div>
                <span className="text-[11px] text-zinc-500 block">Date &amp; Pickup Time</span>
                <p className="text-xs font-medium text-zinc-900">{state.pickupDate} · {state.pickupTime}</p>
                {state.serviceType !== 'city-to-city' && (
                  <p className="text-xs text-zinc-600 mt-0.5">{state.durationHours} hours · Estimated end {addHours(state.pickupTime, state.durationHours)}</p>
                )}
              </div>

              <div>
                {state.serviceType === 'sightseeing-chauffeur' ? (
                  <>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] text-zinc-500">Drop-off address</span>
                      <button type="button" onClick={() => setEditingDropoff((v) => !v)} className="text-[11px] font-semibold text-zinc-600 underline hover:text-zinc-950">Edit</button>
                    </div>
                    {editingDropoff ? (
                      <div className="mt-1 flex gap-2">
                        <PlacesInput value={state.destinationAddress} onChange={(v) => onUpdateState({ destinationAddress: v })} popClassName="!bg-zinc-900/95"
                          londonOnly
                          className="w-full text-[16px] sm:text-xs border border-zinc-300 rounded px-2 py-1" />
                        <button onClick={() => setEditingDropoff(false)} className="text-[11px] bg-zinc-950 text-white px-2 py-1 rounded shrink-0">Done</button>
                      </div>
                    ) : (
                      <p className="text-xs font-medium text-zinc-900">{state.destinationAddress || <span className="text-amber-600 font-semibold">Required — please set a drop-off</span>}</p>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] text-zinc-500">Final destination</span>
                    </div>
                    <p className="text-xs font-bold text-zinc-900">{state.destinationAddress || 'Flexible itinerary — not specified'}</p>
                  </>
                )}
              </div>
            </div>

            {/* Price breakdown */}
            <div className="px-4 pb-4 sm:px-5 sm:pb-5">
              <div className="bg-zinc-50 rounded-xl border border-zinc-200/80 p-3.5 text-xs text-zinc-600 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span>
                    {state.serviceType === 'city-to-city'
                      ? `Fixed intercity fare · ${state.pickupCity ?? ''} → ${state.dropoffCity ?? ''}`
                      : state.serviceType === 'hourly-chauffeur' && priceCalc.ratePerUnit !== null
                      ? `£${priceCalc.ratePerUnit.toFixed(2)} × ${state.durationHours} hrs`
                      : `Base fare · ${state.durationHours} hrs`}
                  </span>
                  <span className="font-semibold text-zinc-900">{priceCalc.baseFare !== null ? `£${priceCalc.baseFare.toFixed(2)}` : 'TBC'}</span>
                </div>
                <div className="pt-1.5 mt-1 border-t border-zinc-200 flex items-center justify-between">
                  <span className="font-bold text-zinc-950">Total</span>
                  <span className="font-extrabold text-zinc-950 text-sm">
                    {priceCalc.total !== null ? `£${priceCalc.total.toFixed(2)}` : 'To be confirmed'}
                  </span>
                </div>
              </div>
            </div>

            {/* Passengers & Luggage */}
            <div className="p-4 sm:p-5">
              {renderPassengersLuggage(true)}
            </div>
          </div>

            <div className="p-3.5 sm:p-4 space-y-2.5 bg-zinc-50/50 lg:shrink-0 border-t border-zinc-100">
              {actions}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
