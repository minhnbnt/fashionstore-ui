import { safeRatio, splitPeriods } from '@/lib/admin/adminStats'

import type { PeriodWindow } from '@/lib/admin/adminStats'
import type { TrendPoint } from '@/types/admin'
import type { ShopTrendMetric } from '@/types/seller'
import type { ShopOverviewStatsResponse } from '@generated/model/shopOverviewStatsResponse'

export function shopTrendPoints(
  stats: ShopOverviewStatsResponse | undefined,
  metric: ShopTrendMetric,
): TrendPoint[] {
  if (stats === undefined) {
    return []
  }
  const days = stats.dailyTrend ?? []
  return days.map(function (day) {
    return { date: day.date ?? '', value: day[metric] ?? 0 }
  })
}

/** Kỳ này (N ngày gần nhất) và kỳ liền trước của một chỉ số; backend trả 60 ngày nên N tối đa 30. */
export function shopPeriodWindow(
  stats: ShopOverviewStatsResponse | undefined,
  metric: ShopTrendMetric,
  days: number,
): PeriodWindow {
  return splitPeriods(shopTrendPoints(stats, metric), days)
}

/** Đơn đặt / lượt truy cập trong N ngày gần nhất; 0 khi chưa có lượt truy cập. */
export function conversionRate(
  stats: ShopOverviewStatsResponse | undefined,
  days: number,
): { rate: number; orders: number; visits: number } {
  const orders = shopPeriodWindow(stats, 'orders', days).currentTotal
  const visits = shopPeriodWindow(stats, 'visits', days).currentTotal
  return { rate: safeRatio(orders, visits), orders, visits }
}
