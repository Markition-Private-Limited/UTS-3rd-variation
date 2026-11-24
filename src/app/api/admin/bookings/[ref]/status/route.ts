import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { BookingModel } from '@/models/Booking'
import { requireAdmin } from '@/lib/admin-auth'
import { sendStatusUpdate } from '@/lib/email'

// Allowed admin-initiated transitions (state machine guard)
// Pending → Confirmed is handled by /pay, not here.
// Admin can only act on a Confirmed booking.
const ALLOWED: Record<string, ('Completed' | 'Cancelled')[]> = {
  Confirmed: ['Completed', 'Cancelled'],
}

// PATCH /api/admin/bookings/:ref/status
// Body: { status: 'Completed' | 'Cancelled' }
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
  if (newStatus !== 'Completed' && newStatus !== 'Cancelled') {
    return NextResponse.json(
      { error: "status must be 'Completed' or 'Cancelled'." },
      { status: 400 },
    )
  }

  await connectDB()

  const booking = await BookingModel.findOne({ ref })
  if (!booking) {
    return NextResponse.json({ error: `Booking '${ref}' not found.` }, { status: 404 })
  }

  const allowed = ALLOWED[booking.status] ?? []
  if (!allowed.includes(newStatus)) {
    return NextResponse.json(
      {
        error: `Cannot transition booking from '${booking.status}' to '${newStatus}'. Only Confirmed bookings may be marked Completed or Cancelled.`,
      },
      { status: 409 },
    )
  }

  booking.status = newStatus
  await booking.save()

  // Fire status-update email (this is the ONLY trigger for this email type)
  await sendStatusUpdate({
    ref: booking.ref,
    passengerName: booking.passengerName,
    passengerEmail: booking.passengerEmail,
    vehicleName: booking.vehicleName,
    pickup: booking.pickup,
    date: booking.date,
    time: booking.time,
    newStatus,
  })

  return NextResponse.json({
    ref: booking.ref,
    status: booking.status,
    updatedAt: booking.updatedAt,
  })
}
