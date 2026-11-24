import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { EmailLogModel } from '@/models/EmailLog'
import { requireAdmin } from '@/lib/admin-auth'

// GET /api/admin/email-log?bookingRef=&limit=50
// Returns the shell email log — demonstrates that emails would have been sent.
export async function GET(req: NextRequest) {
  await connection()
  const unauth = await requireAdmin()
  if (unauth) return unauth

  await connectDB()

  const { searchParams } = new URL(req.url)
  const bookingRef = searchParams.get('bookingRef') ?? ''
  const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') ?? '50', 10)))

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filter: Record<string, any> = {}
  if (bookingRef) filter.bookingRef = bookingRef

  const logs = await EmailLogModel.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean()

  return NextResponse.json({ logs })
}
