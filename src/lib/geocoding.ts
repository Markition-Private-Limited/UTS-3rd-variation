import 'server-only'

export type LatLng = { latitude: number; longitude: number }

type BBox = { latMin: number; latMax: number; lonMin: number; lonMax: number }

// Geographic bounding boxes for Greater London and each of the 10 supported
// route-destination cities. Used for real-coordinate boundary checks — not
// string matching.
const REGIONS: Record<string, { label: string; bbox: BBox }> = {
  london:       { label: 'Greater London',  bbox: { latMin: 51.28, latMax: 51.70, lonMin: -0.52, lonMax:  0.34 } },
  manchester:   { label: 'Manchester',      bbox: { latMin: 53.35, latMax: 53.65, lonMin: -2.35, lonMax: -1.90 } },
  leeds:        { label: 'Leeds',           bbox: { latMin: 53.70, latMax: 53.95, lonMin: -1.75, lonMax: -1.40 } },
  birmingham:   { label: 'Birmingham',      bbox: { latMin: 52.35, latMax: 52.62, lonMin: -2.00, lonMax: -1.60 } },
  brighton:     { label: 'Brighton',        bbox: { latMin: 50.78, latMax: 50.92, lonMin: -0.23, lonMax: -0.06 } },
  bristol:      { label: 'Bristol',         bbox: { latMin: 51.38, latMax: 51.56, lonMin: -2.73, lonMax: -2.45 } },
  cardiff:      { label: 'Cardiff',         bbox: { latMin: 51.44, latMax: 51.57, lonMin: -3.28, lonMax: -3.08 } },
  portsmouth:   { label: 'Portsmouth',      bbox: { latMin: 50.76, latMax: 50.87, lonMin: -1.13, lonMax: -0.99 } },
  southampton:  { label: 'Southampton',     bbox: { latMin: 50.87, latMax: 50.99, lonMin: -1.50, lonMax: -1.30 } },
  bournemouth:  { label: 'Bournemouth',     bbox: { latMin: 50.70, latMax: 50.80, lonMin: -1.97, lonMax: -1.77 } },
  cambridge:    { label: 'Cambridge',       bbox: { latMin: 52.16, latMax: 52.25, lonMin:  0.07, lonMax:  0.21 } },
}

export type RegionKey = keyof typeof REGIONS

function inBBox(latLng: LatLng, bbox: BBox): boolean {
  return (
    latLng.latitude  >= bbox.latMin && latLng.latitude  <= bbox.latMax &&
    latLng.longitude >= bbox.lonMin && latLng.longitude <= bbox.lonMax
  )
}

// Resolves an address string to lat/lng via Google Geocoding API.
// Throws a descriptive Error on HTTP failure, API-level failure, or no results.
export async function geocodeAddress(address: string): Promise<LatLng> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY
  if (!apiKey) throw new Error('GOOGLE_MAPS_API_KEY is not set')

  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${apiKey}`
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`Geocoding HTTP ${res.status} for address: ${address}`)
  }
  const data = (await res.json()) as {
    status: string
    results: Array<{ geometry: { location: { lat: number; lng: number } } }>
  }
  if (data.status === 'ZERO_RESULTS') {
    throw new GeocodingAddressError(`Address could not be resolved: "${address}". Please check that it is a valid, complete address.`)
  }
  if (data.status !== 'OK' || !data.results.length) {
    throw new Error(`Geocoding failed (${data.status}) for address: ${address}`)
  }
  const { lat, lng } = data.results[0].geometry.location
  return { latitude: lat, longitude: lng }
}

// Sentinel class so callers can distinguish "address unresolvable" from other
// geocoding errors (rate limit, network, bad key, etc.).
export class GeocodingAddressError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GeocodingAddressError'
  }
}

export type RegionCheckResult =
  | { inRegion: true; latLng: LatLng }
  | { inRegion: false; reason: string }

// Shared utility used by both Sightseeing (Part A) and Fixed-Route (Part B)
// validation. Geocodes `address` then checks whether the resulting coordinate
// falls within the named region's bounding box.
//
// Returns { inRegion: false, reason } instead of throwing so callers get a
// user-readable message; only genuine API failures (bad key, network, etc.)
// propagate as thrown errors.
export async function isInRegion(address: string, regionKey: RegionKey): Promise<RegionCheckResult> {
  const region = REGIONS[regionKey]
  if (!region) throw new Error(`Unknown region key: ${regionKey}`)

  let latLng: LatLng
  try {
    latLng = await geocodeAddress(address)
  } catch (err) {
    if (err instanceof GeocodingAddressError) {
      return { inRegion: false, reason: err.message }
    }
    throw err
  }

  if (!inBBox(latLng, region.bbox)) {
    return {
      inRegion: false,
      reason: `The address "${address}" does not appear to be within ${region.label}.`,
    }
  }
  return { inRegion: true, latLng }
}

// True when the address resolves to a place in the United Kingdom. Uses the
// geocoder's country code, since a bounding box would also take in Ireland.
export async function isInUk(address: string): Promise<boolean> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY
  if (!apiKey) throw new Error('GOOGLE_MAPS_API_KEY is not set')

  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&region=gb&key=${apiKey}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Geocoding HTTP ${res.status} for address: ${address}`)
  const data = (await res.json()) as {
    status: string
    results: Array<{ address_components: Array<{ short_name: string; types: string[] }> }>
  }
  if (data.status === 'ZERO_RESULTS') return false
  if (data.status !== 'OK') throw new Error(`Geocoding failed (${data.status}) for address: ${address}`)
  return data.results[0].address_components.some((c) => c.types.includes('country') && c.short_name === 'GB')
}
