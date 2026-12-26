import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const MAX_TIMEOUT_MS = 2_147_483_647

export function parseExpiryMs(expiresAt: string | null | undefined): number | null {
  if (!expiresAt) {
    return null
  }
  const ms = Date.parse(expiresAt)
  if (Number.isNaN(ms)) {
    return null
  }
  return ms
}

export function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`
  }
  return `${mm}:${ss}`
}

export interface PaymentExpiryState {
  now: number
  isExpired: (expiresAt: string | null | undefined) => boolean
  remainingMs: (expiresAt: string | null | undefined) => number | null
}

/**
 * Đếm ngược mốc hết hạn thanh toán phía client (tick 1s + setTimeout đúng mốc gần nhất)
 * và gọi `onExpire` tối đa 1 lần cho mỗi mốc khi vừa chạm 0.
 */
export function usePaymentExpiry(
  targets: ReadonlyArray<string | null | undefined>,
  onExpire?: () => void,
): PaymentExpiryState {
  const [now, setNow] = useState(() => Date.now())
  const onExpireRef = useRef(onExpire)
  const firedKeysRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    onExpireRef.current = onExpire
  }, [onExpire])

  const keySignature = useMemo(() => {
    const unique = new Set<string>()
    for (const raw of targets) {
      if (parseExpiryMs(raw) !== null && raw) {
        unique.add(raw)
      }
    }
    return Array.from(unique).sort().join('|')
  }, [targets])

  const validTargets = useMemo(() => {
    if (keySignature === '') {
      return []
    }
    return keySignature.split('|').map((raw) => ({ raw, ms: Date.parse(raw) }))
  }, [keySignature])

  useEffect(() => {
    if (validTargets.length === 0) {
      return
    }

    const currentNow = Date.now()
    let hasNewlyExpired = false
    let earliestFutureMs: number | null = null

    for (const target of validTargets) {
      if (target.ms <= currentNow) {
        if (!firedKeysRef.current.has(target.raw)) {
          firedKeysRef.current.add(target.raw)
          hasNewlyExpired = true
        }
      } else if (earliestFutureMs === null || target.ms < earliestFutureMs) {
        earliestFutureMs = target.ms
      }
    }

    if (hasNewlyExpired) {
      onExpireRef.current?.()
    }

    if (earliestFutureMs === null) {
      return
    }

    const intervalId = window.setInterval(() => {
      setNow(Date.now())
    }, 1000)

    const delay = Math.min(Math.max(0, earliestFutureMs - currentNow), MAX_TIMEOUT_MS)
    const timeoutId = window.setTimeout(() => {
      setNow(Date.now())
    }, delay)

    return () => {
      window.clearInterval(intervalId)
      window.clearTimeout(timeoutId)
    }
  }, [validTargets, now])

  const remainingMs = useCallback(
    (expiresAt: string | null | undefined): number | null => {
      const ms = parseExpiryMs(expiresAt)
      if (ms === null) {
        return null
      }
      return Math.max(0, ms - now)
    },
    [now],
  )

  const isExpired = useCallback(
    (expiresAt: string | null | undefined): boolean => {
      const ms = parseExpiryMs(expiresAt)
      if (ms === null) {
        return false
      }
      return now >= ms
    },
    [now],
  )

  return { now, isExpired, remainingMs }
}
