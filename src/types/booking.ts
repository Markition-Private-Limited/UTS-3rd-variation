export type ServiceType = 'airport-transfer' | 'day-booking' | 'one-way-transfer' | 'sightseeing-chauffeur' | 'city-to-city';

export type JourneyType = 'one-way' | 'two-way';

export type VehicleTier = 'economy' | 'business' | 'first' | 'mpv' | 'first-class-van' | 'van' | 'standard-van';

export interface Vehicle {
  id: string;  // DB slug or legacy VehicleTier value
  name: string;
  categoryName: string;
  modelExample: string;
  passengers: number;
  luggage: number;
  image: string;
  image2: string;
  cardImage?: string;  // portrait-cropped variant for booking flow cards
  description: string;
  features: string[];
  airportRateKm: number | null;
  dayRateHour: number | null;
  hourlyRateHour: number | null;
  fixedFare?: number;
}

export interface BookingState {
  serviceType: ServiceType;
  selectedVehicleId: string;  // DB slug
  transferDirection: 'departure' | 'arrival';
  sampleDistanceKm: number | null;
  flightNumber: string;
  airportTerminal: string;
  pickupAddress: string;
  destinationAddress: string;
  pickupDate: string;
  pickupTime: string;
  durationHours: number;
  journeyType: JourneyType;  // sightseeing only
  passengers: number;
  luggageCount: number;
  luggageType: 'carry-on' | 'check-in' | 'large';
  specialInstructions: string;
  // city-to-city only
  routeSlug?: string;
  flatFare?: number;
  pickupCity?: string;
  dropoffCity?: string;
}
