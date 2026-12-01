import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vite-plus/test'

import SellerStatsCustomersTab from './SellerStatsCustomersTab'

function ok<T>(data: T) {
  return {
    data: { status: 200, data, headers: new Headers() },
    isPending: false,
    isError: false,
    isFetching: false,
    isSuccess: true,
    refetch: () => undefined,
  }
}

/** 60 ngày: 30 ngày trước có 1 người theo dõi mới, 30 ngày gần nhất có 3. */
function followerTrend() {
  const days = []
  for (let i = 0; i < 60; i++) {
    const date = new Date(Date.UTC(2026, 9, 2 + i)).toISOString().slice(0, 10)
    let newFollowers = 0
    if (i === 5 || i === 40 || i === 50 || i === 59) {
      newFollowers = 1
    }
    days.push({ date, orders: 0, orderValue: 0, visits: 0, newFollowers })
  }
  return days
}

vi.mock('@generated/endpoints/seller-statistics/seller-statistics', () => ({
  useGetCustomerOverview: () =>
    ok({
      totalCustomers: 8,
      newCustomers: 6,
      returningCustomers: 2,
      retentionRate: 0.25,
      avgOrderValue: 450_000,
      totalFollowers: 40,
      followerChange: 3,
    }),
  useGetShopOverviewStats: () =>
    ok({ activeBuyers: 4, repeatBuyers: 1, totalFollowers: 40, dailyTrend: followerTrend() }),
  useGetTopCustomers: () =>
    ok([
      {
        buyerId: 'u-1',
        buyerName: 'Nguyễn Lan',
        totalSpent: 1_200_000,
        orderCount: 3,
        lastOrderAt: '2026-11-20T03:00:00Z',
      },
    ]),
}))

function render(): string {
  return renderToString(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(
        MemoryRouter,
        null,
        createElement(SellerStatsCustomersTab, { shopId: 'shop-1' }),
      ),
    ),
  )
}

describe('SellerStatsCustomersTab', () => {
  it('dải chỉ số khách hàng, người theo dõi mới so với kỳ trước', () => {
    const html = render()

    expect(html).toContain('Khách đã mua')
    expect(html).toContain('25%')
    expect(html).toContain('450k ₫')
    expect(html).toContain('Người theo dõi mới 30 ngày')
    expect(html).toContain('200%')
  })

  it('giữ chân khách và bảng khách mua nhiều nhất', () => {
    const html = render()

    expect(html).toContain('Khách mua lại trong 30 ngày')
    expect(html).toContain('+3 trong tháng này')
    expect(html).toContain('Nguyễn Lan')
    expect(html).toContain('1,2tr ₫')
  })
})
