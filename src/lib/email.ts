import 'server-only'
import { connectDB } from '@/lib/mongodb'
import { EmailLogModel } from '@/models/EmailLog'

// Shell email adapter — shaped like a real Resend integration so the
// caller never needs to change when real credentials are provisioned.
//
// Real Resend flow:
//   resend.emails.send({ from, to, subject, html })
//
// Shell: writes to the EmailLog collection instead of dispatching.
// A failure in this function must never crash the caller — it logs only.

export type EmailType = 'booking_confirmation' | 'admin_alert' | 'status_update'

export async function sendEmail(params: {
  to: string
  subject: string
  type: EmailType
  body: string
  bookingRef: string
}): Promise<void> {
  try {
    await connectDB()
    await EmailLogModel.create({
      bookingRef: params.bookingRef,
      type: params.type,
      to: params.to,
      subject: params.subject,
      body: params.body,
    })
  } catch (err) {
    // Email failure must never break the booking flow
    console.error('[email] Failed to log email for booking', params.bookingRef, err)
  }
}

// ── Helpers for the three system emails ────────────────────────────────────

export async function sendBookingConfirmation(booking: {
  ref: string
  passengerName: string
  passengerEmail: string
  vehicleName: string
  pickup: string
  dropoff: string
  date: string
  time: string
  price: number
  currency: string
}) {
  await sendEmail({
    to: booking.passengerEmail,
    subject: `Booking Confirmed — ${booking.ref} | United Travel Services`,
    type: 'booking_confirmation',
    bookingRef: booking.ref,
    body: `
Dear ${booking.passengerName},

Your booking has been confirmed. Here are the details:

Reference:  ${booking.ref}
Vehicle:    ${booking.vehicleName}
Pickup:     ${booking.pickup}
Dropoff:    ${booking.dropoff}
Date:       ${booking.date} at ${booking.time}
Total Paid: ${booking.currency === 'GBP' ? '£' : booking.currency}${booking.price.toFixed(2)}

Your chauffeur will be in touch closer to your travel date.

Thank you for choosing United Travel Services.
    `.trim(),
  })
}

export async function sendAdminAlert(booking: {
  ref: string
  passengerName: string
  passengerEmail: string
  vehicleName: string
  serviceType: string
  pickup: string
  dropoff: string
  date: string
  time: string
  price: number
  currency: string
}) {
  const adminEmail = process.env.ADMIN_ALERT_EMAIL ?? 'admin@unitedtravelservices.co.uk'
  await sendEmail({
    to: adminEmail,
    subject: `New Booking Confirmed — ${booking.ref}`,
    type: 'admin_alert',
    bookingRef: booking.ref,
    body: `
New booking confirmed and paid.

Reference:    ${booking.ref}
Customer:     ${booking.passengerName} <${booking.passengerEmail}>
Service:      ${booking.serviceType}
Vehicle:      ${booking.vehicleName}
Pickup:       ${booking.pickup}
Dropoff:      ${booking.dropoff}
Date/Time:    ${booking.date} at ${booking.time}
Amount Paid:  ${booking.currency === 'GBP' ? '£' : booking.currency}${booking.price.toFixed(2)}

Review in the admin dashboard.
    `.trim(),
  })
}

export async function sendStatusUpdate(booking: {
  ref: string
  passengerName: string
  passengerEmail: string
  vehicleName: string
  pickup: string
  date: string
  time: string
  newStatus: 'Completed' | 'Cancelled'
}) {
  const isCompleted = booking.newStatus === 'Completed'
  await sendEmail({
    to: booking.passengerEmail,
    subject: `Booking ${booking.newStatus} — ${booking.ref} | United Travel Services`,
    type: 'status_update',
    bookingRef: booking.ref,
    body: `
Dear ${booking.passengerName},

Your booking ${booking.ref} has been marked as ${booking.newStatus}.

${isCompleted
  ? 'Thank you for travelling with United Travel Services. We hope to see you again soon.'
  : `Your booking for ${booking.vehicleName} on ${booking.date} at ${booking.time} from ${booking.pickup} has been cancelled.\n\nIf you did not request this cancellation or have any questions, please contact us.`
}

United Travel Services
    `.trim(),
  })
}
