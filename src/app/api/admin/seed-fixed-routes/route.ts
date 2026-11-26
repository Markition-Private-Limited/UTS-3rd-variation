import { NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { FixedRouteModel } from '@/models/FixedRoute'
import { requireAdmin } from '@/lib/admin-auth'
import { FIXED_ROUTES } from '@/data/fixed-route-seed'

// POST /api/admin/seed-fixed-routes
// One-time endpoint to seed FixedRoute documents. Admin-only.
export async function POST() {
  await connection()
  const unauth = await requireAdmin()
  if (unauth) return unauth

  await connectDB()

  await FixedRouteModel.deleteMany({})
  const inserted = await FixedRouteModel.insertMany(
    FIXED_ROUTES.map((r) => ({ ...r, active: true })),
  )

  return NextResponse.json({
    ok: true,
    inserted: inserted.length,
    routes: inserted.map((d) => ({
      slug: d.slug,
      label: d.label,
      tiers: d.tierRates.filter((t: { available: boolean }) => t.available).length,
    })),
  })
}

// GET for quick status check (read-only)
export async function GET() {
  await connection()
  const unauth = await requireAdmin()
  if (unauth) return unauth

  await connectDB()

  const count = await FixedRouteModel.countDocuments({})
  const routes = await FixedRouteModel.find({}).select('slug label active').lean()

  return NextResponse.json({ ok: true, count, routes })
}
