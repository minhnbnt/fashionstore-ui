import { useState } from 'react'

import {
  useGetCustomerOverview,
  useGetShopOverviewStats,
  useGetTopCustomers,
} from '@generated/endpoints/seller-statistics/seller-statistics'
import { ArrowClockwise, WarningCircle } from '@phosphor-icons/react'

import HealthPanel from '@/components/ui/dashboard/HealthPanel'
import KpiLedger from '@/components/ui/dashboard/KpiLedger'
import PeriodChart from '@/components/ui/dashboard/PeriodChart'
import { DashboardSkeleton } from '@/components/ui/Skeleton'
import { formatCompactVnd, formatPercent, safeRatio } from '@/lib/admin/adminStats'
import { takeData } from '@/lib/api/apiAdapters'
import { formatDateTime } from '@/lib/format'
import { customerAnalyticsData, topCustomerItems } from '@/lib/seller/sellerStatsAdapters'
import { shopPeriodWindow } from '@/lib/seller/shopOverview'
import {
  cn,
  PANEL_CLASS,
  secondaryButtonClass,
  segmentedItemClass,
  segmentedTrackClass,
} from '@/lib/ui/styles'

import type { HealthMetric } from '@/components/ui/dashboard/HealthPanel'
import type { KpiCell } from '@/components/ui/dashboard/KpiLedger'
import type { CustomerAnalyticsData, TopCustomerItem } from '@/types/seller'
import type { ShopOverviewStatsResponse } from '@generated/model/shopOverviewStatsResponse'

interface Props {
  shopId: string
}

const PERIODS = [7, 14, 30]

function formatCount(value: number): string {
  return value.toLocaleString('vi-VN')
}

function ledgerCells(
  customers: CustomerAnalyticsData,
  overview: ShopOverviewStatsResponse | undefined,
  days: number,
): KpiCell[] {
  const followers = shopPeriodWindow(overview, 'newFollowers', days)
  const buyers = overview?.activeBuyers ?? 0

  return [
    {
      metric: 'customers',
      label: 'Khách đã mua',
      value: formatCount(customers.totalCustomers),
      change: null,
      note: `${formatCount(buyers)} người mua trong 30 ngày gần nhất`,
    },
    {
      metric: 'retention',
      label: 'Tỷ lệ mua lại',
      value: formatPercent(customers.retentionRate),
      change: null,
      note: `${formatCount(customers.returningCustomers)} khách có từ 2 đơn trở lên`,
    },
    {
      metric: 'aov',
      label: 'Giá trị TB mỗi đơn',
      value: formatCompactVnd(customers.avgOrderValue),
      change: null,
      note: 'Bình quân trên từng khách, đơn chưa hủy',
    },
    {
      metric: 'followers',
      label: `Người theo dõi mới ${days} ngày`,
      value: formatCount(followers.currentTotal),
      change: followers.change,
    },
  ]
}

function loyaltyMetrics(
  customers: CustomerAnalyticsData,
  overview: ShopOverviewStatsResponse | undefined,
): HealthMetric[] {
  const activeBuyers = overview?.activeBuyers ?? 0
  const repeatBuyers = overview?.repeatBuyers ?? 0
  const recentRate = safeRatio(repeatBuyers, activeBuyers)

  let followerDetail = 'Chưa có thay đổi trong tháng này'
  if (customers.followerChange > 0) {
    followerDetail = `+${formatCount(customers.followerChange)} trong tháng này`
  }
  if (customers.followerChange < 0) {
    followerDetail = `${formatCount(customers.followerChange)} trong tháng này`
  }

  return [
    {
      label: 'Khách mua lại, từ trước tới nay',
      value: formatPercent(customers.retentionRate),
      detail: `${formatCount(customers.returningCustomers)} / ${formatCount(customers.totalCustomers)} khách`,
      ratio: customers.retentionRate,
    },
    {
      label: 'Khách mua lại trong 30 ngày',
      value: formatPercent(recentRate),
      detail: `${formatCount(repeatBuyers)} / ${formatCount(activeBuyers)} người mua`,
      ratio: recentRate,
    },
    {
      label: 'Mua một lần, chưa quay lại',
      value: formatCount(customers.newCustomers),
      detail: 'Nên chăm sóc qua tin nhắn để giữ chân',
    },
    {
      label: 'Người theo dõi shop',
      value: formatCount(overview?.totalFollowers ?? customers.totalFollowers),
      detail: followerDetail,
    },
  ]
}

