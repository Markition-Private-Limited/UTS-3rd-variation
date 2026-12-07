import 'server-only'
import { Schema, model, models, type InferSchemaType } from 'mongoose'
import { normalizePhone } from '@/lib/phone'

const TaxLineSchema = new Schema(
  {
    name:       { type: String, required: true },
    percentage: { type: Number, required: true },
    amount:     { type: Number, required: true },
  },
  { _id: false },
)

const PriceBreakdownSchema = new Schema(
  {
    baseFare:   { type: Number, default: null },
    ratePerUnit: { type: Number, default: null },
    unitCount:   { type: Number, default: null },
    unit:        { type: String, default: '' },
    distanceKm:  { type: Number, default: null },
    minimumApplied: { type: Boolean, default: false },
    routeSlug:   { type: String, default: '' },
    routeLabel:  { type: String, default: '' },
    taxes:       { type: [TaxLineSchema], default: [] },
  },
  { _id: false },
)

const BookingSchema = new Schema(
  {
    ref: { type: String, required: true, unique: true },

    serviceType: {
      type: String,
      required: true,
      enum: [
        'airport-transfer',
        'day-booking',
        'one-way-transfer',
        'hourly-chauffeur', // no longer offered; kept for past bookings
        'fixed-route',
        'city-to-city',
        'sightseeing-chauffeur',
      ],
    },

    // Vehicle snapshot captured at booking time — not a foreign key,
    // so the booking is self-contained even if the vehicle record changes.
    vehicleSlug: { type: String, required: true },
    vehicleTier: { type: String, required: true },
    vehicleName: { type: String, required: true },

    // Journey
    pickup:       { type: String, required: true },
    dropoff:      { type: String, required: true },
    date:         { type: String, required: true },   // 'YYYY-MM-DD'
    time:         { type: String, required: true },   // 'HH:MM'
    flightNumber: { type: String, default: '' },
    tripType:     { type: String, enum: ['departure', 'arrival', ''], default: '' },
    durationHours: { type: Number, default: null },   // time-based services
    routeSlug:    { type: String, default: '' },      // fixed-route/city-to-city
    distanceKm:   { type: Number, default: null },    // airport-transfer
    journeyType:  { type: String, enum: ['one-way', 'two-way', ''], default: '' }, // sightseeing

    // Passenger
    passengerName:  { type: String, required: true },
    passengerEmail: { type: String, required: true },
    passengerPhone: {
      type: String,
      required: true,
      validate: {
        validator: (v: string) => normalizePhone(v) !== null,
        message: 'passengerPhone must be a valid international phone number',
      },
    },
    passengerCount: { type: Number, required: true, min: 1 },
    luggageCount:   { type: Number, required: true, min: 0 },
    notes:          { type: String, default: '' },

    // Server-calculated pricing — never accepted from the client
    price:         { type: Number, required: true },
    currency:      { type: String, required: true, default: 'GBP' },
    priceBreakdown: { type: PriceBreakdownSchema, default: {} },

    status: {
      type: String,
      required: true,
      enum: ['Pending', 'Confirmed', 'Completed', 'Cancelled'],
      default: 'Pending',
    },

    // Payment fields — set server-side only, never accepted from client
    payment_status: {
      type: String,
      // 'Pending'  — not yet attempted
      // 'Paid'     — captured via payment gateway (Stripe)
      // 'Failed'   — gateway attempt was made but declined
      // 'Manual'   — admin confirmed without payment capture (offline/cash)
      enum: ['Pending', 'Paid', 'Failed', 'Manual'],
      default: 'Pending',
    },
    transaction_reference: { type: String, default: '' },

    // Refund tracking — populated when admin cancels a Paid booking
    refund_status: {
      type: String,
      // 'None'    — no refund attempted (Manual or never Paid)
      // 'Pending' — Stripe refund initiated but not yet confirmed
      // 'Issued'  — Stripe confirmed the refund
      // 'Failed'  — Stripe refund call errored; needs manual attention
      enum: ['None', 'Pending', 'Issued', 'Failed'],
      default: 'None',
    },
    refund_reference: { type: String, default: '' }, // Stripe refund id
  },
  { timestamps: true },
)

export type Booking = InferSchemaType<typeof BookingSchema>

export const BookingModel =
  models.Booking || model('Booking', BookingSchema)
