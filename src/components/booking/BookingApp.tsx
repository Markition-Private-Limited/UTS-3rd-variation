'use client';

import React, { useState, useEffect } from 'react';
import { BookmarkCheck } from 'lucide-react';
import { useFleet } from '@/hooks/useFleet';
import { DRAFT_KEY, type BookingDraft } from '@/lib/booking';
import { BookingState, ServiceType } from '@/types/booking';
import { BookingHeader } from '@/components/booking/BookingHeader';
import { BookingSidebar } from '@/components/booking/BookingSidebar';
import { FooterSection } from '@/components/footer/FooterSection';
import { BookingFlowModal } from '@/components/booking/BookingFlowModal';
import { AirportTransferPage } from '@/components/booking/pages/AirportTransferPage';
import { DayBookingPage } from '@/components/booking/pages/DayBookingPage';
import { OneWayTransferPage } from '@/components/booking/pages/OneWayTransferPage';
import { SightseeingChauffeurPage } from '@/components/booking/pages/SightseeingChauffeurPage';
import { CityToCityPage } from '@/components/booking/pages/CityToCityPage';

const STORAGE_KEY = 'uts_chauffeur_booking_data';

export default function BookingApp() {
  const [currentService, setCurrentService] = useState<ServiceType>('airport-transfer');

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#/', '').replace('#', '');
      if (hash === 'day-booking' || hash === 'one-way-transfer' || hash === 'airport-transfer' || hash === 'sightseeing-chauffeur' || hash === 'city-to-city') {
        setCurrentService(hash as ServiceType);
      }
    };
    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleServiceChange = (service: ServiceType) => {
    setCurrentService(service);
    setBookingState((prev) => ({ ...prev, selectedVehicleId: '' }));
    window.location.hash = `#/${service}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [bookingState, setBookingState] = useState<BookingState>(() => {
    const defaults: BookingState = {
      serviceType: 'airport-transfer',
      selectedVehicleId: '',
      transferDirection: 'departure',
      sampleDistanceKm: null,
      flightNumber: '',
      airportTerminal: 'Terminal 5 (LHR)',
      pickupAddress: 'The Langham, 1c Portland Place, London W1B 1JA',
      destinationAddress: 'Heathrow Airport · Terminal 5 (LHR)',
      pickupDate: '',
      pickupTime: '',
      durationHours: 6,
      journeyType: 'one-way',
      passengers: 1,
      luggageCount: 0,
      luggageType: 'carry-on',
      specialInstructions: '',
    };
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
      if (saved) return { ...defaults, ...JSON.parse(saved), selectedVehicleId: '' } as BookingState;
    } catch { /* ignore */ }
    return defaults;
  });

  // Details entered in the homepage hero panel arrive here pre-filled.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      sessionStorage.removeItem(DRAFT_KEY);
      const d = JSON.parse(raw) as BookingDraft;
      const service: ServiceType | null =
        d.service === 'day' ? 'day-booking'
        : d.service === 'one-way' ? 'one-way-transfer'
        : d.service === 'transfer' ? 'airport-transfer'
        : d.service === 'sightseeing' ? 'sightseeing-chauffeur'
        : d.service === 'city-to-city' ? 'city-to-city'
        : null;
      if (service) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from sessionStorage on mount
        setCurrentService(service);
        window.location.hash = `#/${service}`;
      }
      const date = d.date ? new Date(d.date + 'T00:00:00') : null;
      setBookingState((prev) => ({
        ...prev,
        pickupAddress: d.pickup || prev.pickupAddress,
        destinationAddress: d.dropoff || prev.destinationAddress,
        pickupDate: date && !isNaN(date.getTime()) ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : prev.pickupDate,
        pickupTime: d.time || prev.pickupTime,
        passengers: d.passengers || prev.passengers,
        durationHours: d.duration || prev.durationHours,
        journeyType: d.journeyType ?? 'one-way',
        routeSlug: d.routeSlug,
        pickupCity: d.pickupCity,
        dropoffCity: d.dropoffCity,
      }));
    } catch {
      /* storage unavailable — keep defaults */
    }
  }, []);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(bookingState)); } catch { /* ignore */ }
  }, [bookingState]);

  // currentService (driven by the header/hash) is the source of truth —
  // keep the booking state's own serviceType in sync without a syncing effect.
  const { vehicles: fleet, loading: fleetLoading, error: fleetError } = useFleet();

  const maxSeats = Math.max(0, ...fleet.map((v) => v.passengers));
  const [capacityNotice, setCapacityNotice] = useState<number | null>(null);

  // A new passenger count changes the list, so selection returns to the first vehicle.
  const updateBookingState = (updates: Partial<BookingState>) => {
    const next = { ...updates };
    if (next.passengers !== undefined && maxSeats > 0 && next.passengers > maxSeats) {
      setCapacityNotice(next.passengers);
      delete next.passengers;
    }
    setBookingState((prev) => ({
      ...prev,
      ...next,
      ...(next.passengers !== undefined && next.passengers !== prev.passengers ? { selectedVehicleId: '' } : {}),
    }));
  };

  // Counts arriving from the homepage or saved storage can also be too high.
  useEffect(() => {
    if (maxSeats > 0 && bookingState.passengers > maxSeats) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- corrects values restored from storage
      setCapacityNotice(bookingState.passengers);
      setBookingState((prev) => ({ ...prev, passengers: maxSeats, selectedVehicleId: '' }));
    }
  }, [maxSeats, bookingState.passengers]);

  const suitableFleet = fleet.filter((v) => v.passengers >= bookingState.passengers);
  const selectedVehicle = suitableFleet.find((v) => v.id === bookingState.selectedVehicleId) ?? suitableFleet[0];
  const pageState = { ...bookingState, selectedVehicleId: selectedVehicle?.id ?? '' };

  const derivedState: BookingState = { ...pageState, serviceType: currentService };

  const handleSelectVehicle = (id: string) => {
    updateBookingState({ selectedVehicleId: id });
  };

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleSaveJourney = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bookingState));
      showToast('Journey details saved to browser storage.');
    } catch {
      showToast('Details saved for this session.');
    }
  };

  const [reviewModalOpen, setReviewModalOpen] = useState(false);

  const handleContinueToBooking = () => {
    if (!bookingState.pickupDate || !bookingState.pickupTime) {
      showToast('Please select a date and time before continuing.');
      return;
    }
    if (currentService !== 'airport-transfer' && currentService !== 'one-way-transfer' && currentService !== 'city-to-city' && bookingState.durationHours < 4) {
      showToast('Minimum booking duration of 4 hours is required.');
      return;
    }
    if (currentService === 'one-way-transfer' && !bookingState.destinationAddress.trim()) {
      showToast('Drop-off location is required for One Way Transfer.');
      return;
    }
    if (currentService === 'sightseeing-chauffeur' && !bookingState.destinationAddress.trim()) {
      showToast('Drop-off location is required for Sightseeing Chauffeur.');
      return;
    }
    setReviewModalOpen(true);
  };

  const short = (v: string, n = 28) => (v.length > n ? v.slice(0, n - 1).trimEnd() + '…' : v);
  const shortDate = bookingState.pickupDate.replace(/^(\d+)\s+(\w{3})\w*.*$/, '$1 $2');
  const hasDateTime = !!bookingState.pickupDate && !!bookingState.pickupTime;
  const destinationSummary =
    currentService === 'city-to-city'
      ? (bookingState.dropoffCity ? short(bookingState.dropoffCity, 20) : undefined)
      : (currentService === 'airport-transfer' || currentService === 'one-way-transfer' || currentService === 'sightseeing-chauffeur')
        ? short(bookingState.destinationAddress, 20)
        : undefined;
  const dateTimeSummary = !hasDateTime
    ? 'Select date & time'
    : currentService === 'airport-transfer'
      ? `${shortDate} · ${bookingState.pickupTime} · Departure`
      : currentService === 'day-booking'
      ? `${shortDate} · ${bookingState.pickupTime} · ${bookingState.durationHours} Hours Day`
      : currentService === 'sightseeing-chauffeur'
      ? `${shortDate} · ${bookingState.pickupTime} · ${bookingState.durationHours} hrs Sightseeing · ${bookingState.journeyType === 'two-way' ? 'Two Way' : 'One Way'}`
      : currentService === 'city-to-city'
      ? `${shortDate} · ${bookingState.pickupTime} · City to City`
      : `${shortDate} · ${bookingState.pickupTime} · One Way`;


  return (
    <div className="min-h-screen flex flex-col bg-[#fcfcfc] text-[#111113]">
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 bg-zinc-950 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 text-xs font-semibold border border-zinc-800">
          <BookmarkCheck className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {fleetError && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm px-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4">
              <svg className="w-5 h-5 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
            </div>
            <h2 className="text-base font-semibold text-zinc-900 mb-1">Unable to load fleet</h2>
            <p className="text-sm text-zinc-500 mb-6">We&apos;re unable to get our vehicles right now. Please try again or go back to the homepage.</p>
            <div className="flex gap-3 justify-center">
              <a
                href="/"
                className="inline-flex items-center justify-center bg-zinc-100 text-zinc-800 text-sm font-medium px-5 py-2.5 rounded-full hover:bg-zinc-200 transition-colors"
              >
                Back
              </a>
              <button
                onClick={() => window.location.reload()}
                className="inline-flex items-center justify-center bg-zinc-950 text-white text-sm font-medium px-5 py-2.5 rounded-full hover:bg-zinc-800 transition-colors"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      )}

      <BookingHeader
        currentService={currentService}
        onServiceChange={handleServiceChange}
        pickupSummary={
          currentService === 'city-to-city'
            ? (bookingState.pickupCity ? short(bookingState.pickupCity, 20) : 'Update your details')
            : short(bookingState.pickupAddress, 20)
        }
        destinationSummary={destinationSummary}
        dateTimeSummary={dateTimeSummary}
        pickupAddress={bookingState.pickupAddress}
        destinationAddress={bookingState.destinationAddress}
        pickupDate={bookingState.pickupDate}
        pickupTime={bookingState.pickupTime}
        transferDirection={bookingState.transferDirection}
        durationHours={bookingState.durationHours}
        journeyType={bookingState.journeyType}
        passengers={bookingState.passengers}
        pickupCity={bookingState.pickupCity}
        dropoffCity={bookingState.dropoffCity}
        onUpdateState={updateBookingState}
      />

      <main className="flex-1 max-w-[1520px] w-full mx-auto px-4 sm:px-6 lg:px-8 pb-8 sm:pb-10">
        <div className="flex flex-col items-stretch gap-4 lg:flex-row lg:items-start xl:gap-6">
          {fleetLoading ? (
            <div className="flex-1 pt-6 sm:pt-10 min-w-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="rounded-2xl border border-zinc-100 bg-white overflow-hidden animate-pulse">
                    <div className="h-48 bg-zinc-100" />
                    <div className="p-5 space-y-3">
                      <div className="h-4 bg-zinc-100 rounded w-2/3" />
                      <div className="h-3 bg-zinc-100 rounded w-full" />
                      <div className="h-3 bg-zinc-100 rounded w-4/5" />
                      <div className="h-8 bg-zinc-100 rounded-full mt-4 w-1/3" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : fleet.length === 0 ? (
            <div className="flex-1 pt-6 sm:pt-10 min-w-0 flex items-center justify-center min-h-[400px]">
              <p className="text-sm text-zinc-500 text-center px-4">No vehicles are currently available. Please contact UTS to arrange your booking.</p>
            </div>
          ) : selectedVehicle ? (
            <>
              <div className="flex-1 pt-6 sm:pt-10 min-w-0">
                {currentService === 'airport-transfer' && (
                  <AirportTransferPage state={pageState} fleet={suitableFleet} selectedVehicle={selectedVehicle}
                    onSelectVehicle={handleSelectVehicle} onUpdateState={updateBookingState} />
                )}
                {currentService === 'day-booking' && (
                  <DayBookingPage state={pageState} fleet={suitableFleet} selectedVehicle={selectedVehicle}
                    onSelectVehicle={handleSelectVehicle} onUpdateState={updateBookingState} />
                )}
                {currentService === 'one-way-transfer' && (
                  <OneWayTransferPage state={pageState} fleet={suitableFleet} selectedVehicle={selectedVehicle}
                    onSelectVehicle={handleSelectVehicle} onUpdateState={updateBookingState} />
                )}
                {currentService === 'sightseeing-chauffeur' && (
                  <SightseeingChauffeurPage state={pageState} fleet={suitableFleet} selectedVehicle={selectedVehicle}
                    onSelectVehicle={handleSelectVehicle} onUpdateState={updateBookingState} />
                )}
                {currentService === 'city-to-city' && (
                  <CityToCityPage state={pageState} fleet={suitableFleet} selectedVehicle={selectedVehicle}
                    onSelectVehicle={handleSelectVehicle} onUpdateState={updateBookingState} />
                )}
              </div>

              <BookingSidebar state={derivedState} selectedVehicle={selectedVehicle}
                onUpdateState={updateBookingState}
                onContinue={handleContinueToBooking} />
            </>
          ) : null}
        </div>
      </main>

      {capacityNotice !== null && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 px-4" onClick={() => setCapacityNotice(null)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="capacity-title" onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
            <h2 id="capacity-title" className="text-lg font-semibold text-zinc-950">{capacityNotice} passengers is too many for one vehicle</h2>
            <p className="mt-2 text-sm text-zinc-600">Our largest vehicle seats {maxSeats}. For a bigger group, please contact UTS and we will arrange it.</p>
            <button type="button" autoFocus onClick={() => setCapacityNotice(null)}
              className="mt-5 w-full rounded-full bg-zinc-950 py-3 text-xs font-bold text-white hover:bg-zinc-800">
              OK
            </button>
          </div>
        </div>
      )}

      <div className="bg-white p-4">
        <FooterSection />
      </div>

      {selectedVehicle && (
        <BookingFlowModal isOpen={reviewModalOpen} onClose={() => setReviewModalOpen(false)}
          state={derivedState} vehicle={selectedVehicle} />
      )}
    </div>
  );
}
