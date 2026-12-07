import Image from "next/image";
import { Reveal } from "@/components/ui/reveal";

export function OneWayTransferOverviewSection() {
  return (
    <Reveal>
    <section className="bg-white px-6 py-14 sm:px-10 lg:px-16 lg:py-20">
      <div className="mx-auto max-w-[min(92vw,1800px)]">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[880fr_760fr] lg:gap-x-[86px]">
          <div className="relative w-full overflow-hidden rounded-2xl" style={{ aspectRatio: "880/620" }}>
            <Image
              src="/services/hourly-chauffeur-overview.webp"
              alt="Businessman reviewing papers and writing in a notebook in the back of a chauffeur car"
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
            />
          </div>

          <div>
            <span className="mb-6 block text-[11px] font-medium tracking-[0.3em] text-neutral-400">
              A DIRECT JOURNEY
            </span>
            <h2 className="mb-6 text-[42px] font-extralight leading-[115%] tracking-[-0.03em] text-neutral-900 lg:text-[48px]">
              One Journey, <span className="font-semibold">Door to Door.</span>
            </h2>
            <p className="text-[15px] font-normal leading-[180%] tracking-[-0.01em] text-neutral-500">
              Some journeys simply need to start at one address and finish at another. One Way Transfer is a private chauffeur journey between any two addresses in the United Kingdom, whether for business, a family visit, an event or a move between hotels. Enter your pickup and drop-off addresses, date, time and passenger numbers to see vehicle options. The price is based on the road distance and the vehicle you choose.
            </p>
          </div>
        </div>
      </div>
    </section>
    </Reveal>
  );
}
