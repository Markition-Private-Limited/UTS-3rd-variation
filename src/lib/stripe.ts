import 'server-only'
import Stripe from 'stripe'

// Singleton Stripe client — one instance per server process
let _stripe: Stripe | null = null

export function getStripe(): Stripe {
  if (!_stripe) {
    const key = process.env.STRIPE_SECRET_KEY
    if (!key) throw new Error('STRIPE_SECRET_KEY is not set')
    _stripe = new Stripe(key, { apiVersion: '2026-11-18.endive' })
  }
  return _stripe
}
