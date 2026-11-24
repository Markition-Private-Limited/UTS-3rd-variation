import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { BookingModel } from '@/models/Booking'
import { requireAdmin } from '@/lib/admin-auth'

// GET /api/admin/bookings?date=YYYY-MM-DD&vehicle=slug&customer=text&page=1&limit=20
export async function GET(req: NextRequest) {
  await connection()
  const unauth = await requireAdmin()
  if (unauth) return unauth

  await connectDB()

  const { searchParams } = new URL(req.url)
  const date     = searchParams.get('date')     ?? ''
  const vehicle  = searchParams.get('vehicle')  ?? ''
  const customer = searchParams.get('customer') ?? ''
  const page     = Math.max(1, parseInt(searchParams.get('page')  ?? '1', 10))
  const limit    = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10)))
  const skip     = (page - 1) * limit

  // Build filter
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filter: Record<string, any> = {}
  if (date)     filter.date        = date
  if (vehicle)  filter.vehicleSlug = vehicle
  if (customer) filter.passengerName = { $regex: customer, $options: 'i' }

  const [bookings, total] = await Promise.all([
    BookingModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('ref serviceType vehicleName vehicleTier pickup dropoff date time passengerName passengerEmail status payment_status price currency createdAt')
      .lean(),
    BookingModel.countDocuments(filter),
  ])

  return NextResponse.json({ bookings, total, page, limit })
}
