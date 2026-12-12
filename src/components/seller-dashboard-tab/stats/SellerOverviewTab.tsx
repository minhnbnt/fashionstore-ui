import { useState } from 'react'

import { useGetShopOverviewStats } from '@generated/endpoints/seller-statistics/seller-statistics'
import { ArrowClockwise } from '@phosphor-icons/react'

import ActionQueue from '@/components/ui/dashboard/ActionQueue'
import CompositionPanel from '@/components/ui/dashboard/CompositionPanel'
import HealthPanel, { RatingValue } from '@/components/ui/dashboard/HealthPanel'
import KpiLedger from '@/components/ui/dashboard/KpiLedger'
import OrderPipeline from '@/components/ui/dashboard/OrderPipeline'
import PeriodChart from '@/components/ui/dashboard/PeriodChart'
import RankingList from '@/components/ui/dashboard/RankingList'
import { DashboardSkeleton } from '@/components/ui/Skeleton'
import { formatCompactVnd, formatPercent, safeRatio } from '@/lib/admin/adminStats'
import { hookErrorMessage, takeData } from '@/lib/api/apiAdapters'
import { conversionRate, shopPeriodWindow } from '@/lib/seller/shopOverview'
import {
  cn,
  PANEL_CLASS,
  primaryButtonClass,
  secondaryButtonClass,
  segmentedItemClass,
  segmentedTrackClass,
} from '@/lib/ui/styles'

import type { ActionQueueItem } from '@/components/ui/dashboard/ActionQueue'
import type { CompositionGroup } from '@/components/ui/dashboard/CompositionPanel'
import type { HealthMetric } from '@/components/ui/dashboard/HealthPanel'
import type { KpiCell } from '@/components/ui/dashboard/KpiLedger'
import type { PipelineStage } from '@/components/ui/dashboard/OrderPipeline'
import type { RankingRow } from '@/components/ui/dashboard/RankingList'
import type { ShopTrendMetric } from '@/types/seller'
import type { ShopOverviewStatsResponse } from '@generated/model/shopOverviewStatsResponse'

type NavigateTab = (tabId: string, params?: Record<string, string>) => void

interface Props {
  shopId: string
  onNavigateTab: NavigateTab
  shopName: string
  /** Các số đếm dưới đây do ShopDashboard tính sẵn, trùng với badge ở thanh bên. */
  pendingOrdersCount: number
  confirmedOrdersCount: number
  pendingReturnsCount: number
  lowStockCount: number
  unreadChatCount?: number
  unansweredQnaCount?: number
}

const PERIODS = [7, 14, 30]

const METRICS: { metric: ShopTrendMetric; label: string; chartTitle: string }[] = [
  { metric: 'orderValue', label: 'Doanh số', chartTitle: 'Giá trị đơn chưa hủy theo ngày' },
  { metric: 'orders', label: 'Đơn đặt', chartTitle: 'Số đơn đặt theo ngày' },
  { metric: 'visits', label: 'Lượt truy cập', chartTitle: 'Lượt vào trang gian hàng theo ngày' },
  {
    metric: 'newFollowers',
    label: 'Người theo dõi mới',
    chartTitle: 'Người theo dõi mới theo ngày',
  },
]

function formatCount(value: number): string {
  return value.toLocaleString('vi-VN')
}

function formatterOf(metric: ShopTrendMetric): (value: number) => string {
  if (metric === 'orderValue') {
    return formatCompactVnd
  }
  return formatCount
}