function TopCustomersTable({ rows }: { rows: TopCustomerItem[] }) {
  return (
    <section aria-labelledby="top-customers-title" className={PANEL_CLASS}>
      <h2
        id="top-customers-title"
        className="font-extrabold tracking-tight text-[#17203a] dark:text-[#e2e8f0]"
      >
        Khách mua nhiều nhất
      </h2>
      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
        Top 10 theo tổng chi tiêu từ trước tới nay, chỉ tính đơn chưa hủy
      </p>

      {rows.length === 0 && (
        <p className="mt-4 rounded-2xl border border-dashed border-zinc-200 px-4 py-8 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
          Chưa có khách nào mua hàng.
        </p>
      )}

      {rows.length > 0 && (
        <div className="-mx-2 mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-100 text-xs text-zinc-500 dark:border-white/[0.06] dark:text-zinc-400">
                <th scope="col" className="w-10 px-2 pb-2 font-semibold">
                  #
                </th>
                <th scope="col" className="px-2 pb-2 font-semibold">
                  Khách hàng
                </th>
                <th scope="col" className="px-2 pb-2 text-right font-semibold">
                  Số đơn
                </th>
                <th scope="col" className="px-2 pb-2 text-right font-semibold">
                  Tổng chi tiêu
                </th>
                <th scope="col" className="px-2 pb-2 text-right font-semibold">
                  Đơn gần nhất
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
              {rows.map(function (customer, index) {
                let name = customer.buyerName
                if (name === '') {
                  name = 'Khách hàng'
                }
                return (
                  <tr key={customer.buyerId}>
                    <td className="px-2 py-2.5 font-semibold text-zinc-400 tabular-nums dark:text-zinc-500">
                      {index + 1}
                    </td>
                    <td className="px-2 py-2.5 font-semibold text-[#17203a] dark:text-[#e2e8f0]">
                      {name}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums">
                      {formatCount(customer.orderCount)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-semibold text-[#17203a] tabular-nums dark:text-[#e2e8f0]">
                      {formatCompactVnd(customer.totalSpent)}
                    </td>
                    <td className="px-2 py-2.5 text-right text-zinc-500 tabular-nums dark:text-zinc-400">
                      {formatDateTime(customer.lastOrderAt)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default function SellerStatsCustomersTab({ shopId }: Props) {
  const enabled = shopId !== ''
  const [days, setDays] = useState(30)

  const customersQuery = useGetCustomerOverview(shopId, { query: { enabled } })
  const overviewQuery = useGetShopOverviewStats(shopId, {
    query: { enabled, staleTime: 60_000 },
  })
  const topCustomersQuery = useGetTopCustomers(shopId, { limit: 10 }, { query: { enabled } })

  const queries = [customersQuery, overviewQuery, topCustomersQuery]
  let isFetching = false
  let hasError = false
  for (const query of queries) {
    isFetching = isFetching || query.isFetching
    hasError = hasError || query.isError
  }

  if (customersQuery.isPending && overviewQuery.isPending) {
    return <DashboardSkeleton />
  }

  let customers = customerAnalyticsData(null)
  if (customersQuery.data !== undefined) {
    customers = customerAnalyticsData(takeData(customersQuery.data))
  }
  let overview: ShopOverviewStatsResponse | undefined
  if (overviewQuery.isSuccess) {
    overview = takeData(overviewQuery.data)
  }
  let topCustomers: TopCustomerItem[] = []
  if (topCustomersQuery.data !== undefined) {
    topCustomers = topCustomerItems(takeData(topCustomersQuery.data))
  }

  const followerWindow = shopPeriodWindow(overview, 'newFollowers', days)

  let refreshIconClass = ''
  if (isFetching) {
    refreshIconClass = 'motion-safe:animate-spin'
  }

  return (
    <div className="space-y-5">
      <div
        className={cn(
          PANEL_CLASS,
          'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between',
        )}
      >
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold tracking-tight text-[#17203a] dark:text-[#e2e8f0]">
            Khách hàng
          </h2>
          <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
            Ai đang mua, bao nhiêu người quay lại, và shop có thêm người theo dõi không.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <fieldset className={cn(segmentedTrackClass(), 'm-0 min-w-0 border-0')}>
            <legend className="sr-only">Chọn kỳ xem người theo dõi</legend>
            {PERIODS.map(function (period) {
              return (
                <button
                  key={period}
                  type="button"
                  aria-pressed={period === days}
                  onClick={() => setDays(period)}
                  className={segmentedItemClass(period === days)}
                >
                  {period} ngày
                </button>
              )
            })}
          </fieldset>
          <button
            type="button"
            onClick={function () {
              for (const query of queries) {
                void query.refetch()
              }
            }}
            disabled={isFetching}
            className={cn(secondaryButtonClass(), 'cursor-pointer')}
          >
            <ArrowClockwise size={16} weight="bold" className={refreshIconClass} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {hasError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
        >
          <WarningCircle size={16} weight="bold" className="shrink-0" aria-hidden="true" />
          <span>Không tải được một phần số liệu khách hàng. Bấm Làm mới để thử lại.</span>
        </div>
      )}

      <KpiLedger
        cells={ledgerCells(customers, overview, days)}
        label="Chỉ số khách hàng của shop"
        baseline={`so với ${days} ngày trước đó`}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section
          aria-labelledby="follower-trend-title"
          className={cn(PANEL_CLASS, 'xl:col-span-8')}
        >
          <div className="mb-4">
            <h2
              id="follower-trend-title"
              className="font-extrabold tracking-tight text-[#17203a] dark:text-[#e2e8f0]"
            >
              Người theo dõi mới theo ngày
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              {days} ngày gần nhất theo giờ Việt Nam. Nét đứt là kỳ liền trước.
            </p>
          </div>
          <PeriodChart
            title={`Người theo dõi mới, ${days} ngày gần nhất`}
            current={followerWindow.current}
            previous={followerWindow.previous}
            formatValue={formatCount}
          />
        </section>

        <div className="xl:col-span-4">
          <HealthPanel title="Giữ chân khách" metrics={loyaltyMetrics(customers, overview)} />
        </div>
      </div>

      <TopCustomersTable rows={topCustomers} />
    </div>
  )
}
