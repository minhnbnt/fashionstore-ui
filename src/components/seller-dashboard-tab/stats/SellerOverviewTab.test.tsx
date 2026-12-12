import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'

import { useGetShopOverviewStats } from '@generated/endpoints/seller-statistics/seller-statistics'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import SellerOverviewTab from './SellerOverviewTab'

import type { ShopOverviewStatsResponse } from '@generated/model/shopOverviewStatsResponse'

vi.mock('@generated/endpoints/seller-statistics/seller-statistics', () => ({
  useGetShopOverviewStats: vi.fn(),
}))

/** 60 ngày: 30 ngày trước mỗi ngày 1 đơn 100k, 30 ngày gần nhất mỗi ngày 2 đơn 300k. */
function trend(): NonNullable<ShopOverviewStatsResponse['dailyTrend']> {
  const days = []
  for (let i = 0; i < 60; i++) {
    const date = new Date(Date.UTC(2026, 8, 29 + i)).toISOString().slice(0, 10)
    let orders = 1
    let orderValue = 100_000
    if (i >= 30) {
      orders = 2
      orderValue = 300_000
    }
    days.push({ date, orders, orderValue, visits: 50, newFollowers: 0 })
  }
  return days
}

const STATS: ShopOverviewStatsResponse = {
  totalOrders: 20,
  pendingOrders: 2,
  confirmedOrders: 1,
  shippingOrders: 3,
  deliveredOrders: 10,
  cancelledOrders: 4,
  grossMerchandiseValue: 8_000_000,
  avgConfirmHours: 1.5,
  avgDeliveryHours: 50,
  activeBuyers: 8,
  repeatBuyers: 2,
  totalReviews: 12,
  averageRating: 4.5,
  unrepliedReviews: 3,
  totalProducts: 10,
  activeProducts: 7,
  pendingProducts: 0,
  hiddenProducts: 2,
  bannedProducts: 1,
  inStockProducts: 4,
  lowStockProducts: 2,
  outOfStockProducts: 1,
  totalFollowers: 40,
  topProducts: [{ productId: 'p-1', name: 'Áo thun oversize', quantity: 6, revenue: 900_000 }],
  topCategories: [{ name: 'Áo', quantity: 6, revenue: 900_000 }],
  topBuyers: [{ buyerId: 'u-1', name: 'Nguyễn Lan', orders: 2, spent: 1_200_000 }],
  dailyTrend: trend(),
}

function render(): string {
  const queryClient = new QueryClient()
  return renderToString(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(
        MemoryRouter,
        null,
        createElement(SellerOverviewTab, {
          shopId: 'shop-1',
          shopName: 'nét lab',
          onNavigateTab: vi.fn(),
          pendingOrdersCount: 2,
          confirmedOrdersCount: 1,
          pendingReturnsCount: 1,
          lowStockCount: 3,
          unreadChatCount: 4,
          unansweredQnaCount: 0,
        }),
      ),
    ),
  )
}

describe('SellerOverviewTab', () => {
  beforeEach(() => {
    vi.mocked(useGetShopOverviewStats).mockReturnValue({
      isPending: false,
      isError: false,
      isSuccess: true,
      isFetching: false,
      data: { status: 200, data: STATS, headers: new Headers() },
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useGetShopOverviewStats>)
  })

  it('dải KPI so 30 ngày gần nhất với 30 ngày trước', () => {
    const html = render()

    expect(html).toContain('Doanh số')
    expect(html).toContain('9tr ₫')
    expect(html).toContain('200%')
    expect(html).toContain('Lượt truy cập')
    expect(html).toContain('Người theo dõi mới')
  })

  it('hiện hàng đợi việc, đơn theo trạng thái và chất lượng phục vụ của shop', () => {
    const html = render()

    expect(html).toContain('Việc cần xử lý')
    expect(html).toContain('Đánh giá chưa phản hồi')
    expect(html).toContain('Đơn hàng theo trạng thái')
    expect(html).toContain('Bạn xác nhận đơn sau')
    expect(html).toContain('Đánh giá đã phản hồi')
    expect(html).toContain('75%')
  })

  it('hiện bảng xếp hạng và cơ cấu gian hàng', () => {
    const html = render()

    expect(html).toContain('Áo thun oversize')
    expect(html).toContain('/product/p-1')
    expect(html).toContain('Nguyễn Lan')
    expect(html).toContain('Cơ cấu gian hàng')
    expect(html).toContain('Tồn kho hàng đang bán')
  })

  it('lỗi tải thì báo lỗi kèm nút thử lại', () => {
    vi.mocked(useGetShopOverviewStats).mockReturnValue({
      isPending: false,
      isError: true,
      isSuccess: false,
      isFetching: false,
      error: new Error('boom'),
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useGetShopOverviewStats>)

    const html = render()

    expect(html).toContain('Không tải được số liệu tổng quan')
    expect(html).toContain('Thử lại')
  })
})
