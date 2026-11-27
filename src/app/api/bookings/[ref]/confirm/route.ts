import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { BookingModel } from '@/models/Booking'
import { requireAdmin } from '@/lib/admin-auth'

// PATCH /api/bookings/:ref/confirm — admin-only manual confirm (Pending → Confirmed)
//
// This endpoint requires an admin session. Unauthenticated callers receive 401.
//
// NOTE: Genuine payment-path confirmation is handled inline by POST /api/bookings/:ref/pay
// and does not use this endpoint. This endpoint exists as an admin escape-hatch only
// (e.g. confirming a booking after cash/offline payment) and is intentionally redundant
// with PATCH /api/admin/bookings/:ref/status — that route is preferred because it also
// sets payment_status=Manual and sends the confirmation email.
export async function PATCH(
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

  if (booking.status === 'Confirmed') {
    return NextResponse.json({ error: 'Booking is already confirmed.' }, { status: 409 })
  }

  if (booking.status === 'Cancelled') {
    return NextResponse.json({ error: 'Cancelled bookings cannot be confirmed.' }, { status: 409 })
  }

  booking.status = 'Confirmed'
  await booking.save()

  return NextResponse.json({
    ref: booking.ref,
    status: booking.status,
    price: booking.price,
    currency: booking.currency,
    vehicleName: booking.vehicleName,
    passengerName: booking.passengerName,
    updatedAt: booking.updatedAt,
  })
}
