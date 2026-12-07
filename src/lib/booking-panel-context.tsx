"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { type Tab } from "@/components/ui/BookingTabs";
import HeroBookingPanel, {
  DURATION_OPTIONS,
  type HeroForm,
  type Direction,
} from "@/components/booking/HeroBookingPanel";
import { DRAFT_KEY, type BookingDraft, type ServiceType } from "@/lib/booking";
import { scrollToPageTop } from "@/lib/lenis-singleton";
import type { JourneyType } from "@/types/booking";

const TAB_TO_SERVICE: Record<Tab, ServiceType> = {
  "Airport Transfer": "transfer",
  "Sightseeing Chauffeur": "sightseeing",
  "One Way Transfer": "one-way",
  "Day Service": "day",
  "City to City": "city-to-city",
};

const EMPTY_FORM: HeroForm = { pickup: "", destination: "", date: "", time: "" };

function getDefaultDuration(t: Tab) {
  if (t === "Day Service") return DURATION_OPTIONS["Day Service"][1].value;
  if (t === "Sightseeing Chauffeur") return DURATION_OPTIONS["Sightseeing Chauffeur"][2].value;
  return 8;
}

type BookingPanelCtx = {
  openBookingPanel: (tab?: Tab, showTabs?: boolean) => void;
  _panelOpen: boolean;
  _closePanel: () => void;
  _tab: Tab;
  _setTab: (t: Tab) => void;
  _showTabs: boolean;
  _direction: Direction;
  _setDirection: (d: Direction) => void;
  _duration: number;
  _setDuration: (d: number) => void;
  _journeyType: JourneyType;
  _setJourneyType: (j: JourneyType) => void;
  _form: HeroForm;
  _onField: (key: keyof HeroForm) => (e: React.ChangeEvent<HTMLInputElement>) => void;
  _onValue: (k: keyof HeroForm, v: string) => void;
  _passengers: number;
  _setPassengers: (n: number) => void;
  _touched: boolean;
  _handleSubmit: (e: React.FormEvent) => void;
  _timeErr: string;
  _locErr: string;
  _pickupCity: string;
  _setPickupCity: (v: string) => void;
  _dropoffCity: string;
  _setDropoffCity: (v: string) => void;
};

const BookingPanelContext = createContext<BookingPanelCtx>({
  openBookingPanel: () => {},
  _panelOpen: false,
  _closePanel: () => {},
  _tab: "Airport Transfer",
  _setTab: () => {},
  _showTabs: false,
  _direction: "departure",
  _setDirection: () => {},
  _duration: 8,
  _setDuration: () => {},
  _journeyType: "one-way",
  _setJourneyType: () => {},
  _form: EMPTY_FORM,
  _onField: () => () => {},
  _onValue: () => {},
  _passengers: 1,
  _setPassengers: () => {},
  _touched: false,
  _handleSubmit: () => {},
  _timeErr: "",
  _locErr: "",
  _pickupCity: "",
  _setPickupCity: () => {},
  _dropoffCity: "",
  _setDropoffCity: () => {},
});

export function useBookingPanel() {
  const { openBookingPanel } = useContext(BookingPanelContext);
  return { openBookingPanel };
}

