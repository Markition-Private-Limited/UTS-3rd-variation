import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { BookingModel } from '@/models/Booking'
import { validateLocationRules, type ServiceType } from '@/lib/booking-validation'
import { calculateBookingPrice } from '@/lib/booking-price'
import { generateRef } from '@/lib/booking-ref'
import { normalizePhone } from '@/lib/phone'
import { verifyPaymentIntent } from '@/lib/payment'
import { sendBookingReceived, sendAdminAlert } from '@/lib/email'

// ─── Input shape ────────────────────────────────────────────────────────────

type ConfirmBody = {
  paymentIntentId: string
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

// ─── POST /api/bookings/confirm ──────────────────────────────────────────────
//
// Called by the frontend after the client-side Stripe payment succeeds.
// Verifies the PaymentIntent server-side, creates the booking record
// (status=Pending, payment_status=Paid), and sends the customer email +
// admin alert.
//
// Idempotent: if a booking already exists for this PaymentIntent it is
// returned immediately without re-sending emails.

export async function POST(req: NextRequest) {
  await connection()

  let body: ConfirmBody
  try {
    body = (await req.json()) as ConfirmBody
  } catch {
    return bad('Invalid JSON body.')
  }

  if (!body.paymentIntentId?.trim()) return bad('paymentIntentId is required.')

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
  if (!normalizedPhone) return bad('passengerPhone must be a valid international phone number.')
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

  await connectDB()

  // Idempotency: if a booking already exists for this PaymentIntent, return it
  const existing = await BookingModel.findOne({ transaction_reference: body.paymentIntentId })
  if (existing) {
    return NextResponse.json({
      ref: existing.ref,
      status: existing.status,
      payment_status: existing.payment_status,
      price: existing.price,
      currency: existing.currency,
      vehicleName: existing.vehicleName,
      passengerName: existing.passengerName,
      priceBreakdown: existing.priceBreakdown,
    })
  }

  // Server-side payment verification
  const payResult = await verifyPaymentIntent(body.paymentIntentId)
  if (!payResult.success) {
    return NextResponse.json({ error: payResult.reason }, { status: 402 })
  }

  // Location validation
  const locationCheck = await validateLocationRules(serviceType, pickup, dropoff, body.routeSlug)
  if (!locationCheck.ok) return bad(locationCheck.reason, 422)

  // Recalculate price server-side — authoritative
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

  // Create the booking record (Pending status, payment already Paid)
  const ref = generateRef()
  const booking = await BookingModel.create({
    ref,
    serviceType,
    vehicleSlug,
    vehicleTier: priceResult.vehicleTier,
    vehicleName: priceResult.vehicleName,
    pickup,
    dropoff,
    date,
    time,
    flightNumber: body.flightNumber ?? '',
    tripType: body.tripType ?? '',
    durationHours: body.durationHours ?? null,
    routeSlug: body.routeSlug ?? '',
    journeyType: serviceType === 'sightseeing-chauffeur' ? (body.journeyType === 'two-way' ? 'two-way' : 'one-way') : '',
    distanceKm: priceResult.distanceKm ?? null,
    passengerName,
    passengerEmail,
    passengerPhone: normalizedPhone,
    passengerCount,
    luggageCount,
    notes: body.notes ?? '',
    price: priceResult.price,
    currency: 'GBP',
    priceBreakdown: priceResult.breakdown,
    status: 'Pending',
    payment_status: 'Paid',
    transaction_reference: payResult.transactionRef,
  })

  await Promise.all([
    sendBookingReceived({
      ref: booking.ref,
      passengerName: booking.passengerName,
      passengerEmail: booking.passengerEmail,
      vehicleName: booking.vehicleName,
      serviceType: booking.serviceType,
      journeyType: booking.journeyType,
      pickup: booking.pickup,
      dropoff: booking.dropoff,
      date: booking.date,
      time: booking.time,
      price: booking.price,
      currency: booking.currency,
      passengerCount: booking.passengerCount,
      luggageCount: booking.luggageCount,
      flightNumber: booking.flightNumber || undefined,
    }),
    sendAdminAlert({
      ref: booking.ref,
      passengerName: booking.passengerName,
      passengerEmail: booking.passengerEmail,
      vehicleName: booking.vehicleName,
      serviceType: booking.serviceType,
      journeyType: booking.journeyType,
      pickup: booking.pickup,
      dropoff: booking.dropoff,
      date: booking.date,
      time: booking.time,
      price: booking.price,
      currency: booking.currency,
    }),
  ])

  return NextResponse.json(
    {
      ref: booking.ref,
      status: booking.status,
      payment_status: booking.payment_status,
      price: booking.price,
      currency: booking.currency,
      vehicleName: booking.vehicleName,
      passengerName: booking.passengerName,
      priceBreakdown: booking.priceBreakdown,
    },
    { status: 201 },
  )
}
