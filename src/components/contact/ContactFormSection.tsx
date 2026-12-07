"use client";

import { useState, useRef, useEffect, useTransition } from "react";
import dynamic from "next/dynamic";
import PillButtonContent from "@/components/ui/PillButtonContent";
import { Reveal } from "@/components/ui/reveal";
import { DatePicker } from "@/components/ui/DatePicker";
import { submitContactForm } from "@/app/actions/contact";
import { CheckCircle, AlertCircle, Loader2 } from "lucide-react";

const PhoneFieldClient = dynamic(
  () =>
    import("./PhoneFieldClient").then((m) => ({ default: m.PhoneFieldClient })),
  { ssr: false }
);

const inputBase =
  "w-full rounded-md border border-neutral-200 bg-white px-4 py-3.5 text-[15px] text-neutral-900 placeholder-neutral-400 outline-none transition-colors duration-200 focus:border-neutral-800 hover:border-neutral-300";

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="mb-3 block text-[15px] font-medium text-neutral-900">{label}</label>
      {children}
    </div>
  );
}

const INITIAL = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "+44",
  travelDate: "",
  pickup: "",
  destination: "",
  passengers: "",
  message: "",
  company: "",
};

export function ContactFormSection() {
  const [fields, setFields] = useState(INITIAL);
  const [travelDate, setTravelDate] = useState<Date | null>(null);
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [isPending, startTransition] = useTransition();
  const mountedAt = useRef<number | null>(null);

  useEffect(() => {
    mountedAt.current = Date.now();
  }, []);

  const set = (key: keyof typeof INITIAL) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setFields((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("idle");
    setErrorMsg("");

    const dateStr = travelDate
      ? travelDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
      : undefined;

    startTransition(async () => {
      const result = await submitContactForm({
        ...fields,
        travelDate: dateStr,
        elapsedMs: mountedAt.current ? Date.now() - mountedAt.current : 0,
      });
      if (result.success) {
        setStatus("success");
        setFields(INITIAL);
        setTravelDate(null);
      } else {
        setStatus("error");
        setErrorMsg(result.error ?? "Something went wrong. Please try again.");
      }
    });
  };

  if (status === "success") {
    return (
      <Reveal>
        <section style={{ background: "#F6F6F6" }} className="border-y border-neutral-200 px-6 py-14 sm:px-10 lg:px-16 lg:py-20">
          <div className="mx-auto max-w-7xl flex flex-col items-center justify-center gap-6 py-10 text-center">
            <CheckCircle className="w-14 h-14 text-emerald-500" />
            <div>
              <h2 className="text-[28px] font-light leading-[115%] tracking-[-0.03em] text-neutral-900">
                Enquiry <span className="font-semibold">Received.</span>
              </h2>
              <p className="mt-3 text-[15px] text-neutral-500 max-w-md mx-auto leading-relaxed">
                Thank you for getting in touch. A member of our team will review your enquiry and contact you shortly on the details you provided.
              </p>
            </div>
            <button
              onClick={() => setStatus("idle")}
              className="mt-2 text-[13px] font-semibold text-neutral-600 underline underline-offset-2 hover:text-neutral-900 transition-colors"
            >
              Send another enquiry
            </button>
          </div>
        </section>
      </Reveal>
    );
  }

  return (
    <Reveal>
      <section style={{ background: "#F6F6F6" }} className="border-y border-neutral-200 px-6 py-14 sm:px-10 lg:px-16 lg:py-20">
        <div className="mx-auto max-w-7xl">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-[440fr_780fr] lg:gap-x-[86px]">

            {/* Left — intro copy */}
            <div>
              <span className="mb-6 block text-[11px] font-medium tracking-[0.3em] text-neutral-400">
                SEND AN ENQUIRY
              </span>
              <h2 className="text-[42px] font-extralight leading-[115%] tracking-[-0.03em] text-neutral-900">
                Tell Us <span className="font-semibold">About Your Journey.</span>
              </h2>
              <p className="mt-6 text-[15px] font-normal leading-[180%] tracking-[-0.01em] text-neutral-500">
                Share a few details about your plans and requirements so our team can better understand your enquiry and help you discuss the next steps.
              </p>

              <div className="mt-10 border-t border-neutral-200 pt-10">
                <h3 className="mb-3 text-[18px] font-bold tracking-[-0.02em] text-neutral-900">
                  A few things worth including
                </h3>
                <p className="text-[15px] font-normal leading-[170%] tracking-[-0.01em] text-neutral-500">
                  Your travel dates and preferred times, full pickup and destination addresses, passenger numbers, luggage and any particular requirements will help frame the conversation.
                </p>
              </div>
            </div>

            {/* Right — form */}
            <form className="flex flex-col gap-8" onSubmit={handleSubmit} noValidate>
              {/* Honeypot — offscreen and hidden from assistive tech, so only bots fill it. */}
              <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, overflow: "hidden" }}>
                <label htmlFor="uts-company">Company</label>
                <input id="uts-company" type="text" name="company" tabIndex={-1} autoComplete="off"
                  value={fields.company} onChange={set("company")} />
              </div>

              <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">

                <Field label="First Name">
                  <input type="text" className={inputBase} placeholder="e.g. James" maxLength={80} autoComplete="given-name"
                    value={fields.firstName} onChange={set("firstName")} required />
                </Field>
                <Field label="Last Name">
                  <input type="text" className={inputBase} placeholder="e.g. Harrison" maxLength={80} autoComplete="family-name"
                    value={fields.lastName} onChange={set("lastName")} required />
                </Field>

                <Field label="Email Address">
                  <input type="email" className={inputBase} placeholder="you@example.com" maxLength={254} autoComplete="email"
                    value={fields.email} onChange={set("email")} required />
                </Field>
                <Field label="Telephone Number">
                  <PhoneFieldClient value={fields.phone} onChange={(v) => setFields((f) => ({ ...f, phone: v }))} />
                </Field>

                <Field label="Preferred Travel Date">
                  <DatePicker inputClassName={inputBase} value={travelDate ?? undefined} onChange={(d) => setTravelDate(d)} />
                </Field>

                <Field label="Pickup Location">
                  <input type="text" className={inputBase} placeholder="Address or postcode" maxLength={200}
                    value={fields.pickup} onChange={set("pickup")} />
                </Field>

                <Field label="Destination">
                  <input type="text" className={inputBase} placeholder="Address or postcode" maxLength={200}
                    value={fields.destination} onChange={set("destination")} />
                </Field>

                <Field label="Number of Passengers">
                  <div className="relative">
                    <select
                      className={`${inputBase} cursor-pointer appearance-none pr-10`}
                      value={fields.passengers}
                      onChange={set("passengers")}
                    >
                      <option value="">Select passengers</option>
                      {Array.from({ length: 16 }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>{n} passenger{n > 1 ? "s" : ""}</option>
                      ))}
                    </select>
                    <svg
                      width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                      className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400"
                      aria-hidden
                    >
                      <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                </Field>

                <Field label="Message" className="sm:col-span-2">
                  <textarea
                    rows={6}
                    maxLength={2000}
                    className={`${inputBase} resize-none`}
                    placeholder="Any additional information about your journey…"
                    value={fields.message}
                    onChange={set("message")}
                    required
                  />
                  <p className="mt-2 text-right text-[12px] text-neutral-400">{fields.message.length} / 2000</p>
                </Field>
              </div>

              {status === "error" && (
                <div className="flex items-center gap-2.5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isPending}
                className="group relative inline-flex w-fit items-center justify-between gap-4 overflow-hidden whitespace-nowrap rounded-full border border-transparent bg-neutral-900 text-white transition-colors duration-300 hover:border-white/40 disabled:opacity-60 disabled:cursor-not-allowed"
                style={{ padding: "16px 28px", fontSize: "0.68rem", letterSpacing: "0.2em", fontWeight: 600, textTransform: "uppercase" }}
              >
                {isPending ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Sending…
                  </span>
                ) : (
                  <PillButtonContent fill="white">Send Enquiry</PillButtonContent>
                )}
              </button>
            </form>
          </div>
        </div>
      </section>
    </Reveal>
  );
}
