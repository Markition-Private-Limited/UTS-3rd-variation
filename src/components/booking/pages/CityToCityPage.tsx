'use client';

import React, { useEffect, useState } from 'react';
import { BookingState, Vehicle } from '@/types/booking';
import { VehicleSelector } from '@/components/booking/VehicleSelector';
import { ShowcaseCarousel } from '@/components/booking/ShowcaseCarousel';
import { WhatsIncluded } from '@/components/booking/WhatsIncluded';
import { CapacityLuggage } from '@/components/booking/CapacityLuggage';
import { PriceBreakdown } from '@/components/booking/PriceBreakdown';

interface CityToCityPageProps {
  state: BookingState;
  fleet: Vehicle[];
  selectedVehicle: Vehicle;
  onSelectVehicle: (id: string) => void;
  onUpdateState: (updates: Partial<BookingState>) => void;
}

export const CityToCityPage: React.FC<CityToCityPageProps> = ({
  state, fleet, selectedVehicle, onSelectVehicle, onUpdateState,
}) => {
  const [flatFares, setFlatFares] = useState<Record<string, number | null>>({});

  const pickupCity = state.pickupCity ?? '';
  const dropoffCity = state.dropoffCity ?? '';

  // Derive the slug from cities when the hero form wasn't used (direct navigation)
  const routeSlug = state.routeSlug ||
    (pickupCity && dropoffCity
      ? pickupCity === 'London'
        ? `london-${dropoffCity.toLowerCase().replace(/\s+/g, '-')}`
        : `london-${pickupCity.toLowerCase().replace(/\s+/g, '-')}`
      : '');

  useEffect(() => {
    if (!routeSlug) return;
    setFlatFares({});
    fleet.forEach((v) => {
      const params = new URLSearchParams({
        serviceType: 'city-to-city',
        vehicleSlug: v.id,
        pickup: state.pickupAddress || pickupCity,
        dropoff: state.destinationAddress || dropoffCity,
        routeSlug,
      });
      fetch(`/api/bookings/estimate?${params}`)
        .then((r) => r.json())
        .then((data) => {
          setFlatFares((prev) => ({ ...prev, [v.id]: data.ok ? data.price : null }));
          if (v.id === selectedVehicle.id && data.ok) {
            onUpdateState({ flatFare: data.price });
          }
        })
        .catch(() => {
          setFlatFares((prev) => ({ ...prev, [v.id]: null }));
        });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSlug, fleet.length]);

  useEffect(() => {
    const fare = flatFares[selectedVehicle.id];
    if (fare !== undefined && fare !== null) {
      onUpdateState({ flatFare: fare });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVehicle.id, flatFares]);

  const routeLabel = pickupCity && dropoffCity ? `${pickupCity} → ${dropoffCity}` : 'City to City';

  return (
    <div className="flex-1 min-w-0">
      <div className="mb-10">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-zinc-500 uppercase tracking-widest mb-2">
          <span>UTS Executive Service</span><span>·</span><span>City to City Transfer</span>
        </div>
        <h1 className="mb-3 text-[30px] font-light leading-[115%] tracking-[-0.03em] text-neutral-900 sm:text-[36px] lg:text-[42px]">
          {pickupCity || 'Pickup'} <span className="text-zinc-400 font-thin">→</span>{' '}
          <span className="font-semibold">{dropoffCity || 'Destination'}</span>
        </h1>
        <p className="text-sm sm:text-base text-zinc-600 max-w-2xl font-normal leading-relaxed">
          Flat-fare intercity transfer — price confirmed at booking, no distance surcharges, no hidden charges.
        </p>
      </div>

      <VehicleSelector
        vehicles={fleet}
        selectedVehicleId={state.selectedVehicleId}
        onSelectVehicle={onSelectVehicle}
        serviceType="city-to-city"
        durationHours={state.durationHours}
        flatFares={flatFares}
      />

      <ShowcaseCarousel serviceType="city-to-city" selectedVehicle={selectedVehicle} />

      <WhatsIncluded serviceType="city-to-city" />

      <CapacityLuggage
        selectedVehicle={selectedVehicle}
        currentLuggageType={state.luggageType}
        onLuggageTypeChange={(t) => onUpdateState({ luggageType: t })}
        serviceType="city-to-city"
      />

      <PriceBreakdown
        serviceType="city-to-city"
        selectedVehicle={selectedVehicle}
        durationHours={state.durationHours}
        flatFare={state.flatFare}
      />
    </div>
  );
};
