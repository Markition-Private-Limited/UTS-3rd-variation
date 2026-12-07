"use client";

import { useEffect, useRef, useState } from "react";
import LocationInput from "@/components/ui/LocationInput";
import PlacesInput from "@/components/ui/PlacesInput";
import { AIRPORTS } from "@/data/locations";
import PillButtonContent from "@/components/ui/PillButtonContent";
import BookingTabs, { type Tab } from "@/components/ui/BookingTabs";
import { TimePicker as ShadcnTimePicker } from "@/components/ui/time-picker";
import type { JourneyType } from "@/types/booking";

export type Direction = "departure" | "arrival";

export type HeroForm = { pickup: string; destination: string; date: string; time: string };

const LABEL = "text-[13px] font-light tracking-[-0.01em]";
const INPUT =
  "w-full border-b bg-transparent py-1.5 text-sm text-white placeholder-white/50 outline-none";

const GLASS_POP =
  "absolute bottom-full left-0 z-50 mb-3 rounded-2xl border border-white/25 bg-black/75 p-2 text-white shadow-[0_16px_50px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur-xl";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

function Trigger({
  label,
  value,
  placeholder,
  error,
  open,
  onToggle,
  icon,
}: {
  label: string;
  value: string;
  placeholder: string;
  error?: boolean;
  open: boolean;
  onToggle: () => void;
  icon: React.ReactNode;
}) {
  return (
    <>
      <span className={LABEL}>{label}</span>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`flex w-full items-center justify-between border-b py-1.5 text-left text-sm outline-none transition-colors ${
          error ? "border-red-400" : "border-white/25 hover:border-white/70"
        } ${value ? "text-white" : "text-white/50"}`}
      >
        <span>{value || placeholder}</span>
        <span className="text-white/60">{icon}</span>
      </button>
    </>
  );
}

const CalIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M8 3v4M16 3v4" />
  </svg>
);
const Chevron = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9l6 6 6-6" />
  </svg>
);

