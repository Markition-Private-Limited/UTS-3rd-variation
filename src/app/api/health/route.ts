import { NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import mongoose from 'mongoose'

export async function GET() {
  await connection()

  const start = Date.now()
  let dbStatus: 'ok' | 'error' = 'error'
  let dbError: string | null = null
  let dbLatencyMs: number | null = null

  try {
    await connectDB()
    // Ping the DB to confirm it is actually reachable, not just "connected" in cached state.
    await mongoose.connection.db!.admin().ping()
    dbLatencyMs = Date.now() - start
    dbStatus = 'ok'
  } catch (err) {
    dbError = err instanceof Error ? err.message.split('\n')[0] : String(err)
  }

  const status = dbStatus === 'ok' ? 200 : 503
  return NextResponse.json(
    {
      status: dbStatus,
      db: {
        connected: dbStatus === 'ok',
        latencyMs: dbLatencyMs,
        error: dbError,
      },
      checkedAt: new Date().toISOString(),
    },
    { status },
  )
}
