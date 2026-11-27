import { NextRequest, NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { TaxConfigModel } from '@/models/TaxConfig'
import { requireAdmin } from '@/lib/admin-auth'

// PATCH /api/admin/taxes/[id] — update name, percentage, or active status
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  await connection()
  const unauth = await requireAdmin()
  if (unauth) return unauth

  const { id } = await params

  let body: { name?: string; percentage?: number; active?: boolean }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const update: Record<string, any> = {}

  if (body.name !== undefined) {
    const name = body.name.trim()
    if (!name) return NextResponse.json({ error: 'name cannot be empty.' }, { status: 400 })
    update.name = name
  }

  if (body.percentage !== undefined) {
    const percentage = Number(body.percentage)
    if (isNaN(percentage) || percentage < 0 || percentage > 100) {
      return NextResponse.json({ error: 'percentage must be between 0 and 100.' }, { status: 400 })
    }
    update.percentage = percentage
  }

  if (body.active !== undefined) {
    update.active = Boolean(body.active)
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: 'Nothing to update.' }, { status: 400 })
  }

  await connectDB()
  const tax = await TaxConfigModel.findByIdAndUpdate(id, update, { new: true }).lean()
  if (!tax) return NextResponse.json({ error: 'Tax not found.' }, { status: 404 })

  return NextResponse.json({ tax })
}

// DELETE /api/admin/taxes/[id] — permanently remove a tax
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  await connection()
  const unauth = await requireAdmin()
  if (unauth) return unauth

  const { id } = await params

  await connectDB()
  const tax = await TaxConfigModel.findByIdAndDelete(id).lean()
  if (!tax) return NextResponse.json({ error: 'Tax not found.' }, { status: 404 })

  return NextResponse.json({ ok: true })
}
