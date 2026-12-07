'use client';

import React from 'react';
import { BookingState, Vehicle } from '@/types/booking';
import { VehicleSelector } from '@/components/booking/VehicleSelector';
import { ShowcaseCarousel } from '@/components/booking/ShowcaseCarousel';
import { WhatsIncluded } from '@/components/booking/WhatsIncluded';
import { CapacityLuggage } from '@/components/booking/CapacityLuggage';
import { PriceBreakdown } from '@/components/booking/PriceBreakdown';

interface OneWayTransferPageProps {
  state: BookingState;
  fleet: Vehicle[];
  selectedVehicle: Vehicle;
  onSelectVehicle: (id: string) => void;
  onUpdateState: (updates: Partial<BookingState>) => void;
}

export const OneWayTransferPage: React.FC<OneWayTransferPageProps> = ({
  state, fleet, selectedVehicle, onSelectVehicle, onUpdateState,
}) => {
  return (
    <div className="flex-1 min-w-0">
      <div className="mb-10">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-zinc-500 uppercase tracking-widest mb-2">
          <span>UTS Point to Point</span><span>·</span><span>One Way</span>
        </div>
        <h1 className="mb-3 text-[30px] font-light leading-[115%] tracking-[-0.03em] text-neutral-900 sm:text-[36px] lg:text-[42px]">
          One Way, <span className="font-semibold">Door to Door.</span>
        </h1>
        <p className="text-sm sm:text-base text-zinc-600 max-w-2xl font-normal leading-relaxed">
          Travel from point A to point B anywhere in the UK, with a professional chauffeur.
        </p>
      </div>

      <VehicleSelector vehicles={fleet} selectedVehicleId={state.selectedVehicleId} onSelectVehicle={onSelectVehicle}
        serviceType="one-way-transfer" distanceKm={state.sampleDistanceKm ?? undefined} durationHours={state.durationHours} />

      <ShowcaseCarousel serviceType="one-way-transfer" selectedVehicle={selectedVehicle} />
      <WhatsIncluded serviceType="one-way-transfer" />
      <CapacityLuggage selectedVehicle={selectedVehicle} currentLuggageType={state.luggageType}
        onLuggageTypeChange={(t) => onUpdateState({ luggageType: t })} serviceType="one-way-transfer" />
      <PriceBreakdown serviceType="one-way-transfer" selectedVehicle={selectedVehicle}
        distanceKm={state.sampleDistanceKm ?? undefined} durationHours={state.durationHours} />
    </div>
  );
};
