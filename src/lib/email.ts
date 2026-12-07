import 'server-only'
import { Resend } from 'resend'
import { connectDB } from '@/lib/mongodb'
import { EmailLogModel } from '@/models/EmailLog'

let _resend: Resend | null = null
function getResend(): Resend {
  if (!_resend) {
    const key = process.env.RESEND_API_KEY
    if (!key) throw new Error('RESEND_API_KEY is not set')
    _resend = new Resend(key)
  }
  return _resend
}

const FROM = process.env.EMAIL_FROM ?? 'United Travel Services <noreply@unitedtravelservices.co.uk>'

export type EmailType = 'booking_received' | 'booking_confirmation' | 'admin_alert' | 'status_update' | 'refund_issued'

// ── Private HTML helpers ──────────────────────────────────────────────────────

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function formatServiceType(type: string): string {
  return type.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

function formatService(type: string, journeyType?: string): string {
  const way = journeyType === 'two-way' ? ' (Two Way)' : journeyType === 'one-way' ? ' (One Way)' : ''
  return formatServiceType(type) + way
}

function formatDate(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-').map(Number)
    if (!y || !m || !d) return dateStr
    // Use UTC constructor then format in London time so the server's OS
    // timezone never causes an off-by-one-day shift.
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric',
      timeZone: 'Europe/London',
    })
  } catch {
    return dateStr
  }
}

function layout(title: string, content: string): string {
  const year = new Date().getFullYear()
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;">
<tr><td align="center" style="padding:40px 16px;">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,.08);">
<tr><td style="background:#0f0f0f;padding:28px 40px;text-align:center;">
  <div style="font-size:20px;font-weight:700;color:#c9a84c;letter-spacing:2px;text-transform:uppercase;">United Travel Services</div>
  <div style="font-size:10px;color:#666;letter-spacing:3px;margin-top:4px;text-transform:uppercase;">Premium Chauffeur</div>
</td></tr>
<tr><td style="padding:40px;">${content}</td></tr>
<tr><td style="background:#fafafa;border-top:1px solid #eee;padding:20px 40px;text-align:center;">
  <p style="margin:0;font-size:12px;color:#999;">&copy; ${year} United Travel Services &bull; unitedtravelservices.co.uk</p>
  <p style="margin:6px 0 0;font-size:11px;color:#bbb;">This is an automated message. Please do not reply to this email.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}

// Values passed here must already be HTML-safe (pre-escaped by callers, or plain numbers).
function detailRows(pairs: [string, string | null | undefined][]): string {
  return pairs
    .filter(([, v]) => v != null && v !== '')
    .map(([label, value]) =>
      `<tr>
        <td style="padding:7px 0;font-size:13px;color:#777;width:130px;vertical-align:top;">${esc(label)}</td>
        <td style="padding:7px 0;font-size:14px;color:#111;font-weight:500;">${value ?? ''}</td>
      </tr>`,
    )
    .join('')
}

function detailCard(pairs: [string, string | null | undefined][]): string {
  return `<div style="background:#f9f9f9;border-radius:6px;padding:24px;margin-bottom:24px;">
  <div style="font-size:10px;font-weight:700;color:#c9a84c;letter-spacing:2px;text-transform:uppercase;margin-bottom:14px;">Booking Details</div>
  <table cellpadding="0" cellspacing="0" width="100%">${detailRows(pairs)}</table>
</div>`
}

function notice(text: string): string {
  return `<div style="background:#fffbeb;border-left:3px solid #c9a84c;padding:14px 16px;border-radius:0 4px 4px 0;margin-bottom:24px;">
  <p style="margin:0;font-size:14px;color:#555;line-height:1.6;">${text}</p>
</div>`
}

// ── Core send ──────────────────────────────────────────────────────────────────

export async function sendEmail(params: {
  to: string
  subject: string
  type: EmailType
  body: string
  html: string
  bookingRef: string
  triggered_by: string
}): Promise<void> {
  let resendId: string | undefined
  let sendError: string | undefined

  try {
    const resend = getResend()
    const result = await resend.emails.send({
      from: FROM,
      to: params.to,
      subject: params.subject,
      text: params.body,
      html: params.html,
    })
    if (result.error) {
      sendError = result.error.message ?? JSON.stringify(result.error)
      console.error('[email] Resend error for booking', params.bookingRef, sendError)
    } else {
      resendId = result.data?.id
    }
  } catch (err) {
    sendError = err instanceof Error ? err.message : String(err)
    console.error('[email] Failed to send email for booking', params.bookingRef, err)
  }

  try {
    await connectDB()
    await EmailLogModel.create({
      bookingRef:   params.bookingRef,
      type:         params.type,
      to:           params.to,
      subject:      params.subject,
      body:         params.body,
      resendId:     resendId ?? null,
      sendError:    sendError ?? null,
      triggered_by: params.triggered_by,
    })
  } catch (err) {
    console.error('[email] Failed to persist EmailLog for booking', params.bookingRef, err)
  }
}

