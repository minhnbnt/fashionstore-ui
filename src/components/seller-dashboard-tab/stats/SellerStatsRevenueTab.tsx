import { useState } from 'react'

import {
  exportRevenueReport,
  useGetOrderStatusSummary,
  useGetRevenueByCategory,
  useGetRevenueDetail,
} from '@generated/endpoints/seller-statistics/seller-statistics'
import { ArrowClockwise, DownloadSimple, WarningCircle } from '@phosphor-icons/react'

import HealthPanel from '@/components/ui/dashboard/HealthPanel'
import KpiLedger from '@/components/ui/dashboard/KpiLedger'
import PeriodChart from '@/components/ui/dashboard/PeriodChart'
import RankingList from '@/components/ui/dashboard/RankingList'
import { DashboardSkeleton } from '@/components/ui/Skeleton'
import { formatCompactVnd, formatPercent, percentChange, safeRatio } from '@/lib/admin/adminStats'
import { takeData } from '@/lib/api/apiAdapters'
import { notify } from '@/lib/notifications'
import {
  dailySeries,
  formatDayFull,
  isoDate,
  lastDays,
  MAX_RANGE_DAYS,
  previousRange,
  rangeDays,
  rangeError,
  totalsChange,
  totalsOf,
} from '@/lib/seller/revenueStats'
import {
  orderStatusSummaryData,
  revenueCategoryItems,
  revenueChartPoints,
} from '@/lib/seller/sellerStatsAdapters'
import {
  cn,
  INPUT_CLASS,
  PANEL_CLASS,
  primaryButtonClass,
  secondaryButtonClass,
  segmentedItemClass,
  segmentedTrackClass,
} from '@/lib/ui/styles'

import type { HealthMetric } from '@/components/ui/dashboard/HealthPanel'
import type { KpiCell } from '@/components/ui/dashboard/KpiLedger'
import type { RankingRow } from '@/components/ui/dashboard/RankingList'
import type { DateRange, RevenueMetric } from '@/lib/seller/revenueStats'
import type { OrderStatusSummaryData, RevenueChartPoint } from '@/types/seller'

interface Props {
  shopId: string
}

type Preset = 7 | 14 | 30 | 'custom'

type LedgerMetric = RevenueMetric | 'loss'

const PRESETS: { value: Preset; label: string }[] = [
  { value: 7, label: '7 ngày' },
  { value: 14, label: '14 ngày' },
  { value: 30, label: '30 ngày' },
  { value: 'custom', label: 'Tùy chọn' },
]

const CHART_TITLES: Record<RevenueMetric, string> = {
  revenue: 'Doanh thu theo ngày',
  orders: 'Số đơn chưa hủy theo ngày',
  aov: 'Giá trị trung bình mỗi đơn theo ngày',
}

function formatCount(value: number): string {
  return value.toLocaleString('vi-VN')
}

function formatterOf(metric: RevenueMetric): (value: number) => string {
  if (metric === 'orders') {
    return formatCount
  }
  return formatCompactVnd
}

function lossOf(summary: OrderStatusSummaryData): number {
  return summary.cancelledValue + summary.returnedValue
}

function outcomeMetrics(summary: OrderStatusSummaryData): HealthMetric[] {
  const settled = summary.completedOrders + summary.cancelledOrders
  const deliveredRate = safeRatio(summary.completedOrders, settled)
  const cancelRate = safeRatio(summary.cancelledOrders, settled)
  const refundRate = safeRatio(summary.returnedOrders, summary.completedOrders)
  const kept = Math.max(0, summary.completedValue - summary.returnedValue)

  return [
    {
      label: 'Giao thành công',
      value: formatPercent(deliveredRate),
      detail: `${formatCount(summary.completedOrders)} đơn, ${formatCompactVnd(summary.completedValue)}`,
      ratio: deliveredRate,
    },
    {
      label: 'Bị hủy',
      value: formatPercent(cancelRate),
      detail: `${formatCount(summary.cancelledOrders)} đơn, ${formatCompactVnd(summary.cancelledValue)}`,
      ratio: cancelRate,
    },
    {
      label: 'Đơn đã giao có hoàn tiền',
      value: formatPercent(refundRate),
      detail: `${formatCount(summary.returnedOrders)} đơn, ${formatCompactVnd(summary.returnedValue)}`,
      ratio: refundRate,
    },
    {
      label: 'Tiền hàng đã giao sau hoàn',
      value: formatCompactVnd(kept),
      detail: 'Chưa trừ phí sàn và vận chuyển',
    },
  ]
}

function categoryRows(list: ReturnType<typeof revenueCategoryItems>): RankingRow[] {
  return list.map(function (category) {
    return {
      key: category.categoryId || category.categoryName,
      name: category.categoryName,
      secondary: `${formatCount(category.quantity)} sản phẩm, ${category.percentage.toLocaleString('vi-VN')}% doanh thu`,
      value: category.revenue,
      valueLabel: formatCompactVnd(category.revenue),
    }
  })
}

