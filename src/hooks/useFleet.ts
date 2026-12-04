'use client'

import { useEffect, useState } from 'react'
import type { Vehicle } from '@/types/booking'
import { buildBookingVehicle, type ApiVehicle } from '@/lib/fleet-enhancements'

export type FleetState = {
  vehicles: Vehicle[]
  loading: boolean
  error: string | null
}

const TIER_ORDER: Record<string, number> = {
  'First':        0,
  'Business':     1,
  'Economy':      2,
  'MPV':          3,
  '1st class Van': 4,
  'Business Van': 5,
  'Standard Van': 6,
}

function tierPriority(tier: string): number {
  return TIER_ORDER[tier] ?? 99
}

export function useFleet(): FleetState {
  const [state, setState] = useState<FleetState>({ vehicles: [], loading: true, error: null })

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()

    fetch('/api/fleet', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<{ vehicles: ApiVehicle[] }>
      })
      .then(({ vehicles }) => {
        if (cancelled) return
        const sorted = [...vehicles].sort((a, b) => tierPriority(a.tier) - tierPriority(b.tier))
        setState({ vehicles: sorted.map(buildBookingVehicle), loading: false, error: null })
      })
      .catch((err: Error) => {
        if (cancelled || err.name === 'AbortError') return
        setState({ vehicles: [], loading: false, error: 'Could not load fleet data.' })
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [])

  return state
}
