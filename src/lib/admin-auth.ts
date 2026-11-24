import 'server-only'
import { NextResponse } from 'next/server'
import { getSession } from '@/lib/session'

// Returns null if authenticated, or a 401 NextResponse if not.
// Use in every /api/admin/* route handler.
export async function requireAdmin(): Promise<NextResponse | null> {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorised.' }, { status: 401 })
  }
  return null
}
