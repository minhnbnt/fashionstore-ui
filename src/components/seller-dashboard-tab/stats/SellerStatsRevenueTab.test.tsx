import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'

import {
  useGetOrderStatusSummary,
  useGetRevenueByCategory,
  useGetRevenueDetail,
} from '@generated/endpoints/seller-statistics/seller-statistics'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import SellerStatsRevenueTab from './SellerStatsRevenueTab'

vi.mock('@generated/endpoints/seller-statistics/seller-statistics', () => ({
  exportRevenueReport: vi.fn(),
  useGetRevenueDetail: vi.fn(),
  useGetOrderStatusSummary: vi.fn(),
  useGetRevenueByCategory: vi.fn(),
}))

function ok<T>(data: T) {
  return {
    data: { status: 200, data, headers: new Headers() },
    isPending: false,
    isError: false,
    isFetching: false,
    isSuccess: true,
    refetch: vi.fn(),
  }
}

const CURRENT_SUMMARY = {
  completedOrders: 3,
  completedValue: 1_200_000,
  cancelledOrders: 1,
  cancelledValue: 200_000,
  returnedOrders: 1,
  returnedValue: 100_000,
}

const EMPTY_SUMMARY = {
  completedOrders: 0,
  completedValue: 0,
  cancelledOrders: 0,
  cancelledValue: 0,
  returnedOrders: 0,
  returnedValue: 0,
}

function render(): string {
  return renderToString(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(MemoryRouter, null, createElement(SellerStatsRevenueTab, { shopId: 'shop-1' })),
    ),
  )
}

describe('SellerStatsRevenueTab', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 30, 10, 0, 0))

    vi.mocked(useGetRevenueDetail).mockReturnValue(
      ok({
        period: 'day',
        points: [
          { label: '2026-10-15', revenue: 300_000, orders: 3 },
          { label: '2026-11-10', revenue: 900_000, orders: 3 },
          { label: '2026-11-20', revenue: 300_000, orders: 1 },
        ],
      }) as unknown as ReturnType<typeof useGetRevenueDetail>,
    )
    vi.mocked(useGetOrderStatusSummary).mockImplementation(function (_shopId, params) {
      if (params?.from === '2026-11-01') {
        return ok(CURRENT_SUMMARY) as unknown as ReturnType<typeof useGetOrderStatusSummary>
      }
      return ok(EMPTY_SUMMARY) as unknown as ReturnType<typeof useGetOrderStatusSummary>
    })
    vi.mocked(useGetRevenueByCategory).mockReturnValue(
      ok([
        { categoryId: 'c-1', categoryName: 'Váy & Đầm', revenue: 900_000, quantity: 3 },
      ]) as unknown as ReturnType<typeof useGetRevenueByCategory>,
    )
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('mặc định 30 ngày, lấy thêm 30 ngày liền trước để so sánh', () => {
    render()

    expect(useGetRevenueDetail).toHaveBeenCalledWith(
      'shop-1',
      { period: 'day', from: '2026-10-02', to: '2026-11-30' },
      expect.anything(),
    )
    expect(useGetRevenueByCategory).toHaveBeenCalledWith(
      'shop-1',
      { from: '2026-11-01', to: '2026-11-30' },
      expect.anything(),
    )
  })

  it('dải chỉ số so với kỳ trước, có ô hủy và hoàn tiền', () => {
    const html = render()

    expect(html).toContain('1,2tr ₫')
    expect(html).toContain('300%')
    expect(html).toContain('Giá trị TB mỗi đơn')
    expect(html).toContain('Hủy và hoàn tiền')
    expect(html).toContain('300k ₫')
    expect(html).toContain('01/11/2026 – 30/11/2026, 30 ngày')
  })

  it('kết quả đơn trong kỳ và doanh thu theo danh mục', () => {
    const html = render()

    expect(html).toContain('Kết quả đơn đặt trong kỳ')
    expect(html).toContain('75%')
    expect(html).toContain('Váy &amp; Đầm')
  })

  it('không còn số liệu tự đặt: lợi nhuận ước tính và phương thức thanh toán', () => {
    const html = render()

    expect(html).not.toContain('Lợi nhuận ước tính')
    expect(html).not.toContain('phương thức thanh toán')
  })
})
