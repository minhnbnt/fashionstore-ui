import { describe, expect, it } from 'vite-plus/test'

import { conversionRate, shopPeriodWindow, shopTrendPoints } from './shopOverview'

import type { ShopOverviewStatsResponse } from '@generated/model/shopOverviewStatsResponse'

function statsOf(orders: number[], visits: number[]): ShopOverviewStatsResponse {
  return {
    dailyTrend: orders.map(function (value, idx) {
      const day = String(idx + 1).padStart(2, '0')
      return {
        date: `2026-11-${day}`,
        orders: value,
        orderValue: value * 100_000,
        visits: visits[idx] ?? 0,
        newFollowers: 0,
      }
    }),
  }
}

describe('shopTrendPoints', () => {
  it('lay dung truong chi so theo ngay', () => {
    const points = shopTrendPoints(statsOf([1, 2], [10, 20]), 'visits')

    expect(points).toEqual([
      { date: '2026-11-01', value: 10 },
      { date: '2026-11-02', value: 20 },
    ])
  })

  it('stats undefined thi rong', () => {
    expect(shopTrendPoints(undefined, 'orders')).toEqual([])
  })
})

describe('shopPeriodWindow', () => {
  it('so N ngay cuoi voi N ngay lien truoc', () => {
    const win = shopPeriodWindow(statsOf([1, 1, 2, 4], []), 'orderValue', 2)

    expect(win.currentTotal).toBe(600_000)
    expect(win.previousTotal).toBe(200_000)
    expect(win.change).toBeCloseTo(2)
  })
})

describe('conversionRate', () => {
  it('chia don dat cho luot truy cap trong ky dang xem', () => {
    const result = conversionRate(statsOf([0, 3, 1], [50, 40, 60]), 2)

    expect(result.orders).toBe(4)
    expect(result.visits).toBe(100)
    expect(result.rate).toBeCloseTo(0.04)
  })

  it('chua co luot truy cap thi ty le 0', () => {
    expect(conversionRate(statsOf([2], [0]), 7).rate).toBe(0)
  })
})
