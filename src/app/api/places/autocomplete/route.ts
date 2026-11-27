import { NextRequest, NextResponse } from 'next/server'

// Server-side proxy for Google Places Autocomplete (New) — keeps the API key
// off the client and lets PlacesInput.tsx call /api/places/autocomplete
// without ever seeing GOOGLE_MAPS_API_KEY.
// Requires "Places API (New)" enabled in Google Cloud Console.

export async function GET(req: NextRequest) {
  const rawInput = req.nextUrl.searchParams.get('input') ?? ''
  const cityBias = req.nextUrl.searchParams.get('cityBias') ?? ''
  // When londonOnly=true, geographic restriction is applied instead of relying on text bias alone.
  const londonOnly = req.nextUrl.searchParams.get('londonOnly') === 'true'
  const input = cityBias ? `${rawInput.trim()}, ${cityBias}` : rawInput
  if (rawInput.trim().length < 2) {
    return NextResponse.json({ suggestions: [] })
  }

  const apiKey = process.env.GOOGLE_MAPS_API_KEY
  if (!apiKey) {
    return NextResponse.json({ suggestions: [] }, { status: 500 })
  }

  // Bounding box matches the 'london' region in src/lib/geocoding.ts exactly —
  // the same boundary used by the Sightseeing Chauffeur location validator.
  const LONDON_BBOX = {
    low:  { latitude: 51.28, longitude: -0.52 },
    high: { latitude: 51.70, longitude:  0.34 },
  }

  const requestBody: Record<string, unknown> = {
    input: input.trim(),
    includedRegionCodes: ['gb'],
    languageCode: 'en',
  }

  if (londonOnly) {
    requestBody.locationRestriction = { rectangle: LONDON_BBOX }
  }

  const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
    },
    body: JSON.stringify(requestBody),
  })

  if (!res.ok) {
    return NextResponse.json({ suggestions: [] })
  }

  const data = (await res.json()) as {
    suggestions?: Array<{
      placePrediction?: { text?: { text?: string } }
    }>
    error?: { message: string }
  }

  if (data.error) {
    return NextResponse.json({ suggestions: [] })
  }

  const suggestions = (data.suggestions ?? [])
    .map((s) => s.placePrediction?.text?.text)
    .filter((t): t is string => !!t)
    .slice(0, 6)

  return NextResponse.json({ suggestions })
}
