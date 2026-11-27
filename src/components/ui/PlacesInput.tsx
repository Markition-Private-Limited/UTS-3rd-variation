"use client";

import { useEffect, useRef, useState } from "react";

// Drop-in replacement for LocationInput that sources suggestions from the
// Google Places Autocomplete API (via /api/places/autocomplete proxy) instead
// of the static locations list. The underlying input is free-text — the customer
// can type any address and is not forced to select from suggestions.

export default function PlacesInput({
  value,
  onChange,
  placeholder,
  className = "",
  popClassName = "",
  dropUp = false,
  autoFocus,
  onEnter,
  cityBias,
  londonOnly = false,
  disabled = false,
  enforceSelection = false,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  popClassName?: string;
  dropUp?: boolean;
  autoFocus?: boolean;
  onEnter?: () => void;
  cityBias?: string;
  londonOnly?: boolean;
  disabled?: boolean;
  enforceSelection?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmedRef = useRef(!!value);

  // Close dropdown on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  // Fetch suggestions with debounce whenever value changes
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!open || value.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ input: value.trim() });
        if (cityBias) params.set('cityBias', cityBias);
        if (londonOnly) params.set('londonOnly', 'true');
        const res = await fetch(`/api/places/autocomplete?${params}`);
        if (!res.ok) return;
        const data = (await res.json()) as { suggestions: string[] };
        setSuggestions(data.suggestions ?? []);
      } catch {
        // Network error — silently show no suggestions
        setSuggestions([]);
      }
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [value, open]);

  const pick = (v: string) => {
    confirmedRef.current = true;
    onChange(v);
    setOpen(false);
    setActive(-1);
    setSuggestions([]);
  };

  return (
    <div ref={ref} className="relative w-full min-w-0">
      <input
        type="text"
        value={value}
        autoFocus={autoFocus}
        autoComplete="off"
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => {
          confirmedRef.current = false;
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          if (enforceSelection && !confirmedRef.current && value.trim()) {
            onChange('');
          }
        }}
        onKeyDown={(e) => {
          if (!suggestions.length) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => (a + 1) % suggestions.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a <= 0 ? suggestions.length - 1 : a - 1));
          } else if (e.key === "Enter") {
            if (active >= 0) {
              e.preventDefault();
              pick(suggestions[active]);
            } else {
              onEnter?.();
            }
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={className}
      />
      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className={`absolute left-0 z-50 max-h-60 w-[min(22rem,90vw)] overflow-y-auto rounded-2xl border border-white/25 bg-black/75 p-1.5 text-left text-white shadow-[0_16px_50px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur-xl [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.3)_transparent] ${
            dropUp ? "bottom-full mb-3" : "top-full mt-2"
          } ${popClassName}`}
        >
          {suggestions.map((s, i) => (
            <li key={s} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(s)}
                className={`block w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  i === active ? "bg-white/20" : "hover:bg-white/15"
                }`}
              >
                {s}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
