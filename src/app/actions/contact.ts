'use server'

import { headers } from 'next/headers'
import { Resend } from 'resend'
import { parsePhoneNumberFromString } from 'libphonenumber-js'

export interface ContactFormData {
  firstName: string
  lastName: string
  email: string
  phone: string
  travelDate?: string
  pickup?: string
  destination?: string
  passengers?: string
  message: string
  /** Honeypot — must stay empty; bots fill every field they find. */
  company?: string
  /** Milliseconds between form mount and submit. Spoofable, so friction only. */
  elapsedMs?: number
}

export interface ContactActionResult {
  success: boolean
  error?: string
}

const MAX = {
  name: 80,
  email: 254,
  phone: 32,
  address: 200,
  date: 60,
  passengers: 4,
  message: 2000,
} as const

const MIN_DWELL_MS = 2500

// Per-IP throttle. Module-level, so it is per-instance and resets on redeploy:
// adequate for a long-running server, ineffective on short-lived serverless
// instances — move to a shared store if this ever deploys to one.
const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000
const MAX_PER_HOUR = 3
const MAX_PER_DAY = 5
const hits = new Map<string, number[]>()

function rateLimitOk(ip: string): boolean {
  const now = Date.now()

  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.every((t) => now - t >= DAY_MS)) hits.delete(k)
  }

  const recent = (hits.get(ip) ?? []).filter((t) => now - t < DAY_MS)
  if (recent.length >= MAX_PER_DAY) return false
  if (recent.filter((t) => now - t < HOUR_MS).length >= MAX_PER_HOUR) return false

  recent.push(now)
  hits.set(ip, recent)
  return true
}

