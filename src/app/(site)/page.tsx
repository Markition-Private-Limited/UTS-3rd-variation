import { HeroSection } from "@/components/hero";
import { AboutSection } from "@/components/about";
import { ServicesSection } from "@/components/services";
import { WhySection } from "@/components/why";
import { FleetSection } from "@/components/fleet/FleetSection";
import { StackingCardsSection } from "@/components/stacking-cards/StackingCardsSection";
import { CTASection } from "@/components/cta/CTASection";
import { FooterSection } from "@/components/footer/FooterSection";
import { Reveal } from "@/components/ui/reveal";

export default function Home() {
  return (
    <>
      <main data-navbar-theme="light" className="bg-white p-4">
        <HeroSection />
        <div className="h-8 md:h-[42px]" />
        <Reveal className="-mx-4">
          <AboutSection />
        </Reveal>
      </main>
      <StackingCardsSection />
      <div data-navbar-theme="light" className="bg-white p-4">
        <div className="h-8 md:h-[42px]" />
        <ServicesSection />
        <div className="h-8 md:h-[42px]" />
        <Reveal>
          <WhySection />
        </Reveal>
      </div>
      <Reveal>
        <FleetSection />
      </Reveal>
      <Reveal>
        <CTASection />
      </Reveal>
      <div className="bg-white p-4">
        <Reveal>
          <FooterSection />
        </Reveal>
      </div>
    </>
  );
}
