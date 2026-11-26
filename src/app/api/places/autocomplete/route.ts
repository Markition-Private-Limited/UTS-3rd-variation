import { NextRequest, NextResponse } from 'next/server'

// Server-side proxy for Google Places Autocomplete (New) — keeps the API key
// off the client and lets PlacesInput.tsx call /api/places/autocomplete
// without ever seeing GOOGLE_MAPS_API_KEY.
// Requires "Places API (New)" enabled in Google Cloud Console.

export async function GET(req: NextRequest) {
  const rawInput = req.nextUrl.searchParams.get('input') ?? ''
  const cityBias = req.nextUrl.searchParams.get('cityBias') ?? ''
  const input = cityBias ? `${rawInput.trim()}, ${cityBias}` : rawInput
  if (rawInput.trim().length < 2) {
    return NextResponse.json({ suggestions: [] })
  }

  const apiKey = process.env.GOOGLE_MAPS_API_KEY
  if (!apiKey) {
    return NextResponse.json({ suggestions: [] }, { status: 500 })
  }

  const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
    },
    body: JSON.stringify({
      input: input.trim(),
      includedRegionCodes: ['gb'],
      languageCode: 'en',
    }),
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
