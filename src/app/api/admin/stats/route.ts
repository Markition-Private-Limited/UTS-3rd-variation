import { NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { BookingModel } from '@/models/Booking'
import { requireAdmin } from '@/lib/admin-auth'

// GET /api/admin/stats
// Returns overview counts for the admin dashboard.
export async function GET() {
  await connection()
  const unauth = await requireAdmin()
  if (unauth) return unauth

  await connectDB()

  const now = new Date()

  // Today: midnight to midnight local — use UTC day boundaries
  const todayStart = new Date(now)
  todayStart.setUTCHours(0, 0, 0, 0)
  const todayEnd = new Date(todayStart)
  todayEnd.setUTCDate(todayEnd.getUTCDate() + 1)

  // This week: last 7 days (rolling)
  const weekStart = new Date(now)
  weekStart.setUTCDate(weekStart.getUTCDate() - 6)
  weekStart.setUTCHours(0, 0, 0, 0)

  const [todayCount, weekCount, awaitingCount] = await Promise.all([
    BookingModel.countDocuments({
      createdAt: { $gte: todayStart, $lt: todayEnd },
    }),
    BookingModel.countDocuments({
      createdAt: { $gte: weekStart },
    }),
    // "Awaiting action" = Pending (not yet paid) bookings
    BookingModel.countDocuments({ status: 'Pending' }),
  ])

  return NextResponse.json({ todayCount, weekCount, awaitingCount })
}
