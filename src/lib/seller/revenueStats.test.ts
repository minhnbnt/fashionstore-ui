import { describe, expect, it } from 'vite-plus/test'

import {
  addDays,
  dailySeries,
  formatDayFull,
  lastDays,
  previousRange,
  rangeDays,
  rangeError,
  totalsChange,
  totalsOf,
} from './revenueStats'

const POINTS = [
  { label: '2026-10-30', value: 100_000, orders: 1 },
  { label: '2026-11-01', value: 300_000, orders: 2 },
  { label: '2026-11-03', value: 600_000, orders: 3 },
]

describe('khoang ngay', () => {
  it('cong tru ngay qua ranh gioi thang', () => {
    expect(addDays('2026-11-01', -1)).toBe('2026-10-31')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('N ngay gan nhat tinh ca hom nay, ky truoc dai bang ky nay', () => {
    const range = lastDays('2026-11-07', 7)

    expect(range).toEqual({ from: '2026-11-01', to: '2026-11-07' })
    expect(rangeDays(range)).toBe(7)
    expect(previousRange(range)).toEqual({ from: '2026-10-25', to: '2026-10-31' })
  })

  it('bao loi khoang tu chon sai', () => {
    const today = '2026-11-30'
    expect(rangeError({ from: '2026-11-01', to: '' }, today)).not.toBeNull()
    expect(rangeError({ from: '2026-11-05', to: '2026-11-01' }, today)).not.toBeNull()
    expect(rangeError({ from: '2026-11-01', to: '2026-12-02' }, today)).not.toBeNull()
    expect(rangeError({ from: '2026-01-01', to: '2026-11-01' }, today)).not.toBeNull()
    expect(rangeError({ from: '2026-11-01', to: '2026-11-01' }, today)).toBeNull()
  })
})

describe('dailySeries', () => {
  it('dien 0 cho ngay khong co don va tinh gia tri trung binh moi ngay', () => {
    const range = { from: '2026-11-01', to: '2026-11-03' }

    expect(dailySeries(POINTS, range, 'revenue').map((p) => p.value)).toEqual([300_000, 0, 600_000])
    expect(dailySeries(POINTS, range, 'aov').map((p) => p.value)).toEqual([150_000, 0, 200_000])
    expect(dailySeries(POINTS, range, 'orders')[1]?.date).toBe('2026-11-02')
  })
})

describe('totalsOf & totalsChange', () => {
  it('chi cong diem trong khoang va so voi ky truoc', () => {
    const current = totalsOf(POINTS, { from: '2026-11-01', to: '2026-11-03' })
    const previous = totalsOf(POINTS, { from: '2026-10-29', to: '2026-10-31' })

    expect(current).toEqual({ revenue: 900_000, orders: 5, aov: 180_000 })
    expect(previous).toEqual({ revenue: 100_000, orders: 1, aov: 100_000 })
    expect(totalsChange(current, previous, 'revenue')).toBeCloseTo(8)
    expect(totalsChange(current, { revenue: 0, orders: 0, aov: 0 }, 'orders')).toBeNull()
  })
})

describe('formatDayFull', () => {
  it('doi sang ngay/thang/nam', () => {
    expect(formatDayFull('2026-11-07')).toBe('07/11/2026')
  })
})
