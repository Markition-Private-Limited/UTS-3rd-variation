'use client';

import React from 'react';
import { Vehicle, ServiceType } from '@/types/booking';

interface ShowcaseCarouselProps {
  serviceType: ServiceType;
  selectedVehicle: Vehicle;
}

export const ShowcaseCarousel: React.FC<ShowcaseCarouselProps> = ({ serviceType, selectedVehicle }) => {
  const slidesByService: Record<ServiceType, Array<{ image: string; caption: string; heading?: string; subtext: string }>> = {
    'airport-transfer': [
      {
        image: '/booking/images/uts_airport_hero_v3.webp',
        caption: 'A composed, private journey from door to terminal.',
        subtext: `Refined executive travel for every airport journey. The ${selectedVehicle.name} provides a composed, private environment with a professional chauffeur and full luggage assistance.`,
      },
      {
        image: selectedVehicle.image2 || selectedVehicle.image,
        caption: `Exemplary ${selectedVehicle.name} craftsmanship and comfort.`,
        subtext: `Every ${selectedVehicle.modelExample} in the UTS fleet is meticulously sanitised, climate-regulated, and inspected before pickup.`,
      },
    ],
    'day-booking': [
      {
        image: '/booking/images/uts_city_day_hero_1793099459902.jpg',
        caption: "Effortless corporate mobility through London's financial heart.",
        subtext: `Your dedicated executive chauffeur is on standby throughout your day in Mayfair, Canary Wharf, or the City. Step out between meetings with zero parking or transit friction.`,
      },
      {
        image: selectedVehicle.image2 || selectedVehicle.image,
        caption: 'One dedicated chauffeur. A day entirely your own.',
        heading: 'Your Schedule. Your Chauffeur. Your Pace.',
        subtext: 'From early meetings in the City to afternoon appointments in Mayfair, enjoy the convenience of a private chauffeur who stays with your schedule throughout the booked period.',
      },
    ],
    'hourly-chauffeur': [
      {
        image: '/booking/images/uts_hourly_hero_1793099460597.jpg',
        caption: 'Bespoke chauffeur travel, precisely on your personal schedule.',
        subtext: `From private boutique shopping on Bond Street to fine dining in Mayfair, experience seamless hourly chauffeur freedom with wait-and-return flexibility.`,
      },
      {
        image: selectedVehicle.image2 || selectedVehicle.image,
        caption: 'London, on your terms.',
        heading: 'More Freedom in Every Hour.',
        subtext: 'From back-to-back appointments to an afternoon exploring the capital, enjoy a private chauffeur experience designed around your plans.',
      },
    ],
    'sightseeing-chauffeur': [
      {
        image: '/booking/images/uts_airport_hero_v3.webp',
        caption: "London's landmarks, at an unhurried, elevated pace.",
        subtext: "Discover London's most iconic sights with a knowledgeable private chauffeur. From the Tower of London to Buckingham Palace, every stop is seamlessly arranged.",
      },
      {
        image: selectedVehicle.image2 || selectedVehicle.image,
        caption: `Arrive at every landmark in the ${selectedVehicle.name}.`,
        heading: 'Your Private London Tour.',
        subtext: "No queues, no itinerary stress — just a composed, premium experience across the city's most celebrated destinations.",
      },
    ],
    'city-to-city': [
      {
        image: '/booking/images/uts_airport_hero_v3.webp',
        caption: 'A composed intercity journey, door to door.',
        subtext: `Travel between London and your destination in complete comfort. Flat-fare pricing, a professional chauffeur, and no hidden charges — just a seamless intercity experience.`,
      },
      {
        image: selectedVehicle.image2 || selectedVehicle.image,
        caption: `The ${selectedVehicle.name} — your intercity companion.`,
        heading: 'Fixed Fare. No Surprises.',
        subtext: 'Every city-to-city route is priced as a flat fare, confirmed at booking. No distance surcharges, no congestion add-ons — just the price you agreed.',
      },
    ],
  };

  // Only the selected vehicle's own photo is shown.
  const activeSlide = slidesByService[serviceType][1];

  return (
    <section className="mb-14">
      <div className="relative aspect-[16/9] sm:aspect-[21/9] rounded-2xl overflow-hidden bg-zinc-900 shadow-md group">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={activeSlide.image} alt={activeSlide.caption} className="w-full h-full object-cover transition-opacity duration-700" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
        <div className="absolute top-4 right-5 text-white/70 font-black tracking-widest text-sm uppercase">UTS</div>

        <div className="absolute bottom-5 left-5 right-5 sm:left-7 sm:right-7">
          <p className="text-white font-medium text-base sm:text-xl lg:text-2xl tracking-tight drop-shadow-sm max-w-2xl">
            {activeSlide.caption}
          </p>
        </div>
      </div>
      <div className="mt-5 max-w-3xl">
        {activeSlide.heading && (
          <h3 className="text-lg sm:text-xl font-bold text-zinc-950 mb-1.5">{activeSlide.heading}</h3>
        )}
        <p className="text-sm sm:text-base text-zinc-700 leading-relaxed font-normal">{activeSlide.subtext}</p>
      </div>
    </section>
  );
};
