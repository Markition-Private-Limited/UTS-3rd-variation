'use client';

import React, { useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import { Vehicle, ServiceType } from '@/types/booking';
import { calculatePrice } from '@/data/fleet';

type ActiveTax = { name: string; percentage: number };

interface PriceBreakdownProps {
  serviceType: ServiceType;
  selectedVehicle: Vehicle;
  distanceKm?: number;
  durationHours: number;
  flatFare?: number;
  twoWay?: boolean;
}

export const PriceBreakdown: React.FC<PriceBreakdownProps> = ({
  serviceType,
  selectedVehicle,
  distanceKm,
  durationHours,
  flatFare,
  twoWay,
}) => {
  const calculation = calculatePrice(serviceType, selectedVehicle, { distanceKm, durationHours, flatFare, twoWay });

  const [activeTaxes, setActiveTaxes] = useState<ActiveTax[]>([]);

  useEffect(() => {
    fetch('/api/taxes')
      .then((r) => r.json())
      .then((d) => setActiveTaxes(d.taxes ?? []))
      .catch(() => { /* silent — no taxes shown on error */ });
  }, []);

  const baseFare = calculation.baseFare;
  const taxLines = baseFare != null
    ? activeTaxes.map((t) => ({
        name: t.name,
        percentage: t.percentage,
        amount: Math.round(baseFare * t.percentage / 100 * 100) / 100,
      }))
    : [];
  const taxTotal = taxLines.reduce((s, t) => s + t.amount, 0);
  const grandTotal = baseFare != null ? Math.round((baseFare + taxTotal) * 100) / 100 : calculation.total;

  return (
    <section className="mb-14 border-t border-zinc-200/80 pt-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
        <h2 className="text-[24px] font-light leading-[115%] tracking-[-0.03em] text-neutral-900 sm:text-[28px]">Price <span className="font-semibold">Breakdown</span></h2>
        <span className="text-[11px] font-medium text-zinc-500 bg-zinc-100 px-2.5 py-1 rounded-md">
          UTS rate card · GBP
        </span>
      </div>

      <div className="bg-white border border-zinc-200/90 rounded-2xl p-5 sm:p-6 shadow-sm mb-6 divide-y divide-zinc-100">
        {(serviceType === 'airport-transfer' || serviceType === 'one-way-transfer') && (
          <>
            <div className="py-3 flex items-center justify-between text-sm">
              <span className="text-zinc-600 font-normal">{selectedVehicle.name} base fare</span>
              <span className="font-semibold text-zinc-900">
                {calculation.baseFare !== null ? `£${calculation.baseFare.toFixed(2)}` : 'To be confirmed'}
              </span>
            </div>
            {taxLines.map((t) => (
              <div key={t.name} className="py-3 flex items-center justify-between text-sm">
                <span className="text-zinc-500 font-normal">{t.name} ({t.percentage}%)</span>
                <span className="font-semibold text-zinc-700">£{t.amount.toFixed(2)}</span>
              </div>
            ))}
            <div className="pt-4 pb-1 flex items-baseline justify-between">
              <span className="text-base font-bold text-zinc-950">Total</span>
              <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950">
                {grandTotal !== null ? `£${grandTotal.toFixed(2)}` : 'Price to be confirmed'}
              </span>
            </div>
          </>
        )}

        {serviceType === 'city-to-city' && (
          <>
            <div className="py-3 flex items-center justify-between text-sm">
              <span className="text-zinc-600 font-normal">Fixed intercity flat fare · {selectedVehicle.name}</span>
              <span className="font-semibold text-zinc-900">
                {calculation.baseFare !== null ? `£${calculation.baseFare.toFixed(2)}` : 'To be confirmed'}
              </span>
            </div>
            {taxLines.map((t) => (
              <div key={t.name} className="py-3 flex items-center justify-between text-sm">
                <span className="text-zinc-500 font-normal">{t.name} ({t.percentage}%)</span>
                <span className="font-semibold text-zinc-700">£{t.amount.toFixed(2)}</span>
              </div>
            ))}
            <div className="pt-4 pb-1 flex items-baseline justify-between">
              <span className="text-base font-bold text-zinc-950">Total · Fixed fare</span>
              <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950">
                {grandTotal !== null ? `£${grandTotal.toFixed(2)}` : 'Price to be confirmed'}
              </span>
            </div>
          </>
        )}

        {(serviceType === 'day-booking' || serviceType === 'sightseeing-chauffeur') && (
          <>
            <div className="py-3 flex items-center justify-between text-sm">
              <span className="text-zinc-600 font-normal">
                {serviceType === 'day-booking' ? 'Day Chauffeur' : 'Sightseeing Chauffeur'} Base Fare ({durationHours} hours{twoWay ? ' × 2, two way' : ''})
              </span>
              <span className="font-semibold text-zinc-900">
                {calculation.baseFare !== null ? `£${calculation.baseFare.toFixed(2)}` : 'To be confirmed'}
              </span>
            </div>
            {taxLines.map((t) => (
              <div key={t.name} className="py-3 flex items-center justify-between text-sm">
                <span className="text-zinc-500 font-normal">{t.name} ({t.percentage}%)</span>
                <span className="font-semibold text-zinc-700">£{t.amount.toFixed(2)}</span>
              </div>
            ))}
            <div className="pt-4 pb-1 flex items-baseline justify-between">
              <span className="text-base font-bold text-zinc-950">Total · GBP</span>
              <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950">
                {grandTotal !== null ? `£${grandTotal.toFixed(2)}` : 'Price to be confirmed'}
              </span>
            </div>
          </>
        )}
      </div>

    </section>
  );
};
