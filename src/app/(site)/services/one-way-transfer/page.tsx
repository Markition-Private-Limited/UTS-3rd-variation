import type { Metadata } from "next";
import { OneWayTransferHeroSection, OneWayTransferOverviewSection, OneWayTransferApproachSection, OneWayTransferExperienceSection, OneWayTransferScheduleSection, AirportTransfersFleetSection, FleetDiscoverCTA, OneWayTransferFaqSection, OneWayTransferCTASection } from "@/components/services";
import { FooterSection } from "@/components/footer/FooterSection";
import { Reveal } from "@/components/ui/reveal";

export const metadata: Metadata = {
  title: "One Way Transfer — United Travel Services",
  description: "A private chauffeur journey from one address to another anywhere in the UK, with United Travel Services.",
};

export default function OneWayTransferPage() {
  return (
    <>
      <main className="bg-white p-4">
        <Reveal>
          <OneWayTransferHeroSection />
        </Reveal>
      </main>
      <Reveal>
        <OneWayTransferOverviewSection />
      </Reveal>
      <Reveal>
        <OneWayTransferApproachSection />
      </Reveal>
      <Reveal>
        <OneWayTransferExperienceSection />
      </Reveal>
      <Reveal>
        <OneWayTransferScheduleSection />
      </Reveal>
      <Reveal>
        <AirportTransfersFleetSection />
      </Reveal>
      <Reveal>
        <FleetDiscoverCTA />
      </Reveal>
      <Reveal>
        <OneWayTransferFaqSection />
      </Reveal>
      <Reveal>
        <OneWayTransferCTASection />
      </Reveal>
      <div className="bg-white p-4">
        <Reveal>
          <FooterSection />
        </Reveal>
      </div>
    </>
  );
}
