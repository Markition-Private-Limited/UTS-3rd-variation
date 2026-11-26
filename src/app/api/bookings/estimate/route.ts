import { NextRequest, NextResponse, connection } from 'next/server'
import { calculateBookingPrice } from '@/lib/booking-price'
import type { ServiceType } from '@/lib/booking-validation'

const VALID: ServiceType[] = [
  'airport-transfer', 'day-booking', 'hourly-chauffeur',
  'fixed-route', 'city-to-city', 'sightseeing-chauffeur',
]

// Returns a live price estimate for the sidebar — same calculation as POST
// /api/bookings but without persisting anything. The airport-transfer case
// calls the Google Routes API so the distance (and therefore the price)
// reflects the actual pickup/dropoff addresses.
export async function GET(req: NextRequest) {
  await connection()

  const p = req.nextUrl.searchParams
  const serviceType = p.get('serviceType') as ServiceType | null
  const vehicleSlug = p.get('vehicleSlug') ?? ''
  const pickup      = p.get('pickup')      ?? ''
  const dropoff     = p.get('dropoff')     ?? ''
  const durationHours = p.get('durationHours') ? Number(p.get('durationHours')) : undefined
  const routeSlug     = p.get('routeSlug') ?? undefined

  if (!serviceType || !VALID.includes(serviceType)) {
    return NextResponse.json({ ok: false, reason: 'Invalid serviceType' }, { status: 400 })
  }
  if (!vehicleSlug || !pickup || !dropoff) {
    return NextResponse.json({ ok: false, reason: 'Missing required params' }, { status: 400 })
  }

  try {
    const result = await calculateBookingPrice({
      serviceType,
      vehicleSlug,
      pickup,
      dropoff,
      durationHours,
      routeSlug,
    })
    return NextResponse.json(result)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[estimate] calculateBookingPrice threw:', message)
    return NextResponse.json({ ok: false, reason: message }, { status: 500 })
  }
}
