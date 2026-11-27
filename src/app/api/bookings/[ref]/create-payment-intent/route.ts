import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { BookingModel } from '@/models/Booking'
import { createPaymentIntent } from '@/lib/payment'

// POST /api/bookings/:ref/create-payment-intent
// Creates a Stripe PaymentIntent for the booking and returns the clientSecret
// so the frontend can confirm it via Stripe Elements.
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ ref: string }> },
) {
  await connection()

  const { ref } = await params

  if (!ref?.trim()) {
    return NextResponse.json({ error: 'Booking reference is required.' }, { status: 400 })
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

  try {
    const { clientSecret, paymentIntentId } = await createPaymentIntent({
      bookingRef: booking.ref,
      amount: Math.round(booking.price * 100), // pence
      currency: booking.currency,
    })

    return NextResponse.json({ clientSecret, paymentIntentId, amount: booking.price, currency: booking.currency })
  } catch (err) {
    console.error('[create-payment-intent] Stripe error', err)
    return NextResponse.json({ error: 'Could not initialise payment. Please try again.' }, { status: 500 })
  }
}
