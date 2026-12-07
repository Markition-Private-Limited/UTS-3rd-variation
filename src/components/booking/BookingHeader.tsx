'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { MapPin, PlaneTakeoff, Sun, ArrowRight, Camera, ChevronDown, ChevronLeft, X } from 'lucide-react';
import { ServiceType, BookingState, JourneyType } from '@/types/booking';
import HeroBookingPanel, { type HeroForm, type Direction } from '@/components/booking/HeroBookingPanel';
import { type Tab } from '@/components/ui/BookingTabs';

interface BookingHeaderProps {
  currentService: ServiceType;
  onServiceChange: (service: ServiceType) => void;
  pickupSummary: string;
  destinationSummary?: string;
  dateTimeSummary: string;
  pickupAddress: string;
  destinationAddress: string;
  pickupDate: string;
  pickupTime: string;
  transferDirection: 'departure' | 'arrival';
  durationHours: number;
  journeyType: JourneyType;
  passengers: number;
  pickupCity?: string;
  dropoffCity?: string;
  onUpdateState: (updates: Partial<BookingState>) => void;
}

const SERVICE_LABELS: Record<ServiceType, string> = {
  'airport-transfer': 'AIRPORT TRANSFER',
  'day-booking': 'DAY BOOKING',
  'one-way-transfer': 'ONE WAY TRANSFER',
  'sightseeing-chauffeur': 'SIGHTSEEING',
  'city-to-city': 'CITY TO CITY',
};

const SERVICE_ICONS: Record<ServiceType, React.ComponentType<{ className?: string }>> = {
  'airport-transfer': PlaneTakeoff,
  'day-booking': Sun,
  'one-way-transfer': ArrowRight,
  'sightseeing-chauffeur': Camera,
  'city-to-city': MapPin,
};

const SERVICE_TO_TAB: Record<ServiceType, Tab> = {
  'airport-transfer': 'Airport Transfer',
  'day-booking': 'Day Service',
  'one-way-transfer': 'One Way Transfer',
  'sightseeing-chauffeur': 'Sightseeing Chauffeur',
  'city-to-city': 'City to City',
};

const TAB_TO_SERVICE: Record<Tab, ServiceType> = {
  'Airport Transfer': 'airport-transfer',
  'Day Service': 'day-booking',
  'One Way Transfer': 'one-way-transfer',
  'Sightseeing Chauffeur': 'sightseeing-chauffeur',
  'City to City': 'city-to-city',
};

// "18 November 2026" → "2026-11-18"
function parseDisplayDate(displayDate: string): string {
  if (!displayDate) return '';
  const MONTHS: Record<string, string> = {
    January: '01', February: '02', March: '03', April: '04',
    May: '05', June: '06', July: '07', August: '08',
    September: '09', October: '10', November: '11', December: '12',
  };
  const m = displayDate.match(/^(\d{1,2})\s+(\w+)\s+(\d{4})/);
  if (m && MONTHS[m[2]]) return `${m[3]}-${MONTHS[m[2]]}-${m[1].padStart(2, '0')}`;
  try {
    // Use UTC constructor to avoid local-midnight → UTC-previous-day shift in BST
    const d = new Date(displayDate);
    if (!isNaN(d.getTime())) {
      const utc = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
      return utc.toISOString().split('T')[0];
    }
  } catch { /* ignore */ }
  return '';
}

