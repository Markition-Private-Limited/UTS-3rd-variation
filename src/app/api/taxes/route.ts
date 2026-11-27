import { NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { TaxConfigModel } from '@/models/TaxConfig'

// GET /api/taxes — public; returns active taxes (name + percentage only)
// Used by the client-side price breakdown to show tax lines before payment.
export async function GET() {
  await connection()
  await connectDB()
  const taxes = await TaxConfigModel.find({ active: true })
    .select('name percentage -_id')
    .sort({ createdAt: 1 })
    .lean()
  return NextResponse.json({ taxes })
}
