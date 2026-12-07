'use client';

import React from 'react';
import { BookingState, Vehicle } from '@/types/booking';
import { VehicleSelector } from '@/components/booking/VehicleSelector';
import { ShowcaseCarousel } from '@/components/booking/ShowcaseCarousel';
import { WhatsIncluded } from '@/components/booking/WhatsIncluded';
import { CapacityLuggage } from '@/components/booking/CapacityLuggage';
import { PriceBreakdown } from '@/components/booking/PriceBreakdown';

interface SightseeingChauffeurPageProps {
  state: BookingState;
  fleet: Vehicle[];
  selectedVehicle: Vehicle;
  onSelectVehicle: (id: string) => void;
  onUpdateState: (updates: Partial<BookingState>) => void;
}

export const SightseeingChauffeurPage: React.FC<SightseeingChauffeurPageProps> = ({
  state, fleet, selectedVehicle, onSelectVehicle, onUpdateState,
}) => {
  return (
    <div className="flex-1 min-w-0">
      <div className="mb-10">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-zinc-500 uppercase tracking-widest mb-2">
          <span>UTS Sightseeing Service</span>
        </div>
        <h1 className="mb-3 text-[30px] font-light leading-[115%] tracking-[-0.03em] text-neutral-900 sm:text-[36px] lg:text-[42px]">
          Discover Any City, <span className="font-semibold">In Comfort.</span>
        </h1>
        <p className="text-sm sm:text-base text-zinc-600 max-w-2xl font-normal leading-relaxed">
          Explore iconic landmarks and hidden gems across any city with a dedicated chauffeur — seamlessly arranged from your first pickup to your final drop-off.
        </p>
      </div>

      <VehicleSelector vehicles={fleet} selectedVehicleId={state.selectedVehicleId} onSelectVehicle={onSelectVehicle}
        serviceType="sightseeing-chauffeur" distanceKm={state.sampleDistanceKm ?? undefined} durationHours={state.durationHours}
        twoWay={state.journeyType === 'two-way'} />

      <ShowcaseCarousel serviceType="sightseeing-chauffeur" selectedVehicle={selectedVehicle} />
      <WhatsIncluded serviceType="sightseeing-chauffeur" />
      <CapacityLuggage selectedVehicle={selectedVehicle} currentLuggageType={state.luggageType}
        onLuggageTypeChange={(t) => onUpdateState({ luggageType: t })} serviceType="sightseeing-chauffeur" />
      <PriceBreakdown serviceType="sightseeing-chauffeur" selectedVehicle={selectedVehicle}
        distanceKm={state.sampleDistanceKm ?? undefined} durationHours={state.durationHours}
        twoWay={state.journeyType === 'two-way'} />
    </div>
  );
};
