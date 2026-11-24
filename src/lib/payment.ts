import 'server-only'

// Shell payment adapter — shaped like a real Stripe integration so the
// caller never needs to change when real credentials are provisioned.
//
// Real Stripe flow:
//   1. Server creates a PaymentIntent → returns clientSecret
//   2. Frontend uses Stripe.js to confirm with card details
//   3. Server verifies the PaymentIntent status server-side
//
// Shell flow:
//   Steps 1 + 2 are collapsed into this single server-side call.
//   Set PAYMENT_SIMULATE_FAILURE=true in .env.local to force the failure path.

export type PaymentResult =
  | { success: true; transactionRef: string }
  | { success: false; reason: string }

export async function processPayment(params: {
  bookingRef: string
  amount: number      // pence / minor currency unit (future-proofing)
  currency: string
  cardLast4: string
}): Promise<PaymentResult> {
  const simulateFailure = process.env.PAYMENT_SIMULATE_FAILURE === 'true'

  if (simulateFailure) {
    return {
      success: false,
      reason: 'Your card was declined. Please check your details and try again.',
    }
  }

  // Shell: generate a mock transaction reference in the shape a real Stripe
  // PaymentIntent ID would take (pi_xxx), so the field format is consistent.
  const transactionRef = `pi_shell_${params.bookingRef}_${Date.now()}`
  return { success: true, transactionRef }
}