function DateField({ label, value, onChange, error, lock }: { label: string; value: string; onChange: (v: string) => void; error: boolean; lock: (v: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const [todayIso, setTodayIso] = useState("");
  const [view, setView] = useState<{ y: number; m: number } | null>(null);

  useEffect(() => {
    // one-time init of today's date + calendar view on mount
    const now = new Date();
    const todayStr = iso(now.getFullYear(), now.getMonth(), now.getDate());
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTodayIso(todayStr);
    // If the stored date is in the past open the calendar to the current month instead
    const storedIsPast = !!value && value < todayStr;
    const start = storedIsPast || !value ? now : new Date(value + "T00:00:00");
    setView({ y: start.getFullYear(), m: start.getMonth() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const vw = view ?? { y: 2000, m: 0 };
  const first = new Date(vw.y, vw.m, 1).getDay();
  const days = new Date(vw.y, vw.m + 1, 0).getDate();
  const shift = (d: number) =>
    setView((v) => {
      if (!v) return v;
      const dt = new Date(v.y, v.m + d, 1);
      return { y: dt.getFullYear(), m: dt.getMonth() };
    });

  // Derive current month from todayIso so the prev button can be disabled.
  const todayParts = todayIso ? todayIso.split('-').map(Number) : [0, 0];
  // True when the calendar view is at the current month — the ‹ button should be disabled here.
  const atCurrentMonth =
    !!todayIso && vw.y === todayParts[0] && vw.m === todayParts[1] - 1;

  const display = value
    ? new Date(value + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : "";

  return (
    <div ref={ref} onMouseEnter={() => lock(true)} onMouseLeave={() => lock(false)} className="relative flex flex-col gap-2">
      <Trigger label={label} value={display} placeholder="Select date" error={error} open={open} onToggle={() => setOpen((o) => !o)} icon={<CalIcon />} />
      {open && (
        <div className={`${GLASS_POP} w-64`}>
          <div className="mb-2 flex items-center justify-between px-1 text-sm">
            <button type="button" onClick={() => shift(-1)} disabled={atCurrentMonth} className={`rounded-full px-2 py-1 transition-colors ${atCurrentMonth ? 'text-white/20 cursor-not-allowed' : 'hover:bg-white/10'}`} aria-label="Previous month">‹</button>
            <span className="font-medium">{MONTHS[vw.m]} {vw.y}</span>
            <button type="button" onClick={() => shift(1)} className="rounded-full px-2 py-1 hover:bg-white/10" aria-label="Next month">›</button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center text-[11px]">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <span key={i} className="py-1 text-white/50">{d}</span>
            ))}
            {Array.from({ length: first }).map((_, i) => <span key={"b" + i} />)}
            {Array.from({ length: days }).map((_, i) => {
              const d = i + 1;
              const v = iso(vw.y, vw.m, d);
              const past = !todayIso || v < todayIso;
              const sel = v === value;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={past}
                  onClick={() => { onChange(v); setOpen(false); }}
                  className={`rounded-full py-1.5 transition-colors ${
                    sel ? "bg-white text-black font-semibold" : past ? "text-white/25" : "hover:bg-white/15"
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function TimeField({ label, value, onChange, error, lock }: { label: string; value: string; onChange: (v: string) => void; error: boolean; lock: (v: boolean) => void }) {
  const [internalDate, setInternalDate] = useState<Date>(() => {
    const d = new Date();
    d.setSeconds(0, 0);
    if (value) {
      const [h, m] = value.split(":").map(Number);
      d.setHours(h, m, 0, 0);
    } else {
      d.setHours(9, 0, 0, 0);
    }
    return d;
  });
  const mounted = useRef(false);
  const [hasSelection, setHasSelection] = useState(!!value);

  const handleChange = (d: Date) => {
    setInternalDate(d);
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    setHasSelection(true);
    onChange(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
  };

  return (
    <div onMouseEnter={() => lock(true)} onMouseLeave={() => lock(false)} className="flex flex-col gap-2">
      <span className={LABEL}>{label}</span>
      <ShadcnTimePicker
        use12HourFormat
        value={internalDate}
        onChange={handleChange}
        hasError={error}
        placeholder={hasSelection ? undefined : "--:-- --"}
      />
    </div>
  );
}

function DurationField({
  label,
  options,
  value,
  onChange,
  lock,
}: {
  label: string;
  options: { value: number; label: string }[];
  value: number;
  onChange: (n: number) => void;
  lock: (v: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <div ref={ref} onMouseEnter={() => lock(true)} onMouseLeave={() => lock(false)} className="relative flex flex-col gap-2">
      <Trigger label={label} value={current.label} placeholder="Select" open={open} onToggle={() => setOpen((o) => !o)} icon={<Chevron />} />
      {open && (
        <div className={`${GLASS_POP} w-48`}>
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => { onChange(o.value); setOpen(false); }}
              className={`block w-full rounded-lg px-3 py-1.5 text-left text-sm transition-colors ${
                o.value === value ? "bg-white text-black font-semibold" : "hover:bg-white/15"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const DURATION_OPTIONS: Record<"Day Service" | "Sightseeing Chauffeur", { value: number; label: string }[]> = {
  "Day Service": [
    { value: 4, label: "Half Day · 4 hours" },
    { value: 8, label: "Full Day · 8 hours" },
    { value: 10, label: "Extended · 10 hours" },
    { value: 12, label: "Long Day · 12 hours" },
    { value: 24, label: "Multi-Day · 24 hours" },
  ],
  "Sightseeing Chauffeur": [2, 3, 4, 5, 6, 8].map((h) => ({ value: h, label: `${h} hours` })),
};

const PASSENGER_COUNTS = Array.from({ length: 10 }, (_, i) => i + 1);

function passengerLabel(value: number) {
  return `${value} passenger${value === 1 ? '' : 's'}`;
}

function PassengerField({ value, onChange, lock }: { value: number; onChange: (n: number) => void; lock: (v: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const safeValue = PASSENGER_COUNTS.includes(value) ? value : 1;
  return (
    <div ref={ref} onMouseEnter={() => lock(true)} onMouseLeave={() => lock(false)} className="relative flex flex-col gap-2">
      <Trigger label="Passengers" value={passengerLabel(safeValue)} placeholder="1 passenger" open={open} onToggle={() => setOpen((o) => !o)} icon={<Chevron />} />
      {open && (
        <div className={`${GLASS_POP} w-44 max-h-56 overflow-y-auto`}>
          {PASSENGER_COUNTS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => { onChange(n); setOpen(false); }}
              className={`block w-full rounded-lg px-3 py-1.5 text-left text-sm transition-colors ${
                n === safeValue ? "bg-white text-black font-semibold" : "hover:bg-white/15"
              }`}
            >
              {passengerLabel(n)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const C2C_CITIES = [
  "London", "Manchester", "Leeds", "Birmingham", "Brighton",
  "Bristol", "Cardiff", "Portsmouth", "Southampton", "Bournemouth", "Cambridge",
];

function CityDropdown({
  label, value, onChange, error, lock, cities = C2C_CITIES,
}: {
  label: string; value: string; onChange: (v: string) => void; error?: boolean; lock: (v: boolean) => void; cities?: string[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div ref={ref} onMouseEnter={() => lock(true)} onMouseLeave={() => lock(false)} className="relative flex flex-col gap-2">
      <Trigger
        label={label}
        value={value}
        placeholder="Select city"
        error={error}
        open={open}
        onToggle={() => setOpen((o) => !o)}
        icon={<Chevron />}
      />
      {open && (
        <div className="absolute top-full left-0 z-50 mt-3 w-full rounded-2xl border border-white/25 bg-black/75 p-2 text-white shadow-[0_16px_50px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur-xl max-h-56 overflow-y-auto">
          {cities.map((city) => (
            <button
              key={city}
              type="button"
              onClick={() => { onChange(city); setOpen(false); }}
              className={`block w-full rounded-lg px-3 py-1.5 text-left text-sm transition-colors ${
                city === value ? "bg-white text-black font-semibold" : "hover:bg-white/15"
              }`}
            >
              {city}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function HeroBookingPanel({
  tab,
  onTab,
  showTabs,
  direction,
  onDirection,
  duration,
  onDuration,
  journeyType,
  onJourneyType,
  form,
  onField,
  onValue,
  passengers,
  onPassengers,
  hidePassengers,
  touched,
  onSubmit,
  timeError,
  locationError,
  pickupCity = "",
  onPickupCity,
  dropoffCity = "",
  onDropoffCity,
}: {
  tab: Tab;
  onTab?: (t: Tab) => void;
  showTabs?: boolean;
  direction: Direction;
  onDirection: (d: Direction) => void;
  duration: number;
  onDuration: (n: number) => void;
  journeyType: JourneyType;
  onJourneyType: (j: JourneyType) => void;
  form: HeroForm;
  onField: (k: keyof HeroForm) => (e: React.ChangeEvent<HTMLInputElement>) => void;
  onValue: (k: keyof HeroForm, v: string) => void;
  passengers: number;
  onPassengers: (n: number) => void;
  hidePassengers?: boolean;
  touched: boolean;
  onSubmit: (e: React.FormEvent) => void;
  timeError?: string;
  locationError?: string;
  pickupCity?: string;
  onPickupCity?: (v: string) => void;
  dropoffCity?: string;
  onDropoffCity?: (v: string) => void;
}) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, mx: 50, my: 50, on: false });

  const [locked, setLocked] = useState(false);

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    setTilt({ rx: 0, ry: 0, mx: px * 100, my: py * 100, on: true });
  };
  const lockOn = (v: boolean) => {
    setLocked(v);
  };
  const onLeave = () => setTilt({ rx: 0, ry: 0, mx: 50, my: 50, on: false });

  const border = (k: keyof HeroForm) => (touched && !form[k].trim() ? "border-red-400" : "border-white/25");

  return (
    <div
      className="relative z-20 rounded-2xl border border-white/20 px-4 pb-4 pt-4 text-white backdrop-blur-xl backdrop-saturate-150 md:px-14 lg:px-8 lg:pb-6 max-h-[calc(100svh-5rem)] overflow-y-auto sm:max-h-none sm:overflow-visible"
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={{
        background: tilt.on ? "rgba(24,24,24,0.38)" : "rgba(20,20,20,0.35)",
        boxShadow: tilt.on
          ? "0 24px 64px rgba(0,0,0,0.4), 0 0 0 1px rgba(255,255,255,0.06)"
          : "0 20px 60px rgba(0,0,0,0.35)",
        transition: "background 0.3s, box-shadow 0.3s",
      }}
    >
      {/* Decorative layers clipped to the panel so popovers can overflow */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl">
        <div
          className="absolute inset-0 rounded-2xl"
          style={{
            padding: "1px",
            background:
              "linear-gradient(135deg, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.15) 18%, rgba(255,255,255,0) 42%, rgba(255,255,255,0) 58%, rgba(255,255,255,0.15) 82%, rgba(255,255,255,0.9) 100%)",
            WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
            WebkitMaskComposite: "xor",
            maskComposite: "exclude",
          }}
        />
        <div
          className="absolute -left-10 -top-10 h-28 w-28 rounded-full opacity-70"
          style={{ background: "radial-gradient(circle, rgba(255,255,255,0.35), transparent 70%)", filter: "blur(6px)" }}
        />
        <div
          className="absolute -bottom-10 -right-10 h-28 w-28 rounded-full opacity-60"
          style={{ background: "radial-gradient(circle, rgba(255,255,255,0.3), transparent 70%)", filter: "blur(6px)" }}
        />
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle 320px at ${tilt.mx}% ${tilt.my}%, rgba(255,255,255,${tilt.on ? 0.1 : 0}), transparent 70%)`,
            transition: "background 0.25s cubic-bezier(0.4,0,0.2,1)",
          }}
        />
      </div>

      {/* Optional service tab switcher (shown when opened from "Book Your Chauffeur") */}
      {showTabs && onTab && (
        <div className="relative z-10 mb-4 w-full">
          <BookingTabs value={tab} onChange={onTab} />
        </div>
      )}

      <p className="relative z-10 mb-4 text-lg font-bold tracking-wide text-white">{tab}</p>

      <form
        onSubmit={onSubmit}
        noValidate
        className="relative z-10 grid grid-cols-1 items-end gap-5 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:gap-4"
      >
        {/* Airport Transfer: Arrival / Departure toggle */}
        {tab === "Airport Transfer" && (
          <div className="flex flex-col gap-2 lg:col-span-6">
            <span className={LABEL}>Transfer Type</span>
            <div className="inline-flex gap-2">
              {(["departure", "arrival"] as Direction[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    if (d !== direction) {
                      onDirection(d);
                      onValue("pickup", "");
                      onValue("destination", "");
                    }
                  }}
                  className="px-4 py-1.5 rounded-full text-[11px] font-semibold uppercase tracking-[0.12em] transition-all duration-200"
                  style={{
                    background: direction === d ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.08)",
                    color: direction === d ? "#111" : "rgba(255,255,255,0.65)",
                    border: direction === d ? "1px solid rgba(255,255,255,0.9)" : "1px solid rgba(255,255,255,0.2)",
                  }}
                >
                  {d === "departure" ? "↑ Departure" : "↓ Arrival"}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Sightseeing: One Way / Two Way toggle */}
        {tab === "Sightseeing Chauffeur" && (
          <div className="flex flex-col gap-2 sm:col-span-2 lg:col-span-6">
            <span className={LABEL}>Journey Type</span>
            <div className="inline-flex gap-2">
              {(["one-way", "two-way"] as JourneyType[]).map((j) => (
                <button
                  key={j}
                  type="button"
                  aria-pressed={journeyType === j}
                  onClick={() => onJourneyType(j)}
                  className="px-4 py-1.5 rounded-full text-[11px] font-semibold uppercase tracking-[0.12em] transition-all duration-200"
                  style={{
                    background: journeyType === j ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.08)",
                    color: journeyType === j ? "#111" : "rgba(255,255,255,0.65)",
                    border: journeyType === j ? "1px solid rgba(255,255,255,0.9)" : "1px solid rgba(255,255,255,0.2)",
                  }}
                >
                  {j === "one-way" ? "One Way" : "Two Way"}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === "Airport Transfer" ? (
          <>
            <label className="flex flex-col gap-2">
              <span className={LABEL}>{direction === "arrival" ? "Arrival Airport" : "Pickup Address"}</span>
              {direction === "arrival" ? (
                <LocationInput
                  dropUp
                  presetOptions={AIRPORTS}
                  value={form.pickup}
                  onChange={(v) => onValue("pickup", v)}
                  placeholder="e.g. Heathrow Terminal 5"
                  className={`${INPUT} ${border("pickup")}`}
                />
              ) : (
                <PlacesInput
                  dropUp
                  value={form.pickup}
                  onChange={(v) => onValue("pickup", v)}
                  placeholder="Street, Hotel or Address"
                  className={`${INPUT} ${border("pickup")}`}
                />
              )}
            </label>
            <label className="flex flex-col gap-2">
              <span className={LABEL}>{direction === "arrival" ? "Drop-off Address" : "Airport & Terminal"}</span>
              {direction === "arrival" ? (
                <PlacesInput
                  dropUp
                  value={form.destination}
                  onChange={(v) => onValue("destination", v)}
                  placeholder="Hotel, Office or Address"
                  className={`${INPUT} ${border("destination")}`}
                />
              ) : (
                <LocationInput
                  dropUp
                  presetOptions={AIRPORTS}
                  value={form.destination}
                  onChange={(v) => onValue("destination", v)}
                  placeholder="e.g. Heathrow Terminal 5"
                  className={`${INPUT} ${border("destination")}`}
                />
              )}
            </label>
          </>
        ) : tab === "City to City" ? (
          <>
            {/* Row 1 — City selection */}
            <div className="lg:col-span-6 flex gap-5">
              <div className="w-[30%]">
                <CityDropdown
                  label="Pickup City"
                  value={pickupCity}
                  cities={C2C_CITIES.filter((c) => c !== dropoffCity)}
                  onChange={(v) => {
                    onPickupCity?.(v);
                    if (v !== "London" && dropoffCity !== "London") onDropoffCity?.("London");
                  }}
                  error={touched && !pickupCity}
                  lock={lockOn}
                />
              </div>
              <div className="w-[30%]">
                <CityDropdown
                  label="Drop-off City"
                  value={dropoffCity}
                  cities={C2C_CITIES.filter((c) => c !== pickupCity)}
                  onChange={(v) => {
                    onDropoffCity?.(v);
                    if (v !== "London" && pickupCity !== "London") onPickupCity?.("London");
                  }}
                  error={touched && !dropoffCity}
                  lock={lockOn}
                />
              </div>
            </div>
            {/* Row 2 — Exact addresses */}
            <label className="flex flex-col gap-2">
              <span className={LABEL}>Pickup Address{pickupCity ? ` in ${pickupCity}` : ""}</span>
              <PlacesInput
                dropUp
                value={form.pickup}
                onChange={(v) => onValue("pickup", v)}
                placeholder={pickupCity ? "Hotel, office or street" : "Select a city first"}
                cityBias={pickupCity || undefined}
                disabled={!pickupCity}
                enforceSelection
                className={`${INPUT} ${!pickupCity ? "opacity-40 cursor-not-allowed" : ""} ${touched && !form.pickup.trim() ? "border-red-400" : "border-white/25"}`}
              />
            </label>
            <label className="flex flex-col gap-2">
              <span className={LABEL}>Drop-off Address{dropoffCity ? ` in ${dropoffCity}` : ""}</span>
              <PlacesInput
                dropUp
                value={form.destination}
                onChange={(v) => onValue("destination", v)}
                placeholder={dropoffCity ? "Hotel, office or street" : "Select a city first"}
                cityBias={dropoffCity || undefined}
                disabled={!dropoffCity}
                enforceSelection
                className={`${INPUT} ${!dropoffCity ? "opacity-40 cursor-not-allowed" : ""} ${touched && !form.destination.trim() ? "border-red-400" : "border-white/25"}`}
              />
            </label>
          </>
        ) : (
          <>
            <label className="flex flex-col gap-2">
              <span className={LABEL}>Pickup Location</span>
              <PlacesInput
                dropUp
                value={form.pickup}
                onChange={(v) => onValue("pickup", v)}
                placeholder="Street, Hotel or Address"
                enforceSelection={tab === "Sightseeing Chauffeur"}
                className={`${INPUT} ${border("pickup")}`}
              />
            </label>
            {(tab === "One Way Transfer" || tab === "Sightseeing Chauffeur") && (
              <label className="flex flex-col gap-2">
                <span className={LABEL}>Drop-off Location</span>
                <PlacesInput
                  dropUp
                  value={form.destination}
                  onChange={(v) => onValue("destination", v)}
                  placeholder="Street, Landmark or Address"
                  enforceSelection={tab === "Sightseeing Chauffeur"}
                  className={`${INPUT} ${(touched && !form.destination.trim()) || (!!locationError && tab === "Sightseeing Chauffeur") ? "border-red-400" : "border-white/25"}`}
                />
                {locationError && tab === "Sightseeing Chauffeur" && (
                  <span className="text-[11px] text-red-400 leading-tight">{locationError}</span>
                )}
              </label>
            )}
            {tab !== "One Way Transfer" && <DurationField
              lock={lockOn}
              label={tab === "Day Service" ? "Day Package" : "Hours Required"}
              options={DURATION_OPTIONS[tab as "Day Service" | "Sightseeing Chauffeur"]}
              value={duration}
              onChange={onDuration}
            />}
          </>
        )}

        <DateField lock={lockOn} label={(tab === "Airport Transfer" || tab === "City to City" || tab === "One Way Transfer") ? "Travel Date" : "Booking Date"} value={form.date} onChange={(v) => onValue("date", v)} error={touched && !form.date} />
        <div className="flex flex-col gap-1">
          <TimeField lock={lockOn} label={(tab === "Airport Transfer" || tab === "City to City" || tab === "One Way Transfer") ? "Pickup Time" : "Start Time"} value={form.time} onChange={(v) => onValue("time", v)} error={(touched && !form.time) || !!timeError} />
          {timeError && <span className="text-[11px] text-red-400 leading-tight">{timeError}</span>}
        </div>
        {!hidePassengers && <PassengerField lock={lockOn} value={passengers} onChange={onPassengers} />}

        <button
          type="submit"
          className="group relative inline-flex h-fit w-full sm:w-auto items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-full border-[1.5px] border-transparent bg-white px-6 py-[0.9rem] text-[11px] font-semibold uppercase tracking-[0.12em] text-black transition-all duration-500 hover:border-white/50 hover:shadow-[0_0_16px_rgba(255,255,255,0.25)]"
          style={{ minWidth: "168px" }}
        >
          <PillButtonContent fill="black">Find Your Ride</PillButtonContent>
        </button>
      </form>
    </div>
  );
}
