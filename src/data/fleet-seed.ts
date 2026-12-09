// Tab order shown on the frontend — Economy added back per the UTS Fleet & Rate Card.
export const CATEGORIES = [
  "All",
  "First Class",
  "Business Class",
  "Economy saloon",
  "MPV",
  "First Class Van",
  "Business Class Van",
  "Standard Van",
]

// Rates transcribed from "UTS Fleet & Rate Card - Rate Card.pdf".
// City to City is blank on the source card — stored as tbd/null until priced.
function ratesFor(tier: "Economy" | "Business" | "Business Van" | "First" | "MPV" | "1st class Van" | "Standard Van") {
  const TABLE: Record<string, { airport: number; day: number; hourly: number }> = {
    "Economy":        { airport: 2.00, day: 30.00, hourly: 30.00 },
    "Business":       { airport: 2.50, day: 50.00, hourly: 50.00 },
    "Business Van":   { airport: 3.00, day: 65.00, hourly: 60.00 },
    "First":          { airport: 3.50, day: 80.00, hourly: 70.00 },
    "MPV":            { airport: 2.50, day: 55.00, hourly: 45.00 },
    "1st class Van":  { airport: 3.50, day: 80.00, hourly: 70.00 },
    "Standard Van":   { airport: 2.80, day: 60.00, hourly: 55.00 },
  }
  const r = TABLE[tier]
  return [
    { service: "Airport Transfer", amount: r.airport, unit: "per_km", notes: "" },
    { service: "Day Booking", amount: r.day, unit: "per_hour_min_4hr", notes: "4-hour minimum" },
    { service: "Hourly Chauffeur", amount: r.hourly, unit: "per_hour_min_4hr", notes: "4-hour minimum" },
    { service: "City to City", amount: null, unit: "tbd", notes: "Not yet priced" },
  ]
}

export const VEHICLES = [
  {
    slug: "first-class",
    tier: "First",
    categories: ["First Class"],
    name: "Mercedes-Benz S-Class / BMW i7 or similar",
    description: "The pinnacle of luxury chauffeur travel — effortless elegance and superior comfort for every occasion.",
    image: "/images/fleet/s-class-collection.png",

    image2: "/images/fleet-cards/first-class-2.webp",

    cardImage: "/images/fleet-cards/first-class-1-card.webp",
    seats: 4,
    luggage: 3,
    rates: ratesFor("First"),
  },
  {
    slug: "first-class-bmw-i7",
    tier: "First",
    categories: ["First Class"],
    name: "BMW i7 / Mercedes-Benz S-Class or similar",
    description: "The pinnacle of luxury chauffeur travel — effortless elegance and superior comfort for every occasion.",
    image: "/images/fleet/first-class-bmw-i7-v5.png",

    image2: "/images/fleet-cards/first-class-2.webp",

    cardImage: "/images/fleet-cards/first-class-bmw-i7-1-card.webp",
    seats: 4,
    luggage: 3,
    rates: ratesFor("First"),
  },
  {
    slug: "business-class-bmw-5-series",
    tier: "Business",
    categories: ["Business Class"],
    name: "BMW 5 Series / Mercedes-Benz E-Class or similar",
    description: "Premium business travel in refined comfort, perfect for corporate clients and professional journeys.",
    image: "/images/fleet/business-class-bmw-5-series-v5.png",

    image2: "/images/fleet-cards/business-class-2.webp",

    cardImage: "/images/fleet-cards/business-class-bmw-5-series-1-card.webp",
    seats: 4,
    luggage: 3,
    rates: ratesFor("Business"),
  },
  {
    slug: "business-class",
    tier: "Business",
    categories: ["Business Class"],
    name: "Mercedes-Benz E-Class / BMW 5 Series or similar",
    description: "Premium business travel in refined comfort, perfect for corporate clients and professional journeys.",
    image: "/images/fleet/business-class-mercedes-e-class.png",

    image2: "/images/fleet-cards/business-class-2.webp",

    cardImage: "/images/fleet-cards/business-class-1-card.webp",
    seats: 4,
    luggage: 3,
    rates: ratesFor("Business"),
  },
  {
    slug: "economy-saloon",
    tier: "Economy",
    categories: ["Economy saloon"],
    name: "VW Passat / Kia Niro or similar",
    description: "Reliable, comfortable saloon travel at an accessible rate — ideal for everyday transfers.",
    image: "/images/fleet/economy-saloon-vw-passat.png",

    image2: "/images/fleet-cards/economy-saloon-2.webp",

    cardImage: "/images/fleet-cards/economy-saloon-1-card.webp",
    seats: 4,
    luggage: 2,
    rates: ratesFor("Economy"),
    showInAll: false,
  },
  {
    slug: "mpv",
    tier: "MPV",
    categories: ["MPV"],
    name: "VW Sharan / Ford Galaxy or similar",
    description: "Versatile multi-purpose vehicle combining flexibility and comfort for groups of up to 7 passengers.",
    image: "/images/fleet/mpv-vw-sharan.png",

    image2: "/images/fleet-cards/mpv-2.webp",

    cardImage: "/images/fleet-cards/mpv-1-card.webp",
    seats: 7,
    luggage: 5,
    rates: ratesFor("MPV"),
  },
  {
    slug: "first-class-van",
    tier: "1st class Van",
    categories: ["First Class Van", "First Class"],
    name: "Mercedes-Benz V-Class or similar",
    description: "Spacious first-class van travel for groups seeking luxury, privacy, and ample luggage capacity.",
    image: "/images/fleet/first-class-van-mercedes-v-class.png",

    image2: "/images/fleet-cards/first-class-van-2.webp",

    cardImage: "/images/fleet-cards/first-class-van-1-card.webp",
    seats: 6,
    luggage: 6,
    rates: ratesFor("1st class Van"),
  },
  {
    slug: "business-class-van",
    tier: "Business Van",
    categories: ["Business Class Van", "Business Class"],
    name: "Mercedes-Benz Vito or similar",
    description: "Large group transfers in a well-appointed van — ideal for families, teams, and events.",
    image: "/images/fleet/mercedes-vito.png",

    image2: "/images/fleet-cards/business-class-van-2.webp",

    cardImage: "/images/fleet-cards/business-class-van-1-card.webp",
    seats: 9,
    luggage: 8,
    rates: ratesFor("Business Van"),
  },
  {
    slug: "standard-van",
    tier: "Standard Van",
    categories: ["Standard Van"],
    name: "Hyundai i800 / VW Transporter or similar",
    description: "Reliable and spacious standard van for larger groups and extended luggage requirements.",
    image: "/images/fleet/standard-van-hyundai-i800.png",

    image2: "/images/fleet-cards/standard-van-2.webp",

    cardImage: "/images/fleet-cards/standard-van-1-card.webp",
    seats: 8,
    luggage: 8,
    rates: ratesFor("Standard Van"),
  },
]