async function downloadReport(shopId: string, range: DateRange) {
  const res = await exportRevenueReport(shopId, { format: 'xlsx', from: range.from, to: range.to })
  if (res.status !== 200) {
    throw new Error('export failed')
  }

  let blob: Blob
  const rawData = res.data as unknown
  if (rawData instanceof Blob) {
    blob = rawData
  } else {
    blob = new Blob([rawData as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
  }

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `bao-cao-doanh-thu-${range.from}_den_${range.to}.xlsx`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export default function SellerStatsRevenueTab({ shopId }: Props) {
  // Đọc ngày hôm nay một lần lúc mở tab, không gọi Date mỗi lần render
  const [today] = useState(() => isoDate(new Date()))
  const [preset, setPreset] = useState<Preset>(30)
  const [custom, setCustom] = useState<DateRange>({ from: '', to: '' })
  const [metric, setMetric] = useState<RevenueMetric>('revenue')
  const [isExporting, setIsExporting] = useState(false)

  let range = lastDays(today, 30)
  let error: string | null = null
  if (preset === 'custom') {
    error = rangeError(custom, today)
    range = custom
  } else {
    range = lastDays(today, preset)
  }
  const previous = previousRange(range)
  const isReady = shopId !== '' && error === null

  const detailQuery = useGetRevenueDetail(
    shopId,
    { period: 'day', from: previous.from, to: range.to },
    { query: { enabled: isReady } },
  )
  const summaryQuery = useGetOrderStatusSummary(
    shopId,
    { from: range.from, to: range.to },
    { query: { enabled: isReady } },
  )
  const previousSummaryQuery = useGetOrderStatusSummary(
    shopId,
    { from: previous.from, to: previous.to },
    { query: { enabled: isReady } },
  )
  const categoryQuery = useGetRevenueByCategory(
    shopId,
    { from: range.from, to: range.to },
    { query: { enabled: isReady } },
  )

  let points: RevenueChartPoint[] = []
  if (detailQuery.data !== undefined) {
    points = revenueChartPoints(takeData(detailQuery.data).points)
  }
  let summary = orderStatusSummaryData(null)
  if (summaryQuery.data !== undefined) {
    summary = orderStatusSummaryData(takeData(summaryQuery.data))
  }
  let previousSummary = orderStatusSummaryData(null)
  if (previousSummaryQuery.data !== undefined) {
    previousSummary = orderStatusSummaryData(takeData(previousSummaryQuery.data))
  }
  let categories = revenueCategoryItems(null)
  if (categoryQuery.data !== undefined) {
    categories = revenueCategoryItems(takeData(categoryQuery.data))
  }

  const days = rangeDays(range)
  const current = totalsOf(points, range)
  const before = totalsOf(points, previous)
  const baseline = `so với ${formatDayFull(previous.from)} – ${formatDayFull(previous.to)}`

  const cells: KpiCell<LedgerMetric>[] = [
    {
      metric: 'revenue',
      label: 'Doanh thu',
      value: formatCompactVnd(current.revenue),
      change: totalsChange(current, before, 'revenue'),
    },
    {
      metric: 'orders',
      label: 'Đơn chưa hủy',
      value: formatCount(current.orders),
      change: totalsChange(current, before, 'orders'),
    },
    {
      metric: 'aov',
      label: 'Giá trị TB mỗi đơn',
      value: formatCompactVnd(current.aov),
      change: totalsChange(current, before, 'aov'),
    },
    {
      metric: 'loss',
      label: 'Hủy và hoàn tiền',
      value: formatCompactVnd(lossOf(summary)),
      change: percentChange(lossOf(summary), lossOf(previousSummary)),
      lowerIsBetter: true,
      selectable: false,
    },
  ]

  const isLoading = isReady && detailQuery.isPending
  const hasError =
    detailQuery.isError ||
    summaryQuery.isError ||
    previousSummaryQuery.isError ||
    categoryQuery.isError

  let refreshIconClass = ''
  if (detailQuery.isFetching) {
    refreshIconClass = 'motion-safe:animate-spin'
  }

  function refetchAll() {
    void detailQuery.refetch()
    void summaryQuery.refetch()
    void previousSummaryQuery.refetch()
    void categoryQuery.refetch()
  }

  async function handleExport() {
    if (error !== null) {
      notify.warning(error)
      return
    }
    setIsExporting(true)
    try {
      await downloadReport(shopId, range)
      notify.success(
        'Đã tải báo cáo Excel',
        `Từ ${formatDayFull(range.from)} đến ${formatDayFull(range.to)}.`,
      )
    } catch (err: unknown) {
      notify.fromError(err, undefined, 'Không xuất được báo cáo doanh thu.')
    } finally {
      setIsExporting(false)
    }
  }

  let rangeCaption = `${formatDayFull(range.from)} – ${formatDayFull(range.to)}, ${days} ngày`
  if (error !== null) {
    rangeCaption = `Chọn khoảng ngày, tối đa ${MAX_RANGE_DAYS} ngày`
  }

  return (
    <div className="space-y-5">
      <div className={cn(PANEL_CLASS, 'space-y-4')}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold tracking-tight text-[#17203a] dark:text-[#e2e8f0]">
              Doanh thu
            </h2>
            <p className="mt-0.5 text-sm text-zinc-500 tabular-nums dark:text-zinc-400">
              {rangeCaption}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <fieldset className={cn(segmentedTrackClass(), 'm-0 min-w-0 border-0')}>
              <legend className="sr-only">Chọn kỳ xem</legend>
              {PRESETS.map(function (item) {
                return (
                  <button
                    key={item.label}
                    type="button"
                    aria-pressed={item.value === preset}
                    onClick={function () {
                      setPreset(item.value)
                      if (item.value === 'custom' && custom.from === '') {
                        setCustom(range)
                      }
                    }}
                    className={segmentedItemClass(item.value === preset)}
                  >
                    {item.label}
                  </button>
                )
              })}
            </fieldset>
            <button
              type="button"
              onClick={refetchAll}
              disabled={!isReady || detailQuery.isFetching}
              className={cn(secondaryButtonClass(), 'cursor-pointer')}
            >
              <ArrowClockwise size={16} weight="bold" className={refreshIconClass} />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExport()}
              disabled={isExporting || error !== null}
              className={cn(
                primaryButtonClass(),
                'inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-sm font-bold disabled:opacity-50',
              )}
            >
              <DownloadSimple size={16} weight="bold" />
              {isExporting && <span>Đang xuất…</span>}
              {!isExporting && <span>Xuất Excel</span>}
            </button>
          </div>
        </div>

        {preset === 'custom' && (
          <div className="flex flex-wrap items-end gap-3 border-t border-zinc-100 pt-4 dark:border-white/[0.06]">
            <label className="flex flex-col gap-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              Từ ngày
              <input
                type="date"
                value={custom.from}
                max={today}
                onChange={(e) => setCustom({ from: e.target.value, to: custom.to })}
                className={cn(INPUT_CLASS, 'w-44')}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              Đến ngày
              <input
                type="date"
                value={custom.to}
                min={custom.from}
                max={today}
                onChange={(e) => setCustom({ from: custom.from, to: e.target.value })}
                className={cn(INPUT_CLASS, 'w-44')}
              />
            </label>
            {error !== null && (
              <p
                role="alert"
                className="flex items-center gap-1.5 pb-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300"
              >
                <WarningCircle size={14} weight="bold" aria-hidden="true" />
                {error}
              </p>
            )}
          </div>
        )}
      </div>

      {hasError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
        >
          <WarningCircle size={16} weight="bold" className="shrink-0" aria-hidden="true" />
          <span>Không tải được một phần số liệu doanh thu. Bấm Làm mới để thử lại.</span>
        </div>
      )}

      {isLoading && <DashboardSkeleton />}

      {isReady && !isLoading && (
        <>
          <KpiLedger
            cells={cells}
            label={`Chỉ số doanh thu ${days} ngày`}
            baseline={baseline}
            selected={metric}
            onSelect={function (next) {
              if (next !== 'loss') {
                setMetric(next)
              }
            }}
          />

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <section
              aria-labelledby="revenue-trend-title"
              className={cn(PANEL_CLASS, 'xl:col-span-8')}
            >
              <div className="mb-4">
                <h2
                  id="revenue-trend-title"
                  className="font-extrabold tracking-tight text-[#17203a] dark:text-[#e2e8f0]"
                >
                  {CHART_TITLES[metric]}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Chỉ tính đơn chưa hủy, theo ngày đặt (giờ Việt Nam). Nét đứt là kỳ liền trước.
                </p>
              </div>
              <PeriodChart
                title={`${CHART_TITLES[metric]}, ${rangeCaption}`}
                current={dailySeries(points, range, metric)}
                previous={dailySeries(points, previous, metric)}
                formatValue={formatterOf(metric)}
              />
            </section>

            <div className="xl:col-span-4">
              <HealthPanel title="Kết quả đơn đặt trong kỳ" metrics={outcomeMetrics(summary)} />
            </div>
          </div>

          <RankingList
            title="Doanh thu theo danh mục"
            caption="Đơn chưa hủy đặt trong kỳ đang xem, xếp theo doanh số"
            rows={categoryRows(categories)}
            emptyText="Chưa có doanh số theo danh mục trong kỳ này."
          />
        </>
      )}
    </div>
  )
}
