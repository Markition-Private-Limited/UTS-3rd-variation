import 'server-only'
import { isInRegion, type RegionKey } from '@/lib/geocoding'

export type ServiceType =
  | 'airport-transfer'
  | 'day-booking'
  | 'hourly-chauffeur'
  | 'fixed-route'
  | 'city-to-city'
  | 'sightseeing-chauffeur'

export type LocationCheckResult = { ok: true } | { ok: false; reason: string }

// Part A — Sightseeing Chauffeur: both addresses must fall within Greater London.
// Uses real geocoding via isInRegion(); rejects if either address is outside the
// Greater London bounding box, or cannot be resolved at all.
async function validateSightseeingLocation(
  pickup: string,
  dropoff: string,
): Promise<LocationCheckResult> {
  const [pickupCheck, dropoffCheck] = await Promise.all([
    isInRegion(pickup, 'london'),
    isInRegion(dropoff, 'london'),
  ])

  if (!pickupCheck.inRegion) {
    return { ok: false, reason: `Pickup address is not within Greater London — ${pickupCheck.reason}` }
  }
  if (!dropoffCheck.inRegion) {
    return { ok: false, reason: `Drop-off address is not within Greater London — ${dropoffCheck.reason}` }
  }
  return { ok: true }
}

// Maps each fixed-route slug to the region key for the non-London city end.
// Slugs follow the pattern london-{city}; this is the authoritative list of
// supported routes — adding a new slug here is the only change needed.
const ROUTE_CITY_REGION: Record<string, RegionKey> = {
  'london-manchester':  'manchester',
  'london-leeds':       'leeds',
  'london-birmingham':  'birmingham',
  'london-brighton':    'brighton',
  'london-bristol':     'bristol',
  'london-cardiff':     'cardiff',
  'london-portsmouth':  'portsmouth',
  'london-southampton': 'southampton',
  'london-bournemouth': 'bournemouth',
  'london-cambridge':   'cambridge',
}

// Part B — Fixed-Route / City-to-City: one end must geocode to Greater London,
// the other must geocode to the city the selected route slug indicates.
// Reuses the same isInRegion() shared utility as Part A.
async function validateFixedRouteLocation(
  pickup: string,
  dropoff: string,
  routeSlug: string,
): Promise<LocationCheckResult> {
  const cityRegion = ROUTE_CITY_REGION[routeSlug]
  if (!cityRegion) {
    return { ok: false, reason: `Route '${routeSlug}' is not a recognised fixed route.` }
  }

  const [pickupLondon, pickupCity, dropoffLondon, dropoffCity] = await Promise.all([
    isInRegion(pickup,  'london'),
    isInRegion(pickup,  cityRegion),
    isInRegion(dropoff, 'london'),
    isInRegion(dropoff, cityRegion),
  ])

  const pickupIsLondon  = pickupLondon.inRegion
  const dropoffIsLondon = dropoffLondon.inRegion
  const pickupIsCity    = pickupCity.inRegion
  const dropoffIsCity   = dropoffCity.inRegion

  // Neither end is London
  if (!pickupIsLondon && !dropoffIsLondon) {
    return {
      ok: false,
      reason:
        'Fixed-route bookings require one address to be within Greater London. ' +
        'Neither the pickup nor the drop-off resolves to a London location.',
    }
  }

  // London end confirmed — now verify the other end matches the selected route's city
  if (pickupIsLondon && !dropoffIsCity) {
    return {
      ok: false,
      reason:
        `The drop-off address does not match the selected route city. ` +
        `Route '${routeSlug}' requires the non-London address to be in ${dropoffCity.reason?.replace(/^The address.*does not appear to be within /, '') ?? cityRegion}.`,
    }
  }
  if (dropoffIsLondon && !pickupIsCity) {
    return {
      ok: false,
      reason:
        `The pickup address does not match the selected route city. ` +
        `Route '${routeSlug}' requires the non-London address to be in ${pickupCity.reason?.replace(/^The address.*does not appear to be within /, '') ?? cityRegion}.`,
    }
  }

  return { ok: true }
}

// Main exported validator — now async because real geocoding is performed for
// Sightseeing and Fixed-Route services. Airport Transfer, Day Booking, and
// Hourly Chauffeur have no location restriction and return synchronously.
export async function validateLocationRules(
  serviceType: ServiceType,
  pickup: string,
  dropoff: string,
  routeSlug?: string,
): Promise<LocationCheckResult> {
  if (serviceType === 'sightseeing-chauffeur') {
    return validateSightseeingLocation(pickup, dropoff)
  }

  if (serviceType === 'fixed-route' || serviceType === 'city-to-city') {
    if (!routeSlug) {
      return { ok: false, reason: 'routeSlug is required for fixed-route location validation.' }
    }
    return validateFixedRouteLocation(pickup, dropoff, routeSlug)
  }

  // airport-transfer, day-booking, hourly-chauffeur: no location restriction
  return { ok: true }
}
