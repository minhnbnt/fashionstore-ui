import { percentChange, safeRatio } from '@/lib/admin/adminStats'

import type { TrendPoint } from '@/types/admin'
import type { RevenueChartPoint } from '@/types/seller'

/** Khoảng ngày tính cả hai đầu, dạng "YYYY-MM-DD" theo giờ của người xem (giờ Việt Nam). */
export interface DateRange {
  from: string
  to: string
}

export type RevenueMetric = 'revenue' | 'orders' | 'aov'

/** Khoảng tự chọn dài nhất: biểu đồ theo ngày quá dày sẽ không đọc được. */
export const MAX_RANGE_DAYS = 92

function parseIso(iso: string): number | null {
  const parts = iso.split('-').map(Number)
  const y = parts[0]
  const m = parts[1]
  const d = parts[2]
  if (!y || !m || !d) {
    return null
  }
  return Date.UTC(y, m - 1, d)
}

/** Ngày theo lịch của máy người xem, không qua UTC để khỏi lệch sang hôm trước lúc sáng sớm. */
export function isoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(iso: string, days: number): string {
  const time = parseIso(iso)
  if (time === null) {
    return ''
  }
  return new Date(time + days * 86_400_000).toISOString().slice(0, 10)
}

/** Số ngày của khoảng, tính cả hai đầu; 0 khi khoảng sai. */
export function rangeDays(range: DateRange): number {
  const from = parseIso(range.from)
  const to = parseIso(range.to)
  if (from === null || to === null || to < from) {
    return 0
  }
  return Math.round((to - from) / 86_400_000) + 1
}

/** N ngày gần nhất, tính cả hôm nay. */
export function lastDays(today: string, days: number): DateRange {
  return { from: addDays(today, -(days - 1)), to: today }
}

/** Kỳ liền trước, dài bằng kỳ đang xem. */
export function previousRange(range: DateRange): DateRange {
  const days = rangeDays(range)
  return { from: addDays(range.from, -days), to: addDays(range.from, -1) }
}

/** Lỗi của khoảng tự chọn, null khi hợp lệ. */
export function rangeError(range: DateRange, today: string): string | null {
  if (range.from === '' || range.to === '') {
    return 'Chọn cả ngày bắt đầu và ngày kết thúc.'
  }
  if (range.to < range.from) {
    return 'Ngày kết thúc phải sau hoặc trùng ngày bắt đầu.'
  }
  if (range.to > today) {
    return 'Ngày kết thúc không được sau hôm nay.'
  }
  if (rangeDays(range) > MAX_RANGE_DAYS) {
    return `Chọn tối đa ${MAX_RANGE_DAYS} ngày một lần.`
  }
  return null
}

function valueOf(point: RevenueChartPoint | undefined, metric: RevenueMetric): number {
  if (point === undefined) {
    return 0
  }
  if (metric === 'revenue') {
    return point.value
  }
  if (metric === 'orders') {
    return point.orders
  }
  return Math.round(safeRatio(point.value, point.orders))
}

/**
 * Chuỗi theo ngày của một chỉ số trong khoảng, ngày không có đơn điền 0. Điểm backend trả về
 * có nhãn "YYYY-MM-DD" (chu kỳ ngày, giờ Việt Nam).
 */
export function dailySeries(
  points: RevenueChartPoint[],
  range: DateRange,
  metric: RevenueMetric,
): TrendPoint[] {
  const byDate = new Map<string, RevenueChartPoint>()
  for (const point of points) {
    byDate.set(point.label, point)
  }

  const series: TrendPoint[] = []
  const days = rangeDays(range)
  for (let i = 0; i < days; i++) {
    const date = addDays(range.from, i)
    series.push({ date, value: valueOf(byDate.get(date), metric) })
  }
  return series
}

export interface RevenueTotals {
  revenue: number
  orders: number
  aov: number
}

export function totalsOf(points: RevenueChartPoint[], range: DateRange): RevenueTotals {
  let revenue = 0
  let orders = 0
  for (const point of points) {
    if (point.label >= range.from && point.label <= range.to) {
      revenue += point.value
      orders += point.orders
    }
  }
  return { revenue, orders, aov: Math.round(safeRatio(revenue, orders)) }
}

export function totalsChange(
  current: RevenueTotals,
  previous: RevenueTotals,
  metric: RevenueMetric,
): number | null {
  return percentChange(current[metric], previous[metric])
}

/** "2026-11-07" → "07/11/2026". */
export function formatDayFull(iso: string): string {
  const parts = iso.split('-')
  if (parts.length !== 3) {
    return iso
  }
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}
