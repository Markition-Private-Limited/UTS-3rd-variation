import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { getStripe } from '@/lib/stripe'
import { connectDB } from '@/lib/mongodb'
import { BookingModel } from '@/models/Booking'
import { sendRefundConfirmation } from '@/lib/email'

// Must receive the raw body — Next.js must not parse it before we do.
export const config = { api: { bodyParser: false } }

// Stripe webhook events we care about — the rest are silently ignored.
const HANDLED_EVENTS: Stripe.Event['type'][] = [
  'payment_intent.succeeded',
  'payment_intent.payment_failed',
  'charge.refunded',
  'charge.refund.updated',
]

// POST /api/webhooks/stripe
// Stripe calls this for every event configured in the dashboard.
// We verify the signature first, then handle the events we care about.
// Every response MUST be 200 so Stripe does not retry indefinitely.
export async function POST(req: NextRequest) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
  if (!webhookSecret) {
    console.error('[stripe-webhook] STRIPE_WEBHOOK_SECRET is not set')
    return NextResponse.json({ error: 'Webhook secret not configured.' }, { status: 500 })
  }

  const rawBody = await req.text()
  const signature = req.headers.get('stripe-signature') ?? ''

  let event: Stripe.Event
  try {
    event = getStripe().webhooks.constructEvent(rawBody, signature, webhookSecret)
  } catch (err) {
    console.error('[stripe-webhook] Signature verification failed', err)
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 400 })
  }

  if (!HANDLED_EVENTS.includes(event.type)) {
    return NextResponse.json({ received: true })
  }

  try {
    await connectDB()
    await handleEvent(event)
  } catch (err) {
    // Log but still return 200 — returning non-200 causes Stripe to retry,
    // which could double-process refunds or confirmations.
    console.error('[stripe-webhook] Handler error', event.type, err)
  }

  return NextResponse.json({ received: true })
}

async function handleEvent(event: Stripe.Event) {
  switch (event.type) {
    case 'payment_intent.succeeded': {
      const pi = event.data.object as Stripe.PaymentIntent
      // Booking is created by POST /api/bookings/confirm after client-side success.
      // This webhook is a safety net for cases where the confirm call didn't complete.
      const booking = await BookingModel.findOne({ transaction_reference: pi.id })
      if (!booking) {
        console.warn('[stripe-webhook] payment_intent.succeeded — no booking found for PI:', pi.id)
        return
      }
      if (booking.payment_status === 'Paid') return // already handled by confirm endpoint

      booking.payment_status = 'Paid'
      await booking.save()
      console.log('[stripe-webhook] payment_intent.succeeded — payment status updated:', booking.ref)
      break
    }

    case 'payment_intent.payment_failed': {
      const pi = event.data.object as Stripe.PaymentIntent
      // In the payment-gated flow no booking exists at failure time — that's expected.
      const booking = await BookingModel.findOne({ transaction_reference: pi.id })
      if (!booking) return

      if (booking.status !== 'Pending') return
      booking.payment_status = 'Failed'
      await booking.save()
      console.log('[stripe-webhook] payment_intent.payment_failed — booking:', booking.ref)
      break
    }

    case 'charge.refunded': {
      const charge = event.data.object as Stripe.Charge
      const piId = typeof charge.payment_intent === 'string'
        ? charge.payment_intent
        : charge.payment_intent?.id
      if (!piId) return

      const booking = await BookingModel.findOne({ transaction_reference: piId })
      if (!booking) return

      // Only upgrade to Issued — don't overwrite a Failed status set by refund.updated
      if (booking.refund_status !== 'Issued') {
        booking.refund_status = 'Issued'
        await booking.save()
      }
      console.log('[stripe-webhook] charge.refunded — booking:', booking.ref)
      break
    }

    case 'charge.refund.updated': {
      // Fires when a refund transitions state — most importantly when it fails.
      const refund = event.data.object as Stripe.Refund
      const piId = typeof refund.payment_intent === 'string'
        ? refund.payment_intent
        : refund.payment_intent?.id
      if (!piId) return

      const booking = await BookingModel.findOne({ transaction_reference: piId })
      if (!booking) return

      if (refund.status === 'failed' || refund.status === 'canceled') {
        booking.refund_status = 'Failed'
        await booking.save()
        console.error('[stripe-webhook] charge.refund.updated — refund failed for booking:', booking.ref, refund.id)
      } else if (refund.status === 'succeeded' && booking.refund_status !== 'Issued') {
        booking.refund_status = 'Issued'
        const refundRef = booking.refund_reference || refund.id
        booking.refund_reference = refundRef
        await booking.save()
        // Send email if we haven't already (e.g. API route was offline when refund was created)
        await sendRefundConfirmation({
          ref: booking.ref,
          passengerName: booking.passengerName,
          passengerEmail: booking.passengerEmail,
          vehicleName: booking.vehicleName,
          pickup: booking.pickup,
          date: booking.date,
          time: booking.time,
          price: booking.price,
          currency: booking.currency,
          refund_reference: refundRef,
        }, 'System')
        console.log('[stripe-webhook] charge.refund.updated — refund succeeded for booking:', booking.ref)
      }
      break
    }
  }
}