function actionItems(props: Props, stats: ShopOverviewStatsResponse): ActionQueueItem[] {
  const go = props.onNavigateTab
  return [
    {
      key: 'pending',
      label: 'Đơn chờ xác nhận',
      hint: 'Xác nhận sớm để không bị tính trễ hạn',
      count: props.pendingOrdersCount,
      tone: 'warning',
      onSelect: () => go('orders', { status: 'PENDING' }),
    },
    {
      key: 'confirmed',
      label: 'Đơn cần gửi hàng',
      hint: 'Đóng gói và bàn giao cho đơn vị vận chuyển',
      count: props.confirmedOrdersCount,
      tone: 'warning',
      onSelect: () => go('orders', { status: 'CONFIRMED' }),
    },
    {
      key: 'returns',
      label: 'Yêu cầu đổi trả',
      hint: 'Người mua đang chờ bạn duyệt',
      count: props.pendingReturnsCount,
      tone: 'danger',
      onSelect: () => go('returns', { status: 'REQUESTED' }),
    },
    {
      key: 'stock',
      label: 'Phân loại sắp hết hàng',
      hint: 'Nhập thêm trước khi khách không đặt được',
      count: props.lowStockCount,
      tone: 'danger',
      onSelect: () => go('inventory', { filter: 'low_stock' }),
    },
    {
      key: 'reviews',
      label: 'Đánh giá chưa phản hồi',
      hint: 'Trả lời để giữ điểm uy tín của shop',
      count: stats.unrepliedReviews ?? 0,
      tone: 'warning',
      onSelect: () => go('reviews'),
    },
    {
      key: 'qna',
      label: 'Câu hỏi chưa trả lời',
      hint: 'Khách hỏi về sản phẩm trước khi mua',
      count: props.unansweredQnaCount ?? 0,
      tone: 'warning',
      onSelect: () => go('qna'),
    },
    {
      key: 'chat',
      label: 'Tin nhắn chưa đọc',
      hint: 'Khách đang chờ shop phản hồi',
      count: props.unreadChatCount ?? 0,
      tone: 'warning',
      onSelect: () => go('chat'),
    },
  ]
}

function pipelineStages(stats: ShopOverviewStatsResponse): PipelineStage[] {
  return [
    {
      status: 'PENDING',
      label: 'Chờ xác nhận',
      count: stats.pendingOrders ?? 0,
      fillClass: 'bg-amber-400',
    },
    {
      status: 'CONFIRMED',
      label: 'Chờ gửi hàng',
      count: stats.confirmedOrders ?? 0,
      fillClass: 'bg-sky-300 dark:bg-sky-300',
    },
    {
      status: 'SHIPPING',
      label: 'Đang giao',
      count: stats.shippingOrders ?? 0,
      fillClass: 'bg-sky-600 dark:bg-sky-500',
    },
    {
      status: 'DELIVERED',
      label: 'Đã giao',
      count: stats.deliveredOrders ?? 0,
      fillClass: 'bg-emerald-500',
    },
    {
      status: 'CANCELLED',
      label: 'Đã hủy',
      count: stats.cancelledOrders ?? 0,
      fillClass: 'bg-rose-500',
    },
  ]
}

function healthMetrics(stats: ShopOverviewStatsResponse, days: number): HealthMetric[] {
  const totalReviews = stats.totalReviews ?? 0
  const unreplied = stats.unrepliedReviews ?? 0
  const replied = Math.max(0, totalReviews - unreplied)
  const replyRate = safeRatio(replied, totalReviews)
  const activeBuyers = stats.activeBuyers ?? 0
  const repeatBuyers = stats.repeatBuyers ?? 0
  const repeatRate = safeRatio(repeatBuyers, activeBuyers)
  const conversion = conversionRate(stats, days)
  const liveOrders = (stats.totalOrders ?? 0) - (stats.cancelledOrders ?? 0)
  const gmv = stats.grossMerchandiseValue ?? 0
  const averageOrderValue = Math.round(safeRatio(gmv, liveOrders))

  let ratingDetail = 'Chưa có đánh giá nào'
  if (totalReviews > 0) {
    ratingDetail = `${formatCount(totalReviews)} đánh giá`
  }

  return [
    {
      label: 'Điểm đánh giá trung bình',
      value: <RatingValue average={stats.averageRating ?? 0} total={totalReviews} />,
      detail: ratingDetail,
      ratio: safeRatio(stats.averageRating ?? 0, 5),
    },
    {
      label: 'Đánh giá đã phản hồi',
      value: formatPercent(replyRate),
      detail: `${formatCount(replied)} / ${formatCount(totalReviews)} đánh giá`,
      ratio: replyRate,
    },
    {
      label: 'Khách quay lại mua trong 30 ngày',
      value: formatPercent(repeatRate),
      detail: `${formatCount(repeatBuyers)} / ${formatCount(activeBuyers)} người mua`,
      ratio: repeatRate,
    },
    {
      label: `Tỷ lệ chuyển đổi ${days} ngày`,
      value: formatPercent(conversion.rate),
      detail: `${formatCount(conversion.orders)} đơn / ${formatCount(conversion.visits)} lượt xem`,
    },
    {
      label: 'Giá trị trung bình mỗi đơn',
      value: formatCompactVnd(averageOrderValue),
      detail: `${formatCount(liveOrders)} đơn chưa hủy`,
    },
  ]
}

