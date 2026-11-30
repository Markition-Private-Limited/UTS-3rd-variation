import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { BookingModel } from '@/models/Booking'
import { requireAdmin } from '@/lib/admin-auth'
import { refundPaymentIntent } from '@/lib/payment'
import { sendRefundConfirmation } from '@/lib/email'

// POST /api/admin/bookings/:ref/refund
// Issue a full Stripe refund for a cancelled, paid booking. This endpoint is
// intentionally separate from the status transition so legacy bookings can be
// reconciled without changing their already-cancelled state.
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ ref: string }> },
) {
  await connection()
  const unauth = await requireAdmin()
  if (unauth) return unauth

  const { ref } = await params
  if (!ref?.trim()) {
    return NextResponse.json({ error: 'Booking reference is required.' }, { status: 400 })
  }

  await connectDB()
  const booking = await BookingModel.findOne({ ref })
  if (!booking) {
    return NextResponse.json({ error: `Booking '${ref}' not found.` }, { status: 404 })
  }
  if (booking.status !== 'Cancelled') {
    return NextResponse.json({ error: 'Only cancelled bookings can be refunded.' }, { status: 409 })
  }
  if (booking.payment_status !== 'Paid') {
    return NextResponse.json({ error: 'Only paid bookings can be refunded.' }, { status: 409 })
  }
  if (booking.refund_status === 'Issued') {
    return NextResponse.json({ error: 'This booking has already been refunded.', refund_status: 'Issued' }, { status: 409 })
  }
  if (!booking.transaction_reference) {
    await BookingModel.updateOne(
      { _id: booking._id },
      { $set: { refund_status: 'Failed', refund_reference: '' } },
    )
    return NextResponse.json({ error: 'No Stripe payment reference is stored for this booking.', refund_status: 'Failed' }, { status: 422 })
  }

  try {
    const refund = await refundPaymentIntent(booking.transaction_reference)
    const refundStatus = refund.status === 'succeeded' ? 'Issued' : 'Pending'
    await BookingModel.updateOne(
      { _id: booking._id },
      { $set: { refund_status: refundStatus, refund_reference: refund.id } },
    )
    // Notify the passenger that their refund has been issued
    if (refundStatus === 'Issued') {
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
    return NextResponse.json({
      ref: booking.ref,
      refund_status: refundStatus,
      refund_reference: refund.id,
    }, { status: 202 })
  } catch (err) {
    await BookingModel.updateOne(
      { _id: booking._id },
      { $set: { refund_status: 'Failed', refund_reference: '' } },
    )
    console.error('[admin-refund] Stripe refund failed for booking', ref, err)
    return NextResponse.json({
      error: 'Stripe could not initiate the refund. Check the payment configuration and retry.',
      refund_status: booking.refund_status,
    }, { status: 502 })
  }
}
