import { NextResponse, connection } from 'next/server'
import { connectDB } from '@/lib/mongodb'
import { FleetCategoryModel } from '@/models/FleetCategory'
import { FleetVehicleModel } from '@/models/FleetVehicle'
function ratesFor(rates: { service: string; amount: number | null }[]) {
  return {
    airportRateKm: rates.find((r) => r.service === 'Airport Transfer')?.amount ?? null,
    dayRateHour: rates.find((r) => r.service === 'Day Booking')?.amount ?? null,
    hourlyRateHour: rates.find((r) => r.service === 'Hourly Chauffeur')?.amount ?? null,
  }
}

export async function GET() {
  // Mongoose isn't a Request-time API Next.js recognizes automatically, so
  // without this the DB query runs during the build's prerender pass.
  await connection()

  try {
    await connectDB()

    const [categories, vehicles] = await Promise.all([
      FleetCategoryModel.find({}).sort({ order: 1 }).lean(),
      FleetVehicleModel.find({ active: true }).sort({ order: 1 }).lean(),
    ])

    return NextResponse.json({
      _source: 'db',
      categories: categories.map((c) => c.name),
      vehicles: vehicles.map((v) => ({
        id: v.slug,
        tier: v.tier,
        categories: v.categories,
        name: v.name,
        description: v.description,
        image: v.image,
        image2: v.image2,
        cardImage: v.cardImage,
        seats: v.seats,
        luggage: v.luggage,
        rates: v.rates,
        showInAll: v.showInAll,
        ...ratesFor(v.rates as { service: string; amount: number | null }[]),
      })),
    })
  } catch (err) {
    console.error('[api/fleet] DB unavailable:', err)
    return NextResponse.json(
      { error: 'Fleet data unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
