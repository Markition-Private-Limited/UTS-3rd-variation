import { NextRequest, NextResponse, connection } from 'next/server'
import { validateLocationRules, type ServiceType } from '@/lib/booking-validation'
import { calculateBookingPrice } from '@/lib/booking-price'
import { createPaymentIntent } from '@/lib/payment'
import { normalizePhone } from '@/lib/phone'

// ─── Input shape ────────────────────────────────────────────────────────────

type PreparePaymentBody = {
  serviceType: ServiceType
  vehicleSlug: string
  pickup: string
  dropoff: string
  date: string
  time: string
  flightNumber?: string
  tripType?: 'departure' | 'arrival'
  durationHours?: number
  routeSlug?: string
  journeyType?: 'one-way' | 'two-way'
  passengerName: string
  passengerEmail: string
  passengerPhone: string
  passengerCount: number
  luggageCount: number
  notes?: string
}

const VALID_SERVICE_TYPES: ServiceType[] = [
  'airport-transfer',
  'day-booking',
  'one-way-transfer',
  'fixed-route',
  'city-to-city',
  'sightseeing-chauffeur',
]

function bad(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status })
}

// ─── POST /api/bookings ──────────────────────────────────────────────────────
//
// Validates the booking request, calculates the server-authoritative price,
// and creates a Stripe PaymentIntent.
//
// No booking record is written here — the booking is only persisted once
// payment succeeds, via POST /api/bookings/confirm.

export async function POST(req: NextRequest) {
  await connection()

  let body: PreparePaymentBody
  try {
    body = (await req.json()) as PreparePaymentBody
  } catch {
    return bad('Invalid JSON body.')
  }

  const {
    serviceType, vehicleSlug, pickup, dropoff, date, time,
    passengerName, passengerEmail, passengerPhone, passengerCount, luggageCount,
  } = body

  if (!VALID_SERVICE_TYPES.includes(serviceType)) return bad(`Unknown serviceType '${serviceType}'.`)
  if (!vehicleSlug?.trim()) return bad('vehicleSlug is required.')
  if (!pickup?.trim()) return bad('pickup is required.')
  if (!dropoff?.trim()) return bad('dropoff is required.')
  if (!date?.trim()) return bad('date is required.')
  if (!time?.trim()) return bad('time is required.')
  if (!passengerName?.trim()) return bad('passengerName is required.')
  if (!passengerEmail?.trim()) return bad('passengerEmail is required.')
  if (typeof passengerPhone !== 'string' || !passengerPhone.trim()) return bad('passengerPhone is required.')
  const normalizedPhone = normalizePhone(passengerPhone)
  if (!normalizedPhone) return bad('passengerPhone must be a valid international phone number (e.g. +447700900123).')
  if (typeof passengerCount !== 'number' || passengerCount < 1) return bad('passengerCount must be ≥ 1.')
  if (typeof luggageCount !== 'number' || luggageCount < 0) return bad('luggageCount must be ≥ 0.')

  if (
    (serviceType === 'day-booking' || serviceType === 'sightseeing-chauffeur') &&
    (typeof body.durationHours !== 'number' || body.durationHours < 1)
  ) {
    return bad('durationHours is required for time-based services.')
  }

  if ((serviceType === 'fixed-route' || serviceType === 'city-to-city') && !body.routeSlug?.trim()) {
    return bad('routeSlug is required for fixed-route bookings.')
  }

  const locationCheck = await validateLocationRules(serviceType, pickup, dropoff, body.routeSlug)
  if (!locationCheck.ok) return bad(locationCheck.reason, 422)

  const priceResult = await calculateBookingPrice({
    serviceType,
    vehicleSlug,
    pickup,
    dropoff,
    durationHours: body.durationHours,
    routeSlug: body.routeSlug,
    journeyType: body.journeyType,
  })
  if (!priceResult.ok) return bad(priceResult.reason, 422)

  try {
    const { clientSecret } = await createPaymentIntent({
      amount: Math.round(priceResult.price * 100), // pence
      currency: 'GBP',
    })
    return NextResponse.json({
      clientSecret,
      price: priceResult.price,
      currency: 'GBP',
      priceBreakdown: priceResult.breakdown,
    })
  } catch (err) {
    console.error('[bookings/prepare-payment] Stripe error', err)
    return NextResponse.json({ error: 'Could not initialise payment. Please try again.' }, { status: 500 })
  }
}
