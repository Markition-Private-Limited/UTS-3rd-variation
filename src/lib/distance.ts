// Swappable distance-lookup abstraction.
// Downstream code (booking-price.ts) only depends on this interface —
// swapping the provider requires no changes outside this file.
//
// Geocoding is handled by geocoding.ts — imported here to avoid duplicating
// the Google Geocoding API integration.

import { geocodeAddress, type LatLng } from '@/lib/geocoding'

export type DistanceResult = {
  km: number
  source: 'mock' | 'google-maps' | 'osrm'
}

async function routeDistanceMeters(
  origin: LatLng,
  destination: LatLng,
  apiKey: string,
): Promise<number> {
  const res = await fetch(
    `https://routes.googleapis.com/directions/v2:computeRoutes`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'routes.distanceMeters',
      },
      body: JSON.stringify({
        origin: { location: { latLng: origin } },
        destination: { location: { latLng: destination } },
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_UNAWARE',
      }),
    },
  )
  if (!res.ok) {
    throw new Error(`Routes API HTTP ${res.status}`)
  }
  const data = (await res.json()) as {
    routes?: Array<{ distanceMeters?: number }>
    error?: { message: string }
  }
  if (data.error) {
    throw new Error(`Routes API error: ${data.error.message}`)
  }
  const meters = data.routes?.[0]?.distanceMeters
  if (typeof meters !== 'number') {
    throw new Error('Routes API returned no distance — route may be unresolvable')
  }
  return meters
}

export async function getDistanceKm(
  pickup: string,
  dropoff: string,
): Promise<DistanceResult> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY
  if (!apiKey) {
    throw new Error('GOOGLE_MAPS_API_KEY is not set')
  }

  const [originLatLng, destLatLng] = await Promise.all([
    geocodeAddress(pickup),
    geocodeAddress(dropoff),
  ])

  const meters = await routeDistanceMeters(originLatLng, destLatLng, apiKey)
  return { km: Math.round((meters / 1000) * 10) / 10, source: 'google-maps' }
}
