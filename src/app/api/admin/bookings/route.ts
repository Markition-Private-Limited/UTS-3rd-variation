import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { BookingModel } from '@/models/Booking'
import { requireAdmin } from '@/lib/admin-auth'

const VALID_STATUSES         = ['Pending', 'Confirmed', 'Completed', 'Cancelled']
const VALID_PAYMENT_STATUSES = ['Pending', 'Paid', 'Failed', 'Manual']

// GET /api/admin/bookings?date=YYYY-MM-DD&customer=text&status=Pending&paymentStatus=Paid&page=1&limit=20
export async function GET(req: NextRequest) {
  await connection()
  const unauth = await requireAdmin()
  if (unauth) return unauth

  await connectDB()

  const { searchParams } = new URL(req.url)
  const date          = searchParams.get('date')          ?? ''
  const vehicle       = searchParams.get('vehicle')       ?? ''
  const customer      = searchParams.get('customer')      ?? ''
  const status        = searchParams.get('status')        ?? ''
  const paymentStatus = searchParams.get('paymentStatus') ?? ''
  const page          = Math.max(1, parseInt(searchParams.get('page')  ?? '1', 10))
  const limit         = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10)))
  const skip          = (page - 1) * limit

  // Build filter
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filter: Record<string, any> = {}
  if (date)                                      filter.date           = date
  if (vehicle)                                   filter.vehicleSlug    = vehicle
  if (customer)                                  filter.passengerName  = { $regex: customer, $options: 'i' }
  if (status        && VALID_STATUSES.includes(status))                filter.status         = status
  if (paymentStatus && VALID_PAYMENT_STATUSES.includes(paymentStatus)) filter.payment_status = paymentStatus

  const [bookings, total] = await Promise.all([
    BookingModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('ref serviceType vehicleName vehicleTier pickup dropoff date time passengerName passengerEmail status payment_status refund_status refund_reference price currency createdAt')
      .lean(),
    BookingModel.countDocuments(filter),
  ])

  return NextResponse.json({ bookings, total, page, limit })
}