export const BookingHeader: React.FC<BookingHeaderProps> = ({
  currentService,
  onServiceChange,
  pickupSummary,
  destinationSummary,
  dateTimeSummary,
  pickupAddress,
  destinationAddress,
  pickupDate,
  pickupTime,
  transferDirection,
  durationHours,
  journeyType,
  passengers,
  pickupCity,
  dropoffCity,
  onUpdateState,
}) => {
  const ServiceIcon = SERVICE_ICONS[currentService];

  // Local state for the editing overlay — initialised fresh each time it opens
  const [panelOpen, setPanelOpen] = useState(false);
  const [localTab, setLocalTab] = useState<Tab>('Airport Transfer');
  const [localForm, setLocalForm] = useState<HeroForm>({ pickup: '', destination: '', date: '', time: '' });
  const [localDirection, setLocalDirection] = useState<Direction>('departure');
  const [localDuration, setLocalDuration] = useState(6);
  const [localPassengers, setLocalPassengers] = useState(1);
  const [localJourneyType, setLocalJourneyType] = useState<JourneyType>('one-way');
  const [localPickupCity, setLocalPickupCity] = useState('');
  const [localDropoffCity, setLocalDropoffCity] = useState('');
  const [touched, setTouched] = useState(false);
  const [locErr, setLocErr] = useState('');

  // Reset location fields when the user switches service tabs inside the popup.
  // Date/time carry over (reasonable for a re-search on the same day); locations
  // must NOT carry over because a valid location for one service (e.g. an airport
  // name for Airport Transfer) is invalid or meaningless for another.
  const handleTabChange = (tab: Tab) => {
    setLocalTab(tab);
    setLocalForm((f) => ({ ...f, pickup: '', destination: '' }));
    setLocalPickupCity('');
    setLocalDropoffCity('');
    setLocErr('');
    setTouched(false);
  };

  const openPanel = () => {
    setLocalTab(SERVICE_TO_TAB[currentService]);
    setLocalForm({
      pickup: pickupAddress,
      destination: destinationAddress,
      date: parseDisplayDate(pickupDate),
      time: pickupTime,
    });
    setLocalDirection(transferDirection);
    setLocalDuration(durationHours);
    setLocalPassengers(passengers);
    setLocalJourneyType(journeyType);
    setLocalPickupCity(pickupCity ?? '');
    setLocalDropoffCity(dropoffCity ?? '');
    setTouched(false);
    setLocErr('');
    setPanelOpen(true);
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);

    // Basic required-field checks (mirrors HeroBookingPanel validation)
    if (!localForm.pickup.trim() || !localForm.date || !localForm.time) return;
    if (localTab === 'City to City' && (!localPickupCity || !localDropoffCity)) return;
    if (localTab === 'Airport Transfer' && !localForm.destination.trim()) return;
    if (localTab === 'Sightseeing Chauffeur' && !localForm.destination.trim()) return;
    if (localTab === 'One Way Transfer' && !localForm.destination.trim()) return;

    if (localTab === 'Sightseeing Chauffeur' &&
        localForm.pickup.trim().toLowerCase() === localForm.destination.trim().toLowerCase()) {
      setLocErr('Pickup and drop-off locations must be different.');
      return;
    }
    setLocErr('');

    const newService = TAB_TO_SERVICE[localTab];

    const displayDate = localForm.date
      ? new Date(localForm.date + 'T00:00:00').toLocaleDateString('en-GB', {
          day: 'numeric', month: 'long', year: 'numeric',
        })
      : pickupDate;

    // Derive routeSlug for city-to-city (London must be one city)
    let routeSlug: string | undefined;
    if (newService === 'city-to-city' && localPickupCity && localDropoffCity) {
      const nonLondon = localPickupCity === 'London' ? localDropoffCity : localPickupCity;
      routeSlug = `london-${nonLondon.toLowerCase().replace(/\s+/g, '-')}`;
    }

    onUpdateState({
      pickupAddress: localForm.pickup,
      destinationAddress: localForm.destination,
      pickupDate: displayDate,
      pickupTime: localForm.time,
      durationHours: localDuration,
      transferDirection: localDirection,
      passengers: localPassengers,
      journeyType: localJourneyType,
      ...(newService === 'city-to-city'
        ? { pickupCity: localPickupCity, dropoffCity: localDropoffCity, routeSlug }
        : {}),
    });

    if (newService !== currentService) {
      onServiceChange(newService);
    }

    setPanelOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#0e0f12] text-white border-b border-[#22242a] shadow-md">
        <div className="relative max-w-[1520px] mx-auto px-4 sm:px-8 h-[64px] flex items-center justify-between gap-2 sm:gap-4">

          {/* Back + Logo */}
          <div className="flex shrink-0 items-center gap-1">
            <Link
              href="/"
              aria-label="Back to homepage"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:bg-white/15 sm:h-9 sm:w-9"
            >
              <ChevronLeft className="h-4 w-4 sm:h-5 sm:w-5" />
            </Link>
            <Link href="/" className="flex items-center shrink-0">
              <Image src="/logo.png" alt="United Travel Services" width={200} height={70}
                className="h-8 w-auto object-contain sm:h-12" priority />
            </Link>
          </div>

          {/* Right section: service chip + route/datetime chips */}
          <div className="flex h-full min-w-0 items-center justify-end gap-1 sm:gap-2">

            {/* Service chip — always visible */}
            <button
              type="button"
              onClick={openPanel}
              aria-label="Change service or booking details"
              className="inline-flex items-center gap-1 leading-none text-white text-[10px] font-bold tracking-[0.08em] uppercase px-2.5 py-1.5 rounded-full border border-white/15 bg-white/5 transition-colors hover:bg-white/15 sm:gap-1.5 sm:text-[11px] sm:tracking-[0.12em] sm:px-3.5 sm:py-2"
            >
              <ServiceIcon className="hidden h-3.5 w-3.5 text-zinc-400 sm:inline" />
              {SERVICE_LABELS[currentService]}
              <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
            </button>

            {/* Route + DateTime chips — desktop only */}
            <div className="hidden h-full items-center gap-2 lg:flex">
              <span className="text-zinc-700 text-base leading-none font-thin select-none">|</span>

              {/* Route chip */}
              <button
                type="button"
                onClick={openPanel}
                aria-label="Edit pickup and drop-off"
                className="flex items-center gap-1.5 text-[13px] min-w-0 px-2.5 py-1.5 rounded-lg transition-colors text-zinc-300 hover:bg-white/10 hover:text-white"
              >
                <MapPin className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                <span className="block max-w-[340px] truncate leading-none xl:max-w-[480px] 2xl:max-w-[600px]">
                  <span className="text-white font-medium">{pickupSummary}</span>
                  {destinationSummary && (
                    <>
                      <span className="text-zinc-600 mx-1.5">→</span>
                      <span className="text-zinc-300">{destinationSummary}</span>
                    </>
                  )}
                </span>
                <ChevronDown className="w-3 h-3 text-zinc-500 shrink-0" />
              </button>

              <span className="text-zinc-700 text-base leading-none font-thin select-none">|</span>

              {/* DateTime chip */}
              <button
                type="button"
                onClick={openPanel}
                aria-label="Edit date and time"
                className="flex items-center gap-1.5 text-[13px] whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-lg transition-colors text-zinc-300 hover:bg-white/10 hover:text-white"
              >
                {dateTimeSummary}
                <ChevronDown className="w-3 h-3 text-zinc-500 shrink-0" />
              </button>
            </div>

          </div>
        </div>

        {/* Mobile summary bar — tappable, opens the panel */}
        <button
          type="button"
          onClick={openPanel}
          aria-label="Edit booking details"
          className="lg:hidden w-full border-t border-[#22242a] bg-[#0a0b0e] px-4 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar text-left"
        >
          <span className="shrink-0 text-[10px] font-bold uppercase tracking-widest text-zinc-500 pr-1 border-r border-zinc-700 mr-1">
            {SERVICE_LABELS[currentService].split(' ')[0]}
          </span>
          <span className="text-[11px] text-white font-medium truncate shrink-0 max-w-[130px]">{pickupSummary}</span>
          {destinationSummary && (
            <>
              <span className="text-zinc-600 text-[10px] shrink-0">→</span>
              <span className="text-[11px] text-zinc-300 truncate shrink-0 max-w-[110px]">{destinationSummary}</span>
            </>
          )}
          <span className="text-zinc-700 shrink-0">·</span>
          <span className="text-[11px] text-zinc-400 whitespace-nowrap shrink-0">{dateTimeSummary}</span>
          <ChevronDown className="ml-auto h-3 w-3 text-zinc-600 shrink-0" />
        </button>
      </header>

      {/* Full-panel editing overlay — same glass panel as the homepage */}
      {panelOpen && (
        <div
          className="fixed inset-0 z-[100] overflow-y-auto bg-black/75 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) setPanelOpen(false); }}
        >
          {/* Scroll container so the panel is reachable on small viewports */}
          <div className="flex min-h-full items-start justify-center px-4 pb-16 pt-20">
            <div className="relative w-full max-w-[920px]" onClick={(e) => e.stopPropagation()}>

              {/* Cancel button above the panel */}
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs text-white/40 font-medium tracking-wide uppercase">
                  Edit booking details
                </p>
                <button
                  type="button"
                  onClick={() => setPanelOpen(false)}
                  className="flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold text-white/70 transition-all hover:bg-white/15 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel
                </button>
              </div>

              {/* The exact same panel as the homepage — same glass, same fields, same behaviour */}
              <HeroBookingPanel
                tab={localTab}
                onTab={handleTabChange}
                showTabs
                direction={localDirection}
                onDirection={setLocalDirection}
                duration={localDuration}
                onDuration={setLocalDuration}
                journeyType={localJourneyType}
                onJourneyType={setLocalJourneyType}
                form={localForm}
                onField={(k) => (e) => { setLocalForm((f) => ({ ...f, [k]: e.target.value })); setLocErr(''); }}
                onValue={(k, v) => { setLocalForm((f) => ({ ...f, [k]: v })); if (k === 'pickup' || k === 'destination') setLocErr(''); }}
                passengers={localPassengers}
                onPassengers={setLocalPassengers}
                touched={touched}
                onSubmit={handleApply}
                locationError={locErr}
                pickupCity={localPickupCity}
                onPickupCity={setLocalPickupCity}
                dropoffCity={localDropoffCity}
                onDropoffCity={setLocalDropoffCity}
              />

            </div>
          </div>
        </div>
      )}
    </>
  );
};
