import { MemoryRouter, Route, Routes } from 'react-router'

// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import VietQrPayment from './VietQrPayment'

import type { VietQrSessionResponse } from '@generated/model/vietQrSessionResponse'

const { sessionState, mockUseGetVietQrSession, mockNotifySuccess, mockRefetch } = vi.hoisted(
  () => ({
    sessionState: {
      value: null as VietQrSessionResponse | null,
      isLoading: false,
      isError: false,
    },
    mockUseGetVietQrSession: vi.fn(),
    mockNotifySuccess: vi.fn(),
    mockRefetch: vi.fn(),
  }),
)

vi.mock('@/lib/notifications', () => ({
  notify: {
    success: mockNotifySuccess,
    warning: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    fromError: vi.fn(),
  },
}))

vi.mock('@generated/endpoints/payments-vietqr/payments-vietqr', () => ({
  getGetVietQrSessionQueryKey: (txnRef: string) => [`/api/payments/vietqr/${txnRef}`],
  useGetVietQrSession: mockUseGetVietQrSession,
}))

function sampleSession(overrides: Partial<VietQrSessionResponse> = {}): VietQrSessionResponse {
  return {
    transactionId: 'tx-1',
    txnRef: 'NET9988776655',
    status: 'PENDING',
    amount: 748000,
    receivedAmount: 0,
    bankBin: '970422',
    bankCode: 'MB',
    bankName: 'Ngân hàng TMCP Quân Đội (MB Bank)',
    accountNumber: '0123456789',
    accountName: 'CONG TY TNHH THOI TRANG NET',
    qrImageUrl:
      'https://img.vietqr.io/image/970422-0123456789-compact2.png?amount=748000&addInfo=NET9988776655',
    expiresAt: '2026-11-26T12:15:00Z',
    sandboxMode: false,
    orders: [
      {
        orderId: 'o-1',
        orderCode: 'ORD-QR-01',
        shopId: 'shop-1',
        shopName: 'Shop Alpha',
        total: 748000,
        orderStatus: 'AWAITING_PAYMENT',
        paymentStatus: 'UNPAID',
      },
    ],
    ...overrides,
  }
}

