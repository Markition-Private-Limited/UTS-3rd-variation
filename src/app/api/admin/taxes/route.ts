import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { TaxConfigModel } from '@/models/TaxConfig'
import { requireAdmin } from '@/lib/admin-auth'

// GET /api/admin/taxes — list all taxes (active + inactive)
export async function GET() {
  await connection()
  const unauth = await requireAdmin()
  if (unauth) return unauth

  await connectDB()
  const taxes = await TaxConfigModel.find({}).sort({ createdAt: 1 }).lean()
  return NextResponse.json({ taxes })
}

// POST /api/admin/taxes — create a new tax
export async function POST(req: NextRequest) {
  await connection()
  const unauth = await requireAdmin()
  if (unauth) return unauth

  let body: { name?: string; percentage?: number }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 })
  }

  const name = (body.name ?? '').trim()
  if (!name) return NextResponse.json({ error: 'name is required.' }, { status: 400 })

  const percentage = Number(body.percentage)
  if (isNaN(percentage) || percentage < 0 || percentage > 100) {
    return NextResponse.json({ error: 'percentage must be between 0 and 100.' }, { status: 400 })
  }

  await connectDB()
  const tax = await TaxConfigModel.create({ name, percentage, active: true })
  return NextResponse.json({ tax }, { status: 201 })
}
