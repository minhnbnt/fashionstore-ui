import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vite-plus/test'

import SellerStatsProductsTab from './SellerStatsProductsTab'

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

function product(id: string, name: string, extra: Record<string, number>) {
  return {
    productId: id,
    productName: name,
    defaultImageUrl: null,
    totalSold: 0,
    totalRevenue: 0,
    viewCount: 0,
    conversionRate: 0,
    currentStock: 0,
    ...extra,
  }
}

vi.mock('@generated/endpoints/seller-statistics/seller-statistics', () => ({
  useGetShopOverviewStats: () => ok({ totalProducts: 12, activeProducts: 9, hiddenProducts: 2 }),
  useGetTopSellingProducts: () =>
    ok([
      product('p-1', 'Áo thun oversize', {
        totalSold: 6,
        totalRevenue: 900_000,
        viewCount: 120,
        conversionRate: 0.05,
        currentStock: 0,
      }),
    ]),
  useGetLowConversionProducts: () =>
    ok([
      product('p-2', 'Quần ống suông', { viewCount: 300, totalSold: 1, conversionRate: 0.0033 }),
    ]),
  useGetOutOfStockProducts: () => ok([product('p-1', 'Áo thun oversize', { totalSold: 6 })]),
  useGetSlowMovingProducts: () => ok([product('p-3', 'Chân váy chữ A', { currentStock: 14 })]),
}))

function render(): string {
  return renderToString(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(
        MemoryRouter,
        null,
        createElement(SellerStatsProductsTab, { shopId: 'shop-1', onNavigateTab: vi.fn() }),
      ),
    ),
  )
}

describe('SellerStatsProductsTab', () => {
  it('dải tình trạng sản phẩm dùng số liệu của shop', () => {
    const html = render()

    expect(html).toContain('Đang bán')
    expect(html).toContain('Trên 12 sản phẩm, 2 đang ẩn')
    expect(html).toContain('Tồn lâu không bán')
    expect(html).toContain('Xem nhiều mua ít')
  })

  it('bảng bán chạy có link tới trang sản phẩm và tỷ lệ chuyển đổi', () => {
    const html = render()

    expect(html).toContain('/product/p-1')
    expect(html).toContain('900k ₫')
    expect(html).toContain('5%')
  })

  it('ba danh sách cần xử lý kèm nút vào kho', () => {
    const html = render()

    expect(html).toContain('Quần ống suông')
    expect(html).toContain('14 tồn')
    expect(html).toContain('Kho hàng')
  })
})
