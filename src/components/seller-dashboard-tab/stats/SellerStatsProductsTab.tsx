import { Link } from 'react-router'

import {
  useGetLowConversionProducts,
  useGetOutOfStockProducts,
  useGetShopOverviewStats,
  useGetSlowMovingProducts,
  useGetTopSellingProducts,
} from '@generated/endpoints/seller-statistics/seller-statistics'
import { ArrowClockwise, Package, WarningCircle } from '@phosphor-icons/react'

import KpiLedger from '@/components/ui/dashboard/KpiLedger'
import { DashboardSkeleton } from '@/components/ui/Skeleton'
import { formatCompactVnd, formatPercent } from '@/lib/admin/adminStats'
import { PLACEHOLDER_IMAGE, takeData, urlOrPlaceholder } from '@/lib/api/apiAdapters'
import { productAnalyticsItems } from '@/lib/seller/sellerStatsAdapters'
import { cn, FOCUS_RING_CLASS, PANEL_CLASS, secondaryButtonClass } from '@/lib/ui/styles'

import type { KpiCell } from '@/components/ui/dashboard/KpiLedger'
import type { ProductAnalyticsItem } from '@/types/seller'
import type { ShopOverviewStatsResponse } from '@generated/model/shopOverviewStatsResponse'

interface Props {
  shopId: string
  onNavigateTab?: (tabId: string, params?: Record<string, string>) => void
}

/** Lấy nhiều hơn số dòng hiển thị để đếm được tổng (backend giới hạn 50). */
const COUNT_LIMIT = 50

const LIST_ROWS = 6

function formatCount(value: number): string {
  return value.toLocaleString('vi-VN')
}

/** Số đếm từ danh sách đã giới hạn: chạm giới hạn thì ghi "50+". */
function cappedCount(count: number): string {
  if (count >= COUNT_LIMIT) {
    return `${COUNT_LIMIT}+`
  }
  return formatCount(count)
}

function imageOf(item: ProductAnalyticsItem): string {
  if (item.imageUrl === null || item.imageUrl === '') {
    return PLACEHOLDER_IMAGE
  }
  return urlOrPlaceholder(item.imageUrl)
}

function handleImageError(event: React.SyntheticEvent<HTMLImageElement>) {
  const target = event.currentTarget
  if (target.src !== PLACEHOLDER_IMAGE) {
    target.src = PLACEHOLDER_IMAGE
  }
}

function ProductThumb({ item }: { item: ProductAnalyticsItem }) {
  return (
    <img
      src={imageOf(item)}
      alt=""
      onError={handleImageError}
      className="h-10 w-10 shrink-0 rounded-xl object-cover"
    />
  )
}

function ProductName({ item }: { item: ProductAnalyticsItem }) {
  return (
    <Link
      to={`/product/${item.productId}`}
      className={cn(
        'line-clamp-2 rounded font-semibold text-[#17203a] hover:text-blue-700 dark:text-[#e2e8f0] dark:hover:text-sky-300',
        FOCUS_RING_CLASS,
      )}
    >
      {item.productName}
    </Link>
  )
}