function productRows(stats: ShopOverviewStatsResponse): RankingRow[] {
  return (stats.topProducts ?? []).map(function (product) {
    return {
      key: product.productId ?? product.name ?? '',
      name: product.name ?? 'Sản phẩm',
      secondary: formatCompactVnd(product.revenue ?? 0),
      value: product.quantity ?? 0,
      valueLabel: `${formatCount(product.quantity ?? 0)} cái`,
      to: `/product/${product.productId ?? ''}`,
    }
  })
}

function categoryRows(stats: ShopOverviewStatsResponse): RankingRow[] {
  return (stats.topCategories ?? []).map(function (category) {
    return {
      key: category.name ?? '',
      name: category.name ?? '',
      secondary: `${formatCount(category.quantity ?? 0)} sản phẩm bán ra`,
      value: category.revenue ?? 0,
      valueLabel: formatCompactVnd(category.revenue ?? 0),
    }
  })
}

function buyerRows(stats: ShopOverviewStatsResponse, go: NavigateTab): RankingRow[] {
  return (stats.topBuyers ?? []).map(function (buyer) {
    return {
      key: buyer.buyerId ?? buyer.name ?? '',
      name: buyer.name ?? 'Người mua',
      secondary: `${formatCount(buyer.orders ?? 0)} đơn`,
      value: buyer.spent ?? 0,
      valueLabel: formatCompactVnd(buyer.spent ?? 0),
      onSelect: () => go('stats_customers'),
    }
  })
}

function compositionGroups(stats: ShopOverviewStatsResponse, go: NavigateTab): CompositionGroup[] {
  const activeBuyers = stats.activeBuyers ?? 0
  const repeatBuyers = stats.repeatBuyers ?? 0
  return [
    {
      key: 'products',
      title: 'Sản phẩm',
      total: stats.totalProducts ?? 0,
      onSelect: () => go('products'),
      items: [
        { label: 'Đang bán', value: stats.activeProducts ?? 0, fillClass: 'bg-emerald-500' },
        { label: 'Chờ duyệt', value: stats.pendingProducts ?? 0, fillClass: 'bg-amber-400' },
        { label: 'Đang ẩn', value: stats.hiddenProducts ?? 0, fillClass: 'bg-zinc-400' },
        { label: 'Bị gỡ', value: stats.bannedProducts ?? 0, fillClass: 'bg-rose-500' },
      ],
    },
    {
      key: 'stock',
      title: 'Tồn kho hàng đang bán',
      total: stats.activeProducts ?? 0,
      onSelect: () => go('inventory'),
      items: [
        { label: 'Còn đủ hàng', value: stats.inStockProducts ?? 0, fillClass: 'bg-emerald-500' },
        { label: 'Sắp hết', value: stats.lowStockProducts ?? 0, fillClass: 'bg-amber-400' },
        { label: 'Hết hàng', value: stats.outOfStockProducts ?? 0, fillClass: 'bg-rose-500' },
      ],
    },
    {
      key: 'buyers',
      title: 'Người mua 30 ngày',
      total: activeBuyers,
      onSelect: () => go('stats_customers'),
      items: [
        {
          label: 'Mua một lần',
          value: Math.max(0, activeBuyers - repeatBuyers),
          fillClass: 'bg-blue-700 dark:bg-blue-500',
        },
        { label: 'Mua lại', value: repeatBuyers, fillClass: 'bg-blue-700 dark:bg-blue-500' },
      ],
    },
  ]
}

