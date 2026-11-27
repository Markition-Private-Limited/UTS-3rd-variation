import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { BookingModel } from '@/models/Booking'
import { verifyPaymentIntent } from '@/lib/payment'
import { sendAdminAlert } from '@/lib/email'

// POST /api/bookings/:ref/pay
//
// Called after the frontend confirms a PaymentIntent via Stripe Elements.
// Verifies the PaymentIntent server-side, then transitions the booking:
//   success → payment_status=Paid / stores Stripe PI id / alerts admin
//   failure → payment_status=Failed / status stays Pending / returns 402
//
// NOTE: A successful payment does NOT auto-confirm the booking.
// Status remains Pending until an admin explicitly confirms via
// PATCH /api/admin/bookings/:ref/status.

type PayBody = {
  paymentIntentId?: string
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
    // ignore parse failure — we'll catch missing paymentIntentId below
  }

  if (!body.paymentIntentId) {
    return NextResponse.json({ error: 'paymentIntentId is required.' }, { status: 400 })
  }

  await connectDB()

  const booking = await BookingModel.findOne({ ref })
  if (!booking) {
    return NextResponse.json({ error: `Booking '${ref}' not found.` }, { status: 404 })
  }

  if (booking.payment_status === 'Paid') {
    return NextResponse.json({ error: 'This booking has already been paid.' }, { status: 409 })
  }

  if (booking.status === 'Cancelled') {
    return NextResponse.json({ error: 'Cancelled bookings cannot be paid.' }, { status: 409 })
  }

  // Verify the PaymentIntent via the Stripe API — never trust the client alone
  const result = await verifyPaymentIntent(body.paymentIntentId)

  if (!result.success) {
    booking.payment_status = 'Failed'
    await booking.save()
    return NextResponse.json({ error: result.reason }, { status: 402 })
  }

  // ── Success path ─────────────────────────────────────────────────────────
  // Status intentionally stays 'Pending' — admin must confirm explicitly.
  booking.payment_status = 'Paid'
  booking.transaction_reference = result.transactionRef
  await booking.save()

  // Alert admin that a payment has been received and is awaiting confirmation.
  await sendAdminAlert({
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
  })

  return NextResponse.json({
    ref: booking.ref,
    status: booking.status,
    payment_status: booking.payment_status,
    transaction_reference: booking.transaction_reference,
    price: booking.price,
    currency: booking.currency,
    vehicleName: booking.vehicleName,
    passengerName: booking.passengerName,
    priceBreakdown: booking.priceBreakdown,
  })
}