/** Danh sách ngắn trong panel: ảnh + tên + một số đo chính bên phải + dòng phụ. */
function ProductListPanel(props: {
  title: string
  caption: string
  items: ProductAnalyticsItem[]
  emptyText: string
  metric: (item: ProductAnalyticsItem) => { value: string; detail: string }
  action?: React.ReactNode
}) {
  return (
    <section className={cn(PANEL_CLASS, 'flex flex-col')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-extrabold tracking-tight text-[#17203a] dark:text-[#e2e8f0]">
            {props.title}
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{props.caption}</p>
        </div>
        {props.action}
      </div>

      {props.items.length === 0 && (
        <p className="mt-4 flex flex-1 items-center justify-center rounded-2xl border border-dashed border-zinc-200 px-4 py-8 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
          {props.emptyText}
        </p>
      )}

      {props.items.length > 0 && (
        <ul className="mt-3 divide-y divide-zinc-100 dark:divide-white/[0.06]">
          {props.items.slice(0, LIST_ROWS).map(function (item) {
            const metric = props.metric(item)
            return (
              <li key={item.productId} className="flex items-center gap-3 py-2.5 text-sm">
                <ProductThumb item={item} />
                <span className="min-w-0 flex-1">
                  <ProductName item={item} />
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-semibold text-[#17203a] tabular-nums dark:text-[#e2e8f0]">
                    {metric.value}
                  </span>
                  <span className="block text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                    {metric.detail}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function ledgerCells(
  overview: ShopOverviewStatsResponse | undefined,
  outOfStock: number,
  slowMoving: number,
  lowConversion: number,
): KpiCell[] {
  return [
    {
      metric: 'active',
      label: 'Đang bán',
      value: formatCount(overview?.activeProducts ?? 0),
      change: null,
      note: `Trên ${formatCount(overview?.totalProducts ?? 0)} sản phẩm, ${formatCount(overview?.hiddenProducts ?? 0)} đang ẩn`,
    },
    {
      metric: 'outOfStock',
      label: 'Hết hàng',
      value: formatCount(outOfStock),
      change: null,
      note: 'Khách không đặt được, cần nhập thêm',
    },
    {
      metric: 'slow',
      label: 'Tồn lâu không bán',
      value: cappedCount(slowMoving),
      change: null,
      note: 'Còn hàng nhưng 30 ngày chưa có đơn',
    },
    {
      metric: 'lowConversion',
      label: 'Xem nhiều mua ít',
      value: cappedCount(lowConversion),
      change: null,
      note: 'Nên xem lại giá, ảnh hoặc mô tả',
    },
  ]
}

export default function SellerStatsProductsTab({ shopId, onNavigateTab }: Props) {
  const enabled = shopId !== ''
  const overviewQuery = useGetShopOverviewStats(shopId, {
    query: { enabled, staleTime: 60_000 },
  })
  const topSellingQuery = useGetTopSellingProducts(shopId, { limit: 10 }, { query: { enabled } })
  const lowConversionQuery = useGetLowConversionProducts(
    shopId,
    { limit: COUNT_LIMIT },
    { query: { enabled } },
  )
  const outOfStockQuery = useGetOutOfStockProducts(shopId, { query: { enabled } })
  const slowMovingQuery = useGetSlowMovingProducts(
    shopId,
    { limit: COUNT_LIMIT },
    { query: { enabled } },
  )

  const queries = [
    overviewQuery,
    topSellingQuery,
    lowConversionQuery,
    outOfStockQuery,
    slowMovingQuery,
  ]
  let isFetching = false
  let hasError = false
  for (const query of queries) {
    isFetching = isFetching || query.isFetching
    hasError = hasError || query.isError
  }

  if (topSellingQuery.isPending && overviewQuery.isPending) {
    return <DashboardSkeleton />
  }

  let overview: ShopOverviewStatsResponse | undefined
  if (overviewQuery.isSuccess) {
    overview = takeData(overviewQuery.data)
  }
  let topSelling: ProductAnalyticsItem[] = []
  if (topSellingQuery.data !== undefined) {
    topSelling = productAnalyticsItems(takeData(topSellingQuery.data))
  }
  let lowConversion: ProductAnalyticsItem[] = []
  if (lowConversionQuery.data !== undefined) {
    lowConversion = productAnalyticsItems(takeData(lowConversionQuery.data))
  }
  let outOfStock: ProductAnalyticsItem[] = []
  if (outOfStockQuery.data !== undefined) {
    outOfStock = productAnalyticsItems(takeData(outOfStockQuery.data))
  }
  let slowMoving: ProductAnalyticsItem[] = []
  if (slowMovingQuery.data !== undefined) {
    slowMoving = productAnalyticsItems(takeData(slowMovingQuery.data))
  }

  let refreshIconClass = ''
  if (isFetching) {
    refreshIconClass = 'motion-safe:animate-spin'
  }

  let inventoryAction: React.ReactNode = null
  if (onNavigateTab !== undefined) {
    inventoryAction = (
      <button
        type="button"
        onClick={() => onNavigateTab('inventory', { filter: 'low_stock' })}
        className={cn(secondaryButtonClass(), 'shrink-0 cursor-pointer px-3 py-1.5 text-xs')}
      >
        <Package size={14} weight="bold" aria-hidden="true" />
        Kho hàng
      </button>
    )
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
            Sản phẩm
          </h2>
          <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
            Món nào đang bán tốt, món nào cần sửa nội dung, món nào cần nhập hay xả hàng.
          </p>
        </div>
        <button
          type="button"
          onClick={function () {
            for (const query of queries) {
              void query.refetch()
            }
          }}
          disabled={isFetching}
          className={cn(secondaryButtonClass(), 'shrink-0 cursor-pointer')}
        >
          <ArrowClockwise size={16} weight="bold" className={refreshIconClass} />
          <span>Làm mới</span>
        </button>
      </div>

      {hasError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
        >
          <WarningCircle size={16} weight="bold" className="shrink-0" aria-hidden="true" />
          <span>Không tải được một phần số liệu sản phẩm. Bấm Làm mới để thử lại.</span>
        </div>
      )}

      <KpiLedger
        cells={ledgerCells(overview, outOfStock.length, slowMoving.length, lowConversion.length)}
        label="Tình trạng sản phẩm của shop"
      />

      <section aria-labelledby="top-selling-title" className={PANEL_CLASS}>
        <h2
          id="top-selling-title"
          className="font-extrabold tracking-tight text-[#17203a] dark:text-[#e2e8f0]"
        >
          Sản phẩm bán chạy
        </h2>
        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          Top 10 theo doanh thu từ trước tới nay, chỉ tính đơn chưa hủy
        </p>

        {topSelling.length === 0 && (
          <p className="mt-4 rounded-2xl border border-dashed border-zinc-200 px-4 py-8 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
            Chưa có sản phẩm nào được mua.
          </p>
        )}

        {topSelling.length > 0 && (
          <div className="-mx-2 mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-100 text-xs text-zinc-500 dark:border-white/[0.06] dark:text-zinc-400">
                  <th scope="col" className="w-10 px-2 pb-2 font-semibold">
                    #
                  </th>
                  <th scope="col" className="px-2 pb-2 font-semibold">
                    Sản phẩm
                  </th>
                  <th scope="col" className="px-2 pb-2 text-right font-semibold">
                    Đã bán
                  </th>
                  <th scope="col" className="px-2 pb-2 text-right font-semibold">
                    Doanh thu
                  </th>
                  <th scope="col" className="px-2 pb-2 text-right font-semibold">
                    Lượt xem
                  </th>
                  <th scope="col" className="px-2 pb-2 text-right font-semibold">
                    Chuyển đổi
                  </th>
                  <th scope="col" className="px-2 pb-2 text-right font-semibold">
                    Tồn kho
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                {topSelling.map(function (item, index) {
                  let stockClass = 'text-[#17203a] dark:text-[#e2e8f0]'
                  if (item.currentStock === 0) {
                    stockClass = 'font-bold text-rose-700 dark:text-rose-300'
                  }
                  return (
                    <tr key={item.productId}>
                      <td className="px-2 py-2.5 font-semibold text-zinc-400 tabular-nums dark:text-zinc-500">
                        {index + 1}
                      </td>
                      <td className="px-2 py-2.5">
                        <span className="flex items-center gap-3">
                          <ProductThumb item={item} />
                          <ProductName item={item} />
                        </span>
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums">
                        {formatCount(item.totalSold)}
                      </td>
                      <td className="px-2 py-2.5 text-right font-semibold text-[#17203a] tabular-nums dark:text-[#e2e8f0]">
                        {formatCompactVnd(item.totalRevenue)}
                      </td>
                      <td className="px-2 py-2.5 text-right text-zinc-500 tabular-nums dark:text-zinc-400">
                        {formatCount(item.viewCount)}
                      </td>
                      <td className="px-2 py-2.5 text-right text-zinc-500 tabular-nums dark:text-zinc-400">
                        {formatPercent(item.conversionRate)}
                      </td>
                      <td className={cn('px-2 py-2.5 text-right tabular-nums', stockClass)}>
                        {formatCount(item.currentStock)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <ProductListPanel
          title="Xem nhiều mua ít"
          caption="Lượt xem cao nhưng ít đơn, xếp theo tỷ lệ chuyển đổi thấp"
          items={lowConversion}
          emptyText="Không có sản phẩm nào chuyển đổi bất thường."
          metric={(item) => ({
            value: formatPercent(item.conversionRate),
            detail: `${formatCount(item.totalSold)} bán / ${formatCount(item.viewCount)} xem`,
          })}
        />
        <ProductListPanel
          title="Tồn lâu không bán"
          caption="Còn hàng nhưng 30 ngày chưa có đơn, cân nhắc giảm giá"
          items={slowMoving}
          emptyText="Không có sản phẩm nào bị ứ hàng."
          metric={(item) => ({
            value: `${formatCount(item.currentStock)} tồn`,
            detail: `${formatCount(item.viewCount)} lượt xem`,
          })}
        />
        <ProductListPanel
          title="Hết hàng"
          caption="Khách đang không đặt được các món này"
          items={outOfStock}
          emptyText="Không có sản phẩm nào hết hàng."
          metric={(item) => ({
            value: 'Tồn 0',
            detail: `Đã bán ${formatCount(item.totalSold)}`,
          })}
          action={inventoryAction}
        />
      </div>
    </div>
  )
}