export default function SellerOverviewTab(props: Props) {
  const { shopId, shopName, onNavigateTab } = props
  const overviewQuery = useGetShopOverviewStats(shopId, {
    query: { enabled: shopId !== '', staleTime: 60_000 },
  })
  const [metric, setMetric] = useState<ShopTrendMetric>('orderValue')
  const [days, setDays] = useState(30)

  let stats: ShopOverviewStatsResponse | undefined
  if (overviewQuery.isSuccess) {
    stats = takeData(overviewQuery.data)
  }

  let refreshIconClass = ''
  if (overviewQuery.isFetching) {
    refreshIconClass = 'motion-safe:animate-spin'
  }

  const activeMetric = METRICS.find((item) => item.metric === metric) ?? METRICS[0]
  const chartWindow = shopPeriodWindow(stats, metric, days)

  const kpiCells: KpiCell<ShopTrendMetric>[] = METRICS.map(function (item) {
    const win = shopPeriodWindow(stats, item.metric, days)
    return {
      metric: item.metric,
      label: item.label,
      value: formatterOf(item.metric)(win.currentTotal),
      change: win.change,
    }
  })

  return (
    <div className="space-y-5">
      <div
        className={cn(
          PANEL_CLASS,
          'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between',
        )}
      >
        <div className="min-w-0">
          <h2 className="truncate text-lg font-extrabold tracking-tight text-[#17203a] dark:text-[#e2e8f0]">
            {shopName}
          </h2>
          <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
            Shop đang bán thế nào, so với kỳ trước, và việc gì đang chờ bạn.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <fieldset className={cn(segmentedTrackClass(), 'm-0 min-w-0 border-0')}>
            <legend className="sr-only">Chọn kỳ xem</legend>
            {PERIODS.map(function (period) {
              return (
                <button
                  key={period}
                  type="button"
                  aria-pressed={period === days}
                  onClick={function () {
                    setDays(period)
                  }}
                  className={segmentedItemClass(period === days)}
                >
                  {period} ngày
                </button>
              )
            })}
          </fieldset>
          <button
            type="button"
            onClick={() => void overviewQuery.refetch()}
            disabled={overviewQuery.isFetching}
            className={cn(secondaryButtonClass(), 'cursor-pointer')}
          >
            <ArrowClockwise size={16} weight="bold" className={refreshIconClass} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {overviewQuery.isPending && <DashboardSkeleton />}

      {overviewQuery.isError && (
        <div
          role="alert"
          className={cn(
            PANEL_CLASS,
            'flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between',
          )}
        >
          <div>
            <p className="text-sm font-bold text-rose-700 dark:text-rose-300">
              Không tải được số liệu tổng quan
            </p>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
              {hookErrorMessage('shopOverviewStats', overviewQuery.error)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void overviewQuery.refetch()}
            className={cn(
              primaryButtonClass(),
              'inline-flex shrink-0 items-center gap-2 rounded-full px-5 py-2 text-sm font-bold',
            )}
          >
            <ArrowClockwise size={16} weight="bold" />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {stats !== undefined && (
        <>
          <KpiLedger
            cells={kpiCells}
            label={`Chỉ số ${days} ngày gần nhất`}
            baseline={`so với ${days} ngày trước đó`}
            selected={metric}
            onSelect={setMetric}
          />

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <section
              aria-labelledby="shop-trend-title"
              className={cn(PANEL_CLASS, 'xl:col-span-8')}
            >
              <div className="mb-4">
                <h2
                  id="shop-trend-title"
                  className="font-extrabold tracking-tight text-[#17203a] dark:text-[#e2e8f0]"
                >
                  {activeMetric.chartTitle}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  {days} ngày gần nhất theo giờ Việt Nam. Chọn ô ở dải trên để đổi chỉ số.
                </p>
              </div>
              <PeriodChart
                title={`${activeMetric.chartTitle}, ${days} ngày gần nhất`}
                current={chartWindow.current}
                previous={chartWindow.previous}
                formatValue={formatterOf(metric)}
              />
            </section>

            <div className="xl:col-span-4">
              <ActionQueue items={actionItems(props, stats)} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="xl:col-span-7">
              <OrderPipeline
                stages={pipelineStages(stats)}
                total={stats.totalOrders ?? 0}
                cancelled={stats.cancelledOrders ?? 0}
                avgConfirmHours={stats.avgConfirmHours ?? 0}
                avgDeliveryHours={stats.avgDeliveryHours ?? 0}
                emptyText="Shop chưa có đơn hàng nào."
                confirmLabel="Bạn xác nhận đơn sau"
                onSelectStage={(status) => onNavigateTab('orders', { status })}
              />
            </div>
            <div className="xl:col-span-5">
              <HealthPanel title="Chất lượng và giữ chân" metrics={healthMetrics(stats, days)} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <RankingList
              title="Sản phẩm bán chạy"
              caption="Theo số lượng bán 30 ngày gần nhất"
              rows={productRows(stats)}
              emptyText="Chưa có sản phẩm nào được mua trong 30 ngày."
            />
            <RankingList
              title="Danh mục dẫn đầu"
              caption="Theo doanh số 30 ngày gần nhất"
              rows={categoryRows(stats)}
              emptyText="Chưa có doanh số theo danh mục."
            />
            <RankingList
              title="Khách mua nhiều nhất"
              caption="Theo giá trị đơn 30 ngày gần nhất"
              rows={buyerRows(stats, onNavigateTab)}
              emptyText="Chưa có người mua nào trong 30 ngày."
            />
          </div>

          <CompositionPanel
            title="Cơ cấu gian hàng"
            groups={compositionGroups(stats, onNavigateTab)}
          />
        </>
      )}
    </div>
  )
}