const EMAIL_RE = /^[^\s@,;:<>()[\]\\"]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/

/** Collapses control characters and runs of whitespace — keeps user text out of header position. */
function oneLine(s: string): string {
  return s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Strips control characters but preserves newlines, for the message body. */
function multiLine(s: string): string {
  return s.replace(/\r\n/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim()
}

/** Required string: null when absent, not a string, empty, or over `max`. */
function required(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t && t.length <= max ? t : null
}

/** Optional string: '' when absent, null when not a string or over `max`. */
function optional(v: unknown, max: number): string | null {
  if (v == null) return ''
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t.length <= max ? t : null
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function row(label: string, value: string) {
  if (!value) return ''
  return `<tr>
    <td style="padding:6px 0;font-size:13px;color:#777;width:140px;vertical-align:top;">${esc(label)}</td>
    <td style="padding:6px 0;font-size:14px;color:#111;font-weight:500;">${esc(value)}</td>
  </tr>`
}

interface CleanEnquiry {
  firstName: string
  lastName: string
  email: string
  phone: string
  travelDate: string
  pickup: string
  destination: string
  passengers: string
  message: string
}

function adminHtml(d: CleanEnquiry): string {
  const year = new Date().getFullYear()
  const mailto = `mailto:${encodeURIComponent(d.email)}`
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"/><title>New Enquiry</title></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;">
<tr><td align="center" style="padding:40px 16px;">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,.08);">
<tr><td style="background:#0f0f0f;padding:28px 40px;text-align:center;">
  <div style="font-size:20px;font-weight:700;color:#c9a84c;letter-spacing:2px;text-transform:uppercase;">United Travel Services</div>
  <div style="font-size:10px;color:#666;letter-spacing:3px;margin-top:4px;text-transform:uppercase;">New Contact Enquiry</div>
</td></tr>
<tr><td style="padding:40px;">
  <h2 style="margin:0 0 6px;font-size:22px;color:#111;">New Enquiry Received</h2>
  <p style="margin:0 0 28px;font-size:15px;color:#555;">A website visitor has submitted the contact form. Their details are below.</p>
  <div style="background:#f9f9f9;border-radius:6px;padding:24px;margin-bottom:24px;">
    <div style="font-size:10px;font-weight:700;color:#c9a84c;letter-spacing:2px;text-transform:uppercase;margin-bottom:14px;">Enquiry Details</div>
    <table cellpadding="0" cellspacing="0" width="100%">
      ${row('Name', `${d.firstName} ${d.lastName}`)}
      ${row('Email', d.email)}
      ${row('Phone', d.phone)}
      ${row('Travel Date', d.travelDate)}
      ${row('Pickup', d.pickup)}
      ${row('Destination', d.destination)}
      ${row('Passengers', d.passengers)}
    </table>
  </div>
  <div style="background:#fffbeb;border-left:3px solid #c9a84c;padding:14px 16px;border-radius:0 4px 4px 0;margin-bottom:24px;">
    <p style="margin:0 0 6px;font-size:11px;font-weight:700;color:#c9a84c;text-transform:uppercase;letter-spacing:1px;">Message</p>
    <p style="margin:0;font-size:14px;color:#555;line-height:1.7;white-space:pre-wrap;">${esc(d.message)}</p>
  </div>
  <p style="margin:0;font-size:13px;color:#999;">Reply directly to <a href="${esc(mailto)}" style="color:#c9a84c;">${esc(d.email)}</a> to respond to this enquiry.</p>
</td></tr>
<tr><td style="background:#fafafa;border-top:1px solid #eee;padding:20px 40px;text-align:center;">
  <p style="margin:0;font-size:12px;color:#999;">&copy; ${year} United Travel Services &bull; unitedtravelservices.co.uk</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}

const GENERIC_INVALID = 'Please check your details and try again.'

export async function submitContactForm(raw: ContactFormData): Promise<ContactActionResult> {
  // Types are erased at runtime and this endpoint is publicly callable, so
  // everything below treats the payload as untrusted.
  const d = raw as unknown as Record<string, unknown>

  // Honeypot: a real browser never fills a hidden field.
  if (typeof d.company === 'string' && d.company.trim()) return { success: true }

  // Dwell time: instant submits are automated.
  if (typeof d.elapsedMs !== 'number' || !Number.isFinite(d.elapsedMs) || d.elapsedMs < MIN_DWELL_MS) {
    return { success: false, error: 'Please take a moment to complete the form before submitting.' }
  }

  const firstName = required(d.firstName, MAX.name)
  const lastName = required(d.lastName, MAX.name)
  const emailRaw = required(d.email, MAX.email)
  const phoneRaw = required(d.phone, MAX.phone)
  const message = typeof d.message === 'string' && d.message.trim() && d.message.trim().length <= MAX.message
    ? multiLine(d.message)
    : null

  if (!firstName || !lastName || !emailRaw || !phoneRaw || !message) {
    return { success: false, error: 'Please fill in all required fields.' }
  }

  const email = oneLine(emailRaw).toLowerCase()
  if (!EMAIL_RE.test(email)) return { success: false, error: 'Please enter a valid email address.' }

  const parsedPhone = typeof phoneRaw === 'string' && phoneRaw.trim().startsWith('+')
    ? parsePhoneNumberFromString(phoneRaw.trim())
    : null
  if (!parsedPhone?.isPossible()) return { success: false, error: 'Please enter a valid telephone number.' }
  const phone = parsedPhone.number

  const travelDate = optional(d.travelDate, MAX.date)
  const pickup = optional(d.pickup, MAX.address)
  const destination = optional(d.destination, MAX.address)
  const passengersRaw = optional(d.passengers, MAX.passengers)
  if (travelDate === null || pickup === null || destination === null || passengersRaw === null) {
    return { success: false, error: GENERIC_INVALID }
  }
  if (passengersRaw && !/^([1-9]|1[0-6])$/.test(passengersRaw)) {
    return { success: false, error: GENERIC_INVALID }
  }

  const h = await headers()
  // Trustworthy only behind a proxy that overwrites it (Vercel, Cloudflare, a
  // correctly configured nginx). Directly exposed, a client can forge it.
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip')?.trim() || 'unknown'
  if (!rateLimitOk(ip)) {
    return { success: false, error: 'Too many enquiries sent from this connection. Please try again later, or call us directly.' }
  }

  const key = process.env.RESEND_API_KEY
  if (!key) {
    console.error('[contact] RESEND_API_KEY is not set')
    return { success: false, error: 'Email service is unavailable. Please contact us directly.' }
  }

  const clean: CleanEnquiry = {
    firstName: oneLine(firstName),
    lastName: oneLine(lastName),
    email,
    phone,
    travelDate: oneLine(travelDate),
    pickup: oneLine(pickup),
    destination: oneLine(destination),
    passengers: passengersRaw ? `${passengersRaw} passenger${passengersRaw === '1' ? '' : 's'}` : '',
    message,
  }

  const resend = new Resend(key)
  const FROM = process.env.EMAIL_FROM ?? 'United Travel Services <noreply@unitedtravelservices.co.uk>'
  const adminEmail = process.env.ADMIN_ALERT_EMAIL ?? 'admin@unitedtravelservices.co.uk'
  const fullName = `${clean.firstName} ${clean.lastName}`

  const text = [
    `New enquiry from ${fullName} <${clean.email}>`,
    `Phone: ${clean.phone}`,
    clean.travelDate && `Travel Date: ${clean.travelDate}`,
    clean.pickup && `Pickup: ${clean.pickup}`,
    clean.destination && `Destination: ${clean.destination}`,
    clean.passengers && `Passengers: ${clean.passengers}`,
    '',
    'Message:',
    clean.message,
  ].filter(Boolean).join('\n')

  try {
    const result = await resend.emails.send({
      from: FROM,
      to: adminEmail,
      replyTo: clean.email,
      subject: `New Enquiry from ${fullName} — United Travel Services`,
      html: adminHtml(clean),
      text,
    })
    if (result.error) {
      console.error('[contact] Resend error:', result.error)
      return { success: false, error: 'Failed to send your enquiry. Please try again or contact us directly.' }
    }
  } catch (err) {
    console.error('[contact] Failed to send enquiry:', err)
    return { success: false, error: 'Failed to send your enquiry. Please try again or contact us directly.' }
  }

  return { success: true }
}
