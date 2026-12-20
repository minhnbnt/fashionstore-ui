// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import CancelOrderDialog from './CancelOrderDialog'

import type { AdminOrderResponse } from '@generated/model/adminOrderResponse'

vi.mock('@generated/endpoints/admin-orders/admin-orders', () => ({
  useAdminCancelOrder: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null,
  })),
}))

function orderWith(paymentStatus: AdminOrderResponse['paymentStatus']): AdminOrderResponse {
  return {
    id: 'ord-1',
    code: 'ORD-1',
    shopName: 'Atelier Saigon',
    buyerEmail: 'buyer@net.vn',
    total: 87000,
    paymentStatus,
  } as AdminOrderResponse
}

describe('CancelOrderDialog', function () {
  afterEach(function () {
    cleanup()
  })

  it('cảnh báo phải hoàn tiền khi hủy đơn người mua đã thanh toán', function () {
    render(<CancelOrderDialog order={orderWith('PAID')} onClose={vi.fn()} onDone={vi.fn()} />)

    const note = screen.getByRole('note')
    expect(note.textContent).toContain('Chờ hoàn tiền')
    expect(note.textContent).toContain('87.000')
  })

  it('không cảnh báo hoàn tiền với đơn chưa thanh toán', function () {
    render(<CancelOrderDialog order={orderWith('UNPAID')} onClose={vi.fn()} onDone={vi.fn()} />)

    expect(screen.queryByRole('note')).toBeNull()
  })
})
