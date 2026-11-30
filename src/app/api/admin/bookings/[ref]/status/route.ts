import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { BookingModel } from '@/models/Booking'
import { requireAdmin } from '@/lib/admin-auth'
import { sendBookingConfirmation, sendStatusUpdate, sendRefundConfirmation } from '@/lib/email'
import { refundPaymentIntent } from '@/lib/payment'

type AdminStatus = 'Confirmed' | 'Completed' | 'Cancelled'

// Allowed admin-initiated transitions (state machine guard)
const ALLOWED: Record<string, AdminStatus[]> = {
  Pending:   ['Confirmed', 'Cancelled'],
  Confirmed: ['Completed', 'Cancelled'],
}

const VALID_STATUSES: AdminStatus[] = ['Confirmed', 'Completed', 'Cancelled']

// PATCH /api/admin/bookings/:ref/status
// Body: { status: 'Confirmed' | 'Completed' | 'Cancelled' }
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ ref: string }> },
) {
  await connection()
  const unauth = await requireAdmin()
  if (unauth) return unauth

  const { ref } = await params

  let body: { status?: string } = {}
  try {
    body = (await req.json()) as { status?: string }
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const { status: newStatus } = body
  if (!VALID_STATUSES.includes(newStatus as AdminStatus)) {
    return NextResponse.json(
      { error: `status must be one of: ${VALID_STATUSES.join(', ')}.` },
      { status: 400 },
    )
  }

  await connectDB()

  const booking = await BookingModel.findOne({ ref })
  if (!booking) {
    return NextResponse.json({ error: `Booking '${ref}' not found.` }, { status: 404 })
  }

  const allowed = ALLOWED[booking.status] ?? []
  if (!allowed.includes(newStatus as AdminStatus)) {
    return NextResponse.json(
      { error: `Cannot transition from '${booking.status}' to '${newStatus}'.` },
      { status: 409 },
    )
  }

  // Only mark Manual when no payment was captured.
  // If payment_status is already 'Paid' (payment succeeded before admin confirmed),
  // leave it as 'Paid' — this is a paid booking being confirmed, not a manual one.
  if (newStatus === 'Confirmed' && booking.payment_status === 'Pending') {
    booking.payment_status = 'Manual'
  }

  booking.status = newStatus
  await booking.save()

  // Auto-refund when cancelling a booking that was actually charged via Stripe.
  // Manual bookings (payment_status='Manual') have no charge to refund.
  if (newStatus === 'Cancelled' && booking.payment_status === 'Paid' && booking.transaction_reference) {
    try {
      const refund = await refundPaymentIntent(booking.transaction_reference)
      booking.refund_status = refund.status === 'succeeded' ? 'Issued' : 'Pending'
      booking.refund_reference = refund.id
      await booking.save()
      // Notify the passenger that their refund has been issued
      if (booking.refund_status === 'Issued') {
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
          refund_reference: refund.id,
        }, 'Admin')
      }
    } catch (err) {
      // Refund attempt failed — flag it on the booking so admin can act.
      // Booking is still Cancelled; refund needs manual follow-up.
      booking.refund_status = 'Failed'
      await booking.save()
      console.error('[admin-status] Stripe refund failed for booking', ref, err)
    }
  }

  // Email triggers:
  //   Confirmed  → passenger confirmation (same email as the payment path)
  //   Completed  → passenger status update
  //   Cancelled  → passenger status update
  if (newStatus === 'Confirmed') {
    await sendBookingConfirmation({
      ref: booking.ref,
      passengerName: booking.passengerName,
      passengerEmail: booking.passengerEmail,
      vehicleName: booking.vehicleName,
      pickup: booking.pickup,
      dropoff: booking.dropoff,
      date: booking.date,
      time: booking.time,
      price: booking.price,
      currency: booking.currency,
    }, 'Admin')
  } else if (newStatus === 'Completed' || newStatus === 'Cancelled') {
    await sendStatusUpdate({
      ref: booking.ref,
      passengerName: booking.passengerName,
      passengerEmail: booking.passengerEmail,
      vehicleName: booking.vehicleName,
      pickup: booking.pickup,
      date: booking.date,
      time: booking.time,
      newStatus,
    }, 'Admin')
  }

  return NextResponse.json({
    ref: booking.ref,
    status: booking.status,
    payment_status: booking.payment_status,
    refund_status: booking.refund_status,
    refund_reference: booking.refund_reference,
    updatedAt: booking.updatedAt,
  })
}
