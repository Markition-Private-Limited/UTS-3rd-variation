import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { BookingModel } from '@/models/Booking'
import { requireAdmin } from '@/lib/admin-auth'

// GET /api/admin/bookings/:ref — full booking detail
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ ref: string }> },
) {
  await connection()
  const unauth = await requireAdmin()
  if (unauth) return unauth

  const { ref } = await params

  await connectDB()

  const booking = await BookingModel.findOne({ ref }).lean()
  if (!booking) {
    return NextResponse.json({ error: `Booking '${ref}' not found.` }, { status: 404 })
  }

  return NextResponse.json(booking)
}
