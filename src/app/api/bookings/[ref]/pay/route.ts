import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { BookingModel } from '@/models/Booking'
import { processPayment } from '@/lib/payment'
import { sendBookingConfirmation, sendAdminAlert } from '@/lib/email'

// POST /api/bookings/:ref/pay
//
// Runs the full payment adapter loop:
//   1. Verify booking exists and is Pending
//   2. Call processPayment (shell or real Stripe — same interface)
//   3a. Success → set status=Confirmed, payment_status=Paid, store transaction_reference
//       + fire confirmation + admin alert emails
//   3b. Failure → set payment_status=Failed, return 402 with reason
//
// The booking's status is NEVER changed by the frontend — only by this route.

type PayBody = {
  cardLast4?: string
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ ref: string }> },
) {
  await connection()

  const { ref } = await params

  if (!ref?.trim()) {
    return NextResponse.json({ error: 'Booking reference is required.' }, { status: 400 })
  }

  let body: PayBody = {}
  try {
    body = (await req.json()) as PayBody
  } catch {
    // cardLast4 is optional metadata — not required for the shell
  }

  await connectDB()

  const booking = await BookingModel.findOne({ ref })
  if (!booking) {
    return NextResponse.json({ error: `Booking '${ref}' not found.` }, { status: 404 })
  }

  if (booking.status === 'Confirmed') {
    return NextResponse.json({ error: 'This booking has already been paid and confirmed.' }, { status: 409 })
  }

  if (booking.status === 'Cancelled') {
    return NextResponse.json({ error: 'Cancelled bookings cannot be paid.' }, { status: 409 })
  }

  // ── Run payment adapter ──────────────────────────────────────────────────
  const result = await processPayment({
    bookingRef: booking.ref,
    amount: Math.round(booking.price * 100), // pence
    currency: booking.currency,
    cardLast4: body.cardLast4 ?? '0000',
  })

  if (!result.success) {
    // Record the failed attempt — booking stays Pending, payment_status = Failed
    booking.payment_status = 'Failed'
    await booking.save()
    return NextResponse.json({ error: result.reason }, { status: 402 })
  }

  // ── Success path ─────────────────────────────────────────────────────────
  booking.status = 'Confirmed'
  booking.payment_status = 'Paid'
  booking.transaction_reference = result.transactionRef
  await booking.save()

  // Fire emails — both must succeed silently (never throw)
  await Promise.all([
    sendBookingConfirmation({
      ref: booking.ref,
      passengerName: booking.passengerName,
      passengerEmail: booking.passengerEmail,
      vehicleName: booking.vehicleName,
      pickup: booking.pickup,
      dropoff: booking.dropoff,
      date: booking.date,
      time: booking.time,
      price: booking.price,
      currency: booking.currency,
    }),
    sendAdminAlert({
      ref: booking.ref,
      passengerName: booking.passengerName,
      passengerEmail: booking.passengerEmail,
      vehicleName: booking.vehicleName,
      serviceType: booking.serviceType,
      pickup: booking.pickup,
      dropoff: booking.dropoff,
      date: booking.date,
      time: booking.time,
      price: booking.price,
      currency: booking.currency,
    }),
  ])

  return NextResponse.json({
    ref: booking.ref,
    status: booking.status,
    payment_status: booking.payment_status,
    transaction_reference: booking.transaction_reference,
    price: booking.price,
    currency: booking.currency,
    vehicleName: booking.vehicleName,
    passengerName: booking.passengerName,
  })
}
