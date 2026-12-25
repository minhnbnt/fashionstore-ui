// @vitest-environment happy-dom
import { createElement } from 'react'
import type { ReactNode } from 'react'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { useCheckoutPreview } from './useCheckoutPreview'

const { mockPreviewCheckout } = vi.hoisted(() => ({
  mockPreviewCheckout: vi.fn(),
}))

vi.mock('@generated/endpoints/cart/cart', () => ({
  getViewQueryKey: () => ['/api/cart'],
  previewCheckout: mockPreviewCheckout,
}))

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return createElement(QueryClientProvider, { client }, children)
}

beforeEach(() => {
  mockPreviewCheckout.mockReset()
  mockPreviewCheckout.mockResolvedValue({
    status: 200,
    data: { shops: [] },
    headers: new Headers(),
  })
})

describe('useCheckoutPreview', () => {
  it('chọn voucher sàn ở một shop gửi adminVouchers vào preview', async () => {
    renderHook(
      () => useCheckoutPreview(['v-1'], true, undefined, { ' shop-1 ': ' SALE10 ', 'shop-2': ' ' }),
      { wrapper },
    )

    await waitFor(() => {
      expect(mockPreviewCheckout).toHaveBeenCalledTimes(1)
    })
    expect(mockPreviewCheckout.mock.calls[0]?.[0]).toEqual({
      variantIds: ['v-1'],
      adminVouchers: { 'shop-1': 'SALE10' },
    })
  })

  it('gửi cả shopVouchers và adminVouchers khi có cả hai', async () => {
    renderHook(() => useCheckoutPreview([], true, { 'shop-1': 'SHOP5' }, { 'shop-1': 'SALE10' }), {
      wrapper,
    })

    await waitFor(() => {
      expect(mockPreviewCheckout).toHaveBeenCalledTimes(1)
    })
    expect(mockPreviewCheckout.mock.calls[0]?.[0]).toEqual({
      variantIds: [],
      shopVouchers: { 'shop-1': 'SHOP5' },
      adminVouchers: { 'shop-1': 'SALE10' },
    })
  })

  it('không gửi adminVouchers khi không chọn mã', async () => {
    renderHook(() => useCheckoutPreview(['v-1'], true, undefined, {}), { wrapper })

    await waitFor(() => {
      expect(mockPreviewCheckout).toHaveBeenCalledTimes(1)
    })
    expect(mockPreviewCheckout.mock.calls[0]?.[0]).toEqual({ variantIds: ['v-1'] })
  })
})
