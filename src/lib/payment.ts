import 'server-only'
import { getStripe } from '@/lib/stripe'

export type PaymentResult =
  | { success: true; transactionRef: string }
  | { success: false; reason: string }

// Create a Stripe PaymentIntent and return its clientSecret to the frontend.
// The frontend confirms via Stripe Elements; the server then verifies via
// verifyPaymentIntent before marking the booking Confirmed.
export async function createPaymentIntent(params: {
  bookingRef?: string // optional — not set before booking record exists
  amount: number      // pence (integer)
  currency: string    // 'GBP'
}): Promise<{ clientSecret: string; paymentIntentId: string }> {
  const stripe = getStripe()
  const pi = await stripe.paymentIntents.create({
    amount: params.amount,
    currency: params.currency.toLowerCase(),
    metadata: params.bookingRef ? { bookingRef: params.bookingRef } : {},
    automatic_payment_methods: { enabled: true },
    excluded_payment_method_types: ['revolut_pay'],
  })
  if (!pi.client_secret) throw new Error('Stripe did not return a client_secret')
  return { clientSecret: pi.client_secret, paymentIntentId: pi.id }
}

// Server-side verification: retrieve the PaymentIntent and check its status.
// Called after the frontend confirms — before we ever mutate the booking.
export async function verifyPaymentIntent(paymentIntentId: string): Promise<PaymentResult> {
  const stripe = getStripe()
  const pi = await stripe.paymentIntents.retrieve(paymentIntentId)

  if (pi.status === 'succeeded') {
    return { success: true, transactionRef: pi.id }
  }

  const reason =
    pi.last_payment_error?.message ??
    'Payment could not be verified. Please try again.'
  return { success: false, reason }
}

// Issue a full refund for a given PaymentIntent.
// Returns the Stripe Refund id on success, throws on failure.
export type RefundResult = {
  id: string
  status: string | null
  existing: boolean
}

export async function refundPaymentIntent(paymentIntentId: string): Promise<RefundResult> {
  const stripe = getStripe()
  const existing = await stripe.refunds.list({ payment_intent: paymentIntentId, limit: 10 })
  const activeRefund = existing.data.find((refund) =>
    refund.status === 'succeeded' || refund.status === 'pending' || refund.status === 'requires_action',
  )
  if (activeRefund) {
    return { id: activeRefund.id, status: activeRefund.status, existing: true }
  }

  const refund = await stripe.refunds.create({ payment_intent: paymentIntentId })
  return { id: refund.id, status: refund.status, existing: false }
}
