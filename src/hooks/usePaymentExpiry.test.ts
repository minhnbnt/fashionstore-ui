// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { formatCountdown, parseExpiryMs, usePaymentExpiry } from './usePaymentExpiry'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-26T05:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('usePaymentExpiry', () => {
  it('formatCountdown định dạng mm:ss và hh:mm:ss', () => {
    expect(formatCountdown(0)).toBe('00:00')
    expect(formatCountdown(-5000)).toBe('00:00')
    expect(formatCountdown(65_000)).toBe('01:05')
    expect(formatCountdown(3_661_000)).toBe('01:01:01')
  })

  it('parseExpiryMs trả null với giá trị không hợp lệ', () => {
    expect(parseExpiryMs(null)).toBeNull()
    expect(parseExpiryMs(undefined)).toBeNull()
    expect(parseExpiryMs('')).toBeNull()
    expect(parseExpiryMs('not-a-date')).toBeNull()
    expect(parseExpiryMs('2026-12-26T05:01:00Z')).toBe(Date.parse('2026-12-26T05:01:00Z'))
  })

  it('cập nhật remainingMs theo giây, đánh dấu isExpired và gọi onExpire đúng 1 lần khi chạm mốc', () => {
    const onExpire = vi.fn()
    const expiresAt = '2026-12-26T05:00:05Z'

    const { result } = renderHook(() => usePaymentExpiry([expiresAt], onExpire))

    expect(result.current.isExpired(expiresAt)).toBe(false)
    expect(result.current.remainingMs(expiresAt)).toBe(5000)
    expect(onExpire).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(2000)
    })

    expect(result.current.remainingMs(expiresAt)).toBe(3000)
    expect(result.current.isExpired(expiresAt)).toBe(false)
    expect(onExpire).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(3000)
    })

    expect(result.current.remainingMs(expiresAt)).toBe(0)
    expect(result.current.isExpired(expiresAt)).toBe(true)
    expect(onExpire).toHaveBeenCalledTimes(1)

    act(() => {
      vi.advanceTimersByTime(5000)
    })

    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it('với danh sách rỗng hoặc không có expiresAt thì không gọi onExpire', () => {
    const onExpire = vi.fn()
    const { result } = renderHook(() => usePaymentExpiry([null, undefined], onExpire))

    expect(result.current.isExpired(null)).toBe(false)
    expect(result.current.remainingMs(undefined)).toBeNull()

    act(() => {
      vi.advanceTimersByTime(10_000)
    })

    expect(onExpire).not.toHaveBeenCalled()
  })

  it('gọi onExpire 1 lần nếu expiresAt đã quá hạn ngay khi mount', () => {
    const onExpire = vi.fn()
    const expiredAt = '2026-12-26T04:59:00Z'

    const { result } = renderHook(() => usePaymentExpiry([expiredAt], onExpire))

    expect(result.current.isExpired(expiredAt)).toBe(true)
    expect(result.current.remainingMs(expiredAt)).toBe(0)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })
})