function renderVietQrPayment(txnRef = 'NET9988776655') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/payment/qr/${txnRef}`]}>
        <Routes>
          <Route path="/payment/qr/:txnRef" element={<VietQrPayment />} />
          <Route path="/account/orders" element={<p>orders-page-target</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  sessionState.value = sampleSession()
  sessionState.isLoading = false
  sessionState.isError = false
  mockNotifySuccess.mockReset()
  mockRefetch.mockReset()
  mockUseGetVietQrSession.mockReset()
  mockUseGetVietQrSession.mockImplementation(() => {
    let data = undefined
    if (sessionState.value !== null) {
      data = { status: 200, data: sessionState.value }
    }
    return {
      data,
      isLoading: sessionState.isLoading,
      isError: sessionState.isError,
      refetch: mockRefetch,
    }
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('VietQrPayment (/payment/qr/:txnRef)', () => {
  it('hiển thị ảnh QR, thông tin tài khoản nhận tiền, số tiền, nội dung chuyển khoản và không hiển thị nút giả lập cho khách hàng', () => {
    sessionState.value = sampleSession({ sandboxMode: true })
    renderVietQrPayment()

    const qrImg = screen.getByRole('img', { name: 'Mã VietQR thanh toán' }) as HTMLImageElement
    expect(qrImg.src).toContain('img.vietqr.io')
    expect(screen.getByText('Ngân hàng TMCP Quân Đội (MB Bank)')).toBeTruthy()
    expect(screen.getByText('CONG TY TNHH THOI TRANG NET')).toBeTruthy()
    expect(screen.getByText('0123456789')).toBeTruthy()
    expect(screen.getAllByText('NET9988776655').length).toBeGreaterThan(0)
    expect(screen.getAllByText('748.000 ₫').length).toBeGreaterThan(0)
    expect(screen.getByText('ORD-QR-01')).toBeTruthy()
    expect(screen.getByText('Shop Alpha')).toBeTruthy()
    expect(screen.queryByText('Công cụ Demo Sandbox')).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Giả lập ngân hàng báo đã nhận đủ tiền' }),
    ).toBeNull()
  })

  it('hiển thị màn hình Thanh toán thành công! khi phiên chuyển sang trạng thái SUCCESS', () => {
    sessionState.value = sampleSession({
      status: 'SUCCESS',
      receivedAmount: 748000,
      paidAt: '2026-11-26T12:05:00Z',
    })

    renderVietQrPayment()

    expect(screen.getByText('Thanh toán thành công!')).toBeTruthy()
    expect(screen.getAllByText('748.000 ₫').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Xem đơn hàng của tôi' }).getAttribute('href')).toBe(
      '/account/orders',
    )
  })

  it('hiển thị cảnh báo chuyển thiếu tiền khi phiên ở trạng thái UNDERPAID', () => {
    sessionState.value = sampleSession({
      status: 'UNDERPAID',
      receivedAmount: 200000,
      refundStatus: 'PENDING',
      refundAmount: 200000,
    })

    const originalClipboard = navigator.clipboard
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    try {
      renderVietQrPayment()

      expect(screen.getByText(/Hệ thống ghi nhận bạn đã chuyển thiếu tiền/i)).toBeTruthy()
      expect(screen.getAllByText(/200\.000 ₫/).length).toBeGreaterThan(0)
      expect(screen.getAllByText(/Còn thiếu/i).length).toBeGreaterThanOrEqual(2)
      expect(screen.getAllByText(/548\.000 ₫/).length).toBeGreaterThanOrEqual(2)

      const transferLabel = screen.getByText('Số tiền còn thiếu cần chuyển')
      const copyButton = transferLabel.closest('div')?.parentElement?.querySelector('button')
      expect(copyButton).toBeTruthy()
      if (copyButton !== null && copyButton !== undefined) {
        fireEvent.click(copyButton)
      }
      expect(writeText).toHaveBeenCalledWith('548000')
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        value: originalClipboard,
        configurable: true,
      })
    }

    const firstCallArgs = mockUseGetVietQrSession.mock.calls[0] as unknown[] | undefined
    const optionsArg = firstCallArgs?.[1] as
      | {
          query?: {
            refetchInterval?: (query: {
              state: { data?: { status: number; data: VietQrSessionResponse } }
            }) => number | false
          }
        }
      | undefined
    const interval = optionsArg?.query?.refetchInterval?.({
      state: { data: { status: 200, data: sessionState.value } },
    })
    expect(interval).toBe(3000)
  })

  it('dùng remainingAmount từ backend sau khi đã hoàn tiền và không hiện mã enum thô REFUND_PENDING', () => {
    sessionState.value = sampleSession({
      status: 'UNDERPAID',
      amount: 100000,
      receivedAmount: 40000,
      refundStatus: 'REFUNDED',
      refundAmount: 0,
      refundedAmount: 40000,
      remainingAmount: 100000,
    })

    renderVietQrPayment()

    expect(screen.getByText(/Đã hoàn về ví/i)).toBeTruthy()
    expect(screen.getAllByText(/100\.000 ₫/).length).toBeGreaterThanOrEqual(2)
    expect(screen.queryByText(/REFUND_PENDING/)).toBeNull()
    expect(screen.getByRole('link', { name: /Ví của tôi/i }).getAttribute('href')).toBe(
      '/account/wallet',
    )
  })
  it('đếm ngược expiresAt và tự hiển thị cảnh báo hết hạn + refetch ngay khi chạm 0 mà không cần reload', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-26T12:14:55Z'))
    sessionState.value = sampleSession({
      status: 'PENDING',
      expiresAt: '2026-11-26T12:15:00Z',
    })

    renderVietQrPayment()

    expect(screen.getByText('00:05')).toBeTruthy()
    expect(screen.queryByText(/Phiên thanh toán đã hết hạn/i)).toBeNull()

    act(() => {
      vi.advanceTimersByTime(5000)
    })

    expect(screen.getByText(/Phiên thanh toán đã hết hạn/i)).toBeTruthy()
    expect(mockRefetch).toHaveBeenCalledTimes(1)
  })

})