// ── Shared base type ───────────────────────────────────────────────────────────

type BookingBase = {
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
}

function currencySym(currency: string): string {
  return currency === 'GBP' ? '£' : currency
}

// ── 1. Booking Received ────────────────────────────────────────────────────────
// Fires on booking creation, before payment. triggered_by is always 'System'.

export async function sendBookingReceived(booking: BookingBase & {
  serviceType: string
  journeyType?: string
  passengerCount: number
  luggageCount: number
  flightNumber?: string
}): Promise<void> {
  const s = currencySym(booking.currency)
  const pairs: [string, string | null | undefined][] = [
    ['Reference',    esc(booking.ref)],
    ['Vehicle',      esc(booking.vehicleName)],
    ['Service',      esc(formatService(booking.serviceType, booking.journeyType))],
    ['Pickup',       esc(booking.pickup)],
    ['Drop-off',     esc(booking.dropoff)],
    ['Date',         esc(formatDate(booking.date))],
    ['Time',         esc(booking.time)],
    ['Passengers',   String(booking.passengerCount)],
    ['Luggage',      booking.luggageCount > 0 ? `${booking.luggageCount} item(s)` : null],
    ['Flight No.',   booking.flightNumber ? esc(booking.flightNumber) : null],
    ['Quoted Total', `${s}${booking.price.toFixed(2)}`],
  ]

  const html = layout(`Booking Received — ${booking.ref}`, `
    <h2 style="margin:0 0 6px;font-size:22px;color:#111;">Booking Request Received</h2>
    <p style="margin:0 0 28px;font-size:15px;color:#555;">Thank you, <strong>${esc(booking.passengerName)}</strong>. We&#39;ve received your booking request and our team will review and confirm it shortly.</p>
    ${detailCard(pairs)}
    ${notice(`Our team will confirm your booking and you&#39;ll receive a separate confirmation email once it&#39;s finalised. Please keep your reference number <strong>${esc(booking.ref)}</strong> for your records.`)}
    <p style="margin:0;font-size:13px;color:#999;">If you have any questions, please contact us and quote your booking reference.</p>
  `)

  const text = `Dear ${booking.passengerName},

Thank you — your booking request has been received.

BOOKING DETAILS
Reference:    ${booking.ref}
Vehicle:      ${booking.vehicleName}
Service:      ${formatService(booking.serviceType, booking.journeyType)}
Pickup:       ${booking.pickup}
Drop-off:     ${booking.dropoff}
Date:         ${formatDate(booking.date)} at ${booking.time}
Passengers:   ${booking.passengerCount}${booking.luggageCount > 0 ? `\nLuggage:      ${booking.luggageCount} item(s)` : ''}${booking.flightNumber ? `\nFlight No.:   ${booking.flightNumber}` : ''}
Quoted Total: ${s}${booking.price.toFixed(2)}

Our team will review your booking and send you a confirmation email shortly.
Please keep your reference: ${booking.ref}

United Travel Services`.trim()

  await sendEmail({
    to: booking.passengerEmail,
    subject: `Booking Received — ${booking.ref} | United Travel Services`,
    type: 'booking_received',
    body: text,
    html,
    bookingRef: booking.ref,
    triggered_by: 'System',
  })
}

// ── 2. Booking Confirmed ───────────────────────────────────────────────────────
// Fires when an admin explicitly confirms the booking.

export async function sendBookingConfirmation(
  booking: BookingBase,
  triggeredBy = 'Admin',
): Promise<void> {
  const s = currencySym(booking.currency)
  const pairs: [string, string | null | undefined][] = [
    ['Reference', esc(booking.ref)],
    ['Vehicle',   esc(booking.vehicleName)],
    ['Pickup',    esc(booking.pickup)],
    ['Drop-off',  esc(booking.dropoff)],
    ['Date',      esc(formatDate(booking.date))],
    ['Time',      esc(booking.time)],
    ['Total',     `${s}${booking.price.toFixed(2)}`],
  ]

  const html = layout(`Booking Confirmed — ${booking.ref}`, `
    <h2 style="margin:0 0 6px;font-size:22px;color:#111;">Your Booking is Confirmed</h2>
    <p style="margin:0 0 28px;font-size:15px;color:#555;">Great news, <strong>${esc(booking.passengerName)}</strong>! Your booking has been reviewed and confirmed by our team.</p>
    ${detailCard(pairs)}
    ${notice(`Your chauffeur will be in touch closer to your travel date. If anything changes, please contact us as soon as possible quoting reference <strong>${esc(booking.ref)}</strong>.`)}
    <p style="margin:0;font-size:13px;color:#999;">Thank you for choosing United Travel Services.</p>
  `)

  const text = `Dear ${booking.passengerName},

Your booking has been confirmed.

BOOKING DETAILS
Reference: ${booking.ref}
Vehicle:   ${booking.vehicleName}
Pickup:    ${booking.pickup}
Drop-off:  ${booking.dropoff}
Date:      ${formatDate(booking.date)} at ${booking.time}
Total:     ${s}${booking.price.toFixed(2)}

Your chauffeur will be in touch closer to your travel date.

Thank you for choosing United Travel Services.`.trim()

  await sendEmail({
    to: booking.passengerEmail,
    subject: `Booking Confirmed — ${booking.ref} | United Travel Services`,
    type: 'booking_confirmation',
    body: text,
    html,
    bookingRef: booking.ref,
    triggered_by: triggeredBy,
  })
}

// ── 3. Admin Alert ─────────────────────────────────────────────────────────────
// Fires when a payment is received; prompts admin to review and confirm.

export async function sendAdminAlert(booking: BookingBase & {
  serviceType: string
  journeyType?: string
}): Promise<void> {
  const adminEmail = process.env.ADMIN_ALERT_EMAIL ?? 'admin@unitedtravelservices.co.uk'
  const s = currencySym(booking.currency)
  const pairs: [string, string | null | undefined][] = [
    ['Reference',  esc(booking.ref)],
    ['Customer',   `${esc(booking.passengerName)} &lt;${esc(booking.passengerEmail)}&gt;`],
    ['Service',    esc(formatService(booking.serviceType, booking.journeyType))],
    ['Vehicle',    esc(booking.vehicleName)],
    ['Pickup',     esc(booking.pickup)],
    ['Drop-off',   esc(booking.dropoff)],
    ['Date',       esc(formatDate(booking.date))],
    ['Time',       esc(booking.time)],
    ['Amount',     `${s}${booking.price.toFixed(2)}`],
  ]

  const html = layout(`Payment Received — ${booking.ref}`, `
    <h2 style="margin:0 0 6px;font-size:22px;color:#111;">Payment Received — Action Required</h2>
    <p style="margin:0 0 28px;font-size:15px;color:#555;">A new booking payment has been received and is awaiting your review and confirmation.</p>
    ${detailCard(pairs)}
    ${notice('Please review this booking in the admin dashboard and confirm or cancel it. The customer has already been notified that their request is under review.')}
  `)

  const text = `New booking payment received — confirmation required.

Reference:   ${booking.ref}
Customer:    ${booking.passengerName} <${booking.passengerEmail}>
Service:     ${formatService(booking.serviceType, booking.journeyType)}
Vehicle:     ${booking.vehicleName}
Pickup:      ${booking.pickup}
Drop-off:    ${booking.dropoff}
Date/Time:   ${formatDate(booking.date)} at ${booking.time}
Amount:      ${s}${booking.price.toFixed(2)}

Review and confirm in the admin dashboard.`.trim()

  await sendEmail({
    to: adminEmail,
    subject: `Payment Received — ${booking.ref} | Confirmation Required`,
    type: 'admin_alert',
    body: text,
    html,
    bookingRef: booking.ref,
    triggered_by: 'System',
  })
}

// ── 4. Refund Issued ───────────────────────────────────────────────────────────
// Fires when a Stripe refund has been successfully initiated for a cancelled booking.

export async function sendRefundConfirmation(
  booking: {
    ref: string
    passengerName: string
    passengerEmail: string
    vehicleName: string
    pickup: string
    date: string
    time: string
    price: number
    currency: string
    refund_reference: string
  },
  triggeredBy = 'Admin',
): Promise<void> {
  const s = currencySym(booking.currency)
  const pairs: [string, string | null | undefined][] = [
    ['Reference',        esc(booking.ref)],
    ['Vehicle',          esc(booking.vehicleName)],
    ['Pickup',           esc(booking.pickup)],
    ['Date',             esc(formatDate(booking.date))],
    ['Time',             esc(booking.time)],
    ['Refund Amount',    `${s}${booking.price.toFixed(2)}`],
    ['Refund Reference', esc(booking.refund_reference)],
  ]

  const html = layout(`Refund Issued — ${booking.ref}`, `
    <h2 style="margin:0 0 6px;font-size:22px;color:#111;">Your Refund Has Been Issued</h2>
    <p style="margin:0 0 28px;font-size:15px;color:#555;">Dear <strong>${esc(booking.passengerName)}</strong>, your refund of <strong>${s}${booking.price.toFixed(2)}</strong> has been issued for booking <strong>${esc(booking.ref)}</strong>.</p>
    ${detailCard(pairs)}
    ${notice('Refunds typically appear on your bank statement within 5–10 business days, depending on your card issuer. The refund will be returned to the original payment method.')}
    <p style="margin:0;font-size:13px;color:#999;">If you have any questions, please contact us and quote your booking reference.</p>
  `)

  const text = `Dear ${booking.passengerName},

Your refund of ${s}${booking.price.toFixed(2)} has been issued for booking ${booking.ref}.

REFUND DETAILS
Reference:        ${booking.ref}
Vehicle:          ${booking.vehicleName}
Pickup:           ${booking.pickup}
Date:             ${formatDate(booking.date)} at ${booking.time}
Refund Amount:    ${s}${booking.price.toFixed(2)}
Refund Reference: ${booking.refund_reference}

Refunds typically appear on your bank statement within 5–10 business days, depending on your card issuer. The refund will be returned to the original payment method.

If you have any questions, please contact us and quote your booking reference.

United Travel Services`.trim()

  await sendEmail({
    to: booking.passengerEmail,
    subject: `Refund Issued — ${booking.ref} | United Travel Services`,
    type: 'refund_issued',
    body: text,
    html,
    bookingRef: booking.ref,
    triggered_by: triggeredBy,
  })
}

// ── 5. Status Update ───────────────────────────────────────────────────────────
// Fires when admin marks a booking Completed or Cancelled.

export async function sendStatusUpdate(
  booking: {
    ref: string
    passengerName: string
    passengerEmail: string
    vehicleName: string
    pickup: string
    date: string
    time: string
    newStatus: 'Completed' | 'Cancelled'
  },
  triggeredBy = 'Admin',
): Promise<void> {
  const isCompleted = booking.newStatus === 'Completed'

  const bodyContent = isCompleted
    ? `<p style="margin:0 0 20px;font-size:15px;color:#555;">Your journey with United Travel Services has been completed. Thank you for travelling with us — we hope to see you again soon.</p>`
    : `<p style="margin:0 0 20px;font-size:15px;color:#555;">Your booking for <strong>${esc(booking.vehicleName)}</strong> on <strong>${esc(formatDate(booking.date))}</strong> from <strong>${esc(booking.pickup)}</strong> has been cancelled.</p>
       ${notice('If you did not request this cancellation or have any questions, please contact us and quote your booking reference.')}`

  const html = layout(`Booking ${booking.newStatus} — ${booking.ref}`, `
    <h2 style="margin:0 0 6px;font-size:22px;color:#111;">Booking ${esc(booking.newStatus)}</h2>
    <p style="margin:0 0 20px;font-size:13px;color:#999;">Reference: <strong style="color:#111;">${esc(booking.ref)}</strong></p>
    <p style="margin:0 0 20px;font-size:16px;color:#555;">Dear <strong>${esc(booking.passengerName)}</strong>,</p>
    ${bodyContent}
    <p style="margin:0;font-size:13px;color:#999;">United Travel Services</p>
  `)

  const text = `Dear ${booking.passengerName},

Your booking ${booking.ref} has been marked as ${booking.newStatus}.

${isCompleted
    ? 'Thank you for travelling with United Travel Services. We hope to see you again soon.'
    : `Your booking for ${booking.vehicleName} on ${booking.date} at ${booking.time} from ${booking.pickup} has been cancelled.\n\nIf you did not request this cancellation or have any questions, please contact us.`
}

United Travel Services`.trim()

  await sendEmail({
    to: booking.passengerEmail,
    subject: `Booking ${booking.newStatus} — ${booking.ref} | United Travel Services`,
    type: 'status_update',
    body: text,
    html,
    bookingRef: booking.ref,
    triggered_by: triggeredBy,
  })
}