export function BookingPanelProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  const [panelOpen, setPanelOpen] = useState(false);
  const [showTabs, setShowTabs] = useState(false);
  const [tab, setTab] = useState<Tab>("Airport Transfer");
  const [direction, setDirection] = useState<Direction>("departure");
  const [form, setForm] = useState<HeroForm>(EMPTY_FORM);
  const [touched, setTouched] = useState(false);
  const [passengers, setPassengers] = useState(3);
  const [duration, setDuration] = useState(8);
  const [journeyType, setJourneyType] = useState<JourneyType>("one-way");
  const [timeErr, setTimeErr] = useState("");
  const [locErr, setLocErr] = useState("");
  const [pickupCity, setPickupCity] = useState("");
  const [dropoffCity, setDropoffCity] = useState("");

  const openBookingPanel = (nextTab: Tab = "Airport Transfer", showAllTabs = false) => {
    setTab(nextTab);
    setShowTabs(showAllTabs);
    setDirection("departure");
    setDuration(getDefaultDuration(nextTab));
    setJourneyType("one-way");
    setTouched(false);
    setTimeErr("");
    setLocErr("");
    setForm(EMPTY_FORM);
    setPassengers(3);
    setPickupCity("");
    setDropoffCity("");
    setPanelOpen(true);
    scrollToPageTop();
  };

  const closePanel = () => setPanelOpen(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);

    if (tab === "City to City") {
      // City-to-city validation: cities must be valid, and one must be London
      const pc = pickupCity.trim();
      const dc = dropoffCity.trim();
      if (!pc || !dc) return;
      const londonPick = pc === "London";
      const londonDrop = dc === "London";
      if (londonPick === londonDrop) return; // both London or neither London
      if (!form.pickup.trim() || !form.destination.trim() || !form.date || !form.time) return;

      if (form.date && form.time) {
        const booking = new Date(`${form.date}T${form.time}:00`);
        const minAllowed = new Date(Date.now() + 2 * 60 * 60 * 1000);
        if (booking < minAllowed) {
          setTimeErr("Pickup must be at least 2 hours from now.");
          return;
        }
      }
      setTimeErr("");

      const nonLondonCity = londonPick ? dc : pc;
      const routeSlug = `london-${nonLondonCity.toLowerCase()}`;
      const draft: BookingDraft = {
        service: "city-to-city",
        pickup: form.pickup,
        dropoff: form.destination,
        date: form.date,
        time: form.time,
        passengers,
        routeSlug,
        pickupCity: pc,
        dropoffCity: dc,
      };
      try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* storage unavailable */ }
      setForm(EMPTY_FORM);
      setTouched(false);
      setTimeErr("");
      setPanelOpen(false);
      setPassengers(3);
      setPickupCity("");
      setDropoffCity("");
      router.push("/book");
      return;
    }

    const needsDestination = tab === "Airport Transfer" || tab === "Sightseeing Chauffeur" || tab === "One Way Transfer";
    const required: (keyof HeroForm)[] = needsDestination
      ? ["pickup", "destination", "date", "time"]
      : ["pickup", "date", "time"];
    if (required.some((k) => !form[k].trim())) return;

    if (tab === "Sightseeing Chauffeur" &&
        form.pickup.trim().toLowerCase() === form.destination.trim().toLowerCase()) {
      setLocErr("Pickup and drop-off locations must be different.");
      return;
    }
    setLocErr("");

    if (form.date && form.time) {
      const booking = new Date(`${form.date}T${form.time}:00`);
      const minAllowed = new Date(Date.now() + 2 * 60 * 60 * 1000);
      if (booking < minAllowed) {
        setTimeErr("Pickup must be at least 2 hours from now.");
        return;
      }
    }
    setTimeErr("");

    const draft: BookingDraft = {
      service: TAB_TO_SERVICE[tab],
      pickup: form.pickup,
      dropoff: needsDestination ? form.destination : undefined,
      date: form.date,
      time: form.time,
      passengers,
      duration: tab === "Airport Transfer" || tab === "One Way Transfer" ? undefined : duration,
      journeyType: tab === "Sightseeing Chauffeur" ? journeyType : undefined,
    };
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* storage unavailable */
    }

    setForm(EMPTY_FORM);
    setTouched(false);
    setTimeErr("");
    setPanelOpen(false);
    setPassengers(3);
    router.push("/book");
  };

  return (
    <BookingPanelContext.Provider
      value={{
        openBookingPanel,
        _panelOpen: panelOpen,
        _closePanel: closePanel,
        _tab: tab,
        _setTab: setTab,
        _showTabs: showTabs,
        _direction: direction,
        _setDirection: setDirection,
        _duration: duration,
        _setDuration: setDuration,
        _journeyType: journeyType,
        _setJourneyType: setJourneyType,
        _form: form,
        _onField: (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setTimeErr(""); setLocErr(""); },
        _onValue: (k, v) => { setForm((f) => ({ ...f, [k]: v })); setTimeErr(""); if (k === "pickup" || k === "destination") setLocErr(""); },
        _passengers: passengers,
        _setPassengers: setPassengers,
        _touched: touched,
        _handleSubmit: handleSubmit,
        _timeErr: timeErr,
        _locErr: locErr,
        _pickupCity: pickupCity,
        _setPickupCity: setPickupCity,
        _dropoffCity: dropoffCity,
        _setDropoffCity: setDropoffCity,
      }}
    >
      {children}
    </BookingPanelContext.Provider>
  );
}

export function BookingPanelOverlay() {
  const {
    _panelOpen,
    _closePanel,
    _tab,
    _setTab,
    _showTabs,
    _direction,
    _setDirection,
    _duration,
    _setDuration,
    _journeyType,
    _setJourneyType,
    _form,
    _onField,
    _onValue,
    _passengers,
    _setPassengers,
    _touched,
    _handleSubmit,
    _timeErr,
    _locErr,
    _pickupCity,
    _setPickupCity,
    _dropoffCity,
    _setDropoffCity,
  } = useContext(BookingPanelContext);

  const [overlayH, setOverlayH] = useState<number | null>(null);

  useEffect(() => {
    const measure = () => {
      const hero = document.querySelector<HTMLElement>("[data-navbar-theme='dark']");
      if (!hero) { setOverlayH(null); return; }
      const { bottom } = hero.getBoundingClientRect();
      setOverlayH(Math.round(bottom + window.scrollY));
    };
    measure();
    const hero = document.querySelector("[data-navbar-theme='dark']");
    const ro = new ResizeObserver(measure);
    if (hero) ro.observe(hero);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, []);

  return (
    <AnimatePresence>
      {_panelOpen && (
        <motion.div
          className="absolute top-0 left-0 w-full z-[200] bg-black/60 backdrop-blur-sm pointer-events-auto"
          style={{ height: overlayH != null ? `${overlayH}px` : "calc(100svh - 8px)" }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          <div className="flex h-full items-center justify-center p-4">
          <motion.div
            className="relative w-full max-w-5xl"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] }}
          >
            <button
              type="button"
              onClick={_closePanel}
              aria-label="Close booking panel"
              className="absolute -top-10 right-0 flex h-8 w-8 items-center justify-center rounded-full border border-white/30 text-white transition-colors hover:bg-white/15 sm:-top-12"
            >
              <svg width="14" height="14" viewBox="0 0 12 12" fill="none">
                <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>

            <HeroBookingPanel
              tab={_tab}
              onTab={(t) => {
                _setTab(t);
                _setDirection("departure");
                _setDuration(getDefaultDuration(t));
              }}
              showTabs={_showTabs}
              direction={_direction}
              onDirection={_setDirection}
              duration={_duration}
              onDuration={_setDuration}
              journeyType={_journeyType}
              onJourneyType={_setJourneyType}
              form={_form}
              onField={_onField}
              onValue={_onValue}
              passengers={_passengers}
              onPassengers={_setPassengers}
              touched={_touched}
              onSubmit={_handleSubmit}
              timeError={_timeErr}
              locationError={_locErr}
              pickupCity={_pickupCity}
              onPickupCity={_setPickupCity}
              dropoffCity={_dropoffCity}
              onDropoffCity={_setDropoffCity}
            />
          </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
