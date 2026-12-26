// @vitest-environment happy-dom
import { MemoryRouter } from 'react-router'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import AdminPayments from './AdminPayments'

const { mockNotifyWarning, mockNotifyPromise } = vi.hoisted(() => ({
  mockNotifyWarning: vi.fn(),
  mockNotifyPromise: vi.fn(
    (
      promise: Promise<unknown>,
      _messages: { loading: string; success: string; error: (err: unknown) => string },
      _options?: { id?: string },
    ) => promise,
  ),
}))

vi.mock('@generated/endpoints/admin-payments/admin-payments', () => ({
  getListPaymentGatewaysQueryKey: vi.fn(() => ['/api/admin/payment-gateways'] as const),
  getListPaymentTransactionsQueryKey: vi.fn(() => ['/api/admin/payments/transactions'] as const),
  getListAdminWithdrawalsQueryKey: vi.fn(() => ['/api/admin/payments/withdrawals'] as const),
  getListRefundRequestsQueryKey: vi.fn(() => ['/api/admin/payments/refund-requests'] as const),
  getListAdminBuyerWithdrawalsQueryKey: vi.fn(
    () => ['/api/admin/payments/buyer-withdrawals'] as const,
  ),
  useListPaymentGateways: vi.fn(),
  useUpdatePaymentGateway: vi.fn(),
  useListPaymentTransactions: vi.fn(),
  useMarkTransactionRefunded: vi.fn(),
  useListAdminWithdrawals: vi.fn(),
  useApproveWithdrawal: vi.fn(),
  useRejectWithdrawal: vi.fn(),
  useListRefundRequests: vi.fn(),
  useApproveRefundRequest: vi.fn(),
  useRejectRefundRequest: vi.fn(),
  useListAdminBuyerWithdrawals: vi.fn(),
  useApproveBuyerWithdrawal: vi.fn(),
  useRejectBuyerWithdrawal: vi.fn(),
}))

vi.mock('@generated/endpoints/banks/banks', () => ({
  getListBanksQueryKey: vi.fn(() => ['/api/public/banks'] as const),
  useListBanks: vi.fn(),
  useLookupAccount: vi.fn(),
}))

vi.mock('@generated/endpoints/admin-stats/admin-stats', () => ({
  getGetAdminStatsQueryKey: vi.fn(() => ['/api/admin/stats'] as const),
  useGetAdminStats: vi.fn(() => ({
    data: undefined,
    isSuccess: false,
    isPending: false,
    isError: false,
  })),
}))

vi.mock('@/hooks/useSession', () => ({
  useSessionQuery: vi.fn(() => ({
    data: {
      user: {
        id: 'admin-1',
        email: 'admin@net.vn',
        app_metadata: { role: 'admin' },
      },
    },
    isLoading: false,
  })),
}))

vi.mock('@/hooks/useAuthMutations', () => ({
  useSignOut: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
  })),
}))

vi.mock('@/components/NotificationBell', () => ({
  default: () => <div data-testid="notification-bell" />,
}))

vi.mock('@/lib/notifications', () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    warning: mockNotifyWarning,
    info: vi.fn(),
    loading: vi.fn(),
    fromError: vi.fn(),
    promise: mockNotifyPromise,
  },
  safeErrorMessage: vi.fn((_err: unknown, _endpoint?: string, fallback?: string) => {
    if (fallback !== undefined) {
      return fallback
    }
    return 'Đã xảy ra lỗi.'
  }),
}))

import {
  useApproveBuyerWithdrawal,
  useApproveRefundRequest,
  useApproveWithdrawal,
  useListAdminBuyerWithdrawals,
  useListAdminWithdrawals,
  useListPaymentGateways,
  useListPaymentTransactions,
  useListRefundRequests,
  useMarkTransactionRefunded,
  useRejectBuyerWithdrawal,
  useRejectRefundRequest,
  useRejectWithdrawal,
  useUpdatePaymentGateway,
} from '@generated/endpoints/admin-payments/admin-payments'
import { useListBanks, useLookupAccount } from '@generated/endpoints/banks/banks'

const MOCK_GATEWAYS = [
  {
    code: 'COD',
    name: 'Thanh toán khi nhận hàng (COD)',
    enabled: true,
    updatedAt: '2026-11-26T08:00:00Z',
  },
  {
    code: 'VIETQR',
    name: 'Chuyển khoản ngân hàng (VietQR)',
    enabled: true,
    bankBin: '970436',
    bankCode: 'VCB',
    bankName: 'Vietcombank',
    accountNumber: '0123456789',
    accountName: 'CONG TY TNHH NET',
    webhookSecretSet: true,
    sandboxMode: true,
    updatedAt: '2026-11-26T08:30:00Z',
  },
]

const MOCK_BANKS = [
  {
    id: 'bank-vcb',
    bin: '970436',
    code: 'VCB',
    shortName: 'Vietcombank',
    name: 'Ngân hàng TMCP Ngoại thương Việt Nam',
  },
  {
    id: 'bank-mb',
    bin: '970422',
    code: 'MB',
    shortName: 'MBBank',
    name: 'Ngân hàng TMCP Quân đội',
  },
]

const MOCK_TRANSACTIONS = [
  {
    id: 'tx-1',
    buyerId: 'buyer-1',
    buyerEmail: 'khach1@net.vn',
    provider: 'VIETQR',
    txnRef: 'NET261126ABCD',
    amount: 450000,
    receivedAmount: 450000,
    status: 'SUCCESS',
    bankCode: 'VCB',
    accountNumber: '0123456789',
    paidAt: '2026-11-26T09:05:00Z',
    refundStatus: 'NONE',
    refundAmount: 0,
    orders: [
      {
        orderId: 'ord-1',
        orderCode: 'DH-101',
        shopName: 'Atelier Saigon',
        total: 450000,
        orderStatus: 'PENDING',
        paymentStatus: 'PAID',
      },
    ],
    createdAt: '2026-11-26T09:00:00Z',
  },
  {
    id: 'tx-2',
    buyerId: 'buyer-2',
    buyerEmail: 'khach2@net.vn',
    provider: 'VIETQR',
    txnRef: 'NET261126RFND',
    amount: 600000,
    receivedAmount: 600000,
    status: 'SUCCESS',
    bankCode: 'VCB',
    accountNumber: '0123456789',
    paidAt: '2026-11-26T09:20:00Z',
    refundStatus: 'PENDING',
    refundAmount: 600000,
    refundReason: 'Đơn hàng #DH-102 bị hủy sau khi đã thanh toán',
    orders: [
      {
        orderId: 'ord-2',
        orderCode: 'DH-102',
        shopName: 'Maison Hanoi',
        total: 600000,
        orderStatus: 'CANCELLED',
        paymentStatus: 'REFUND_PENDING',
      },
    ],
    createdAt: '2026-11-26T09:15:00Z',
  },
  {
    id: 'tx-3',
    buyerId: 'buyer-3',
    buyerEmail: 'khach3@net.vn',
    provider: 'VIETQR',
    txnRef: 'NET261126PEND',
    amount: 500000,
    receivedAmount: 0,
    status: 'PENDING',
    bankCode: 'VCB',
    accountNumber: '0123456789',
    refundStatus: 'NONE',
    refundAmount: 0,
    orders: [
      {
        orderId: 'ord-3',
        orderCode: 'DH-103',
        shopName: 'Atelier Saigon',
        total: 500000,
        orderStatus: 'AWAITING_PAYMENT',
        paymentStatus: 'UNPAID',
      },
    ],
    createdAt: '2026-11-26T09:30:00Z',
  },
]

const MOCK_WITHDRAWALS = [
  {
    id: 'wd-1',
    shopId: 'shop-1',
    shopName: 'Atelier Saigon',
    amount: 2500000,
    bankName: 'Vietcombank',
    bankAccount: '9988776655',
    bankHolder: 'NGUYEN VAN A',
    status: 'REQUESTED',
    createdAt: '2026-11-26T10:00:00Z',
  },
  {
    id: 'wd-2',
    shopId: 'shop-2',
    shopName: 'Maison Hanoi',
    amount: 1200000,
    bankName: 'MBBank',
    bankAccount: '1122334455',
    bankHolder: 'TRAN THI B',
    status: 'COMPLETED',
    createdAt: '2026-11-25T15:00:00Z',
    processedAt: '2026-11-25T16:00:00Z',
  },
]

function renderPage(path = '/admin/payments') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <AdminPayments />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AdminPayments', () => {
  const updateGatewayMutateAsync = vi.fn()
  const lookupAccountMutateAsync = vi.fn()
  const markRefundedMutateAsync = vi.fn()
  const approveWithdrawalMutateAsync = vi.fn()
  const rejectWithdrawalMutateAsync = vi.fn()

  beforeEach(function () {
    vi.clearAllMocks()

    updateGatewayMutateAsync.mockResolvedValue({
      status: 200,
      data: MOCK_GATEWAYS[1],
    })
    lookupAccountMutateAsync.mockResolvedValue({
      status: 200,
      data: {
        bankCode: 'MB',
        accountNumber: '9999888877',
        accountName: 'CONG TY CP NET',
      },
    })
    markRefundedMutateAsync.mockResolvedValue({
      status: 200,
      data: {
        ...MOCK_TRANSACTIONS[1],
        refundStatus: 'REFUNDED',
      },
    })
    approveWithdrawalMutateAsync.mockResolvedValue({
      status: 200,
      data: {
        ...MOCK_WITHDRAWALS[0],
        status: 'COMPLETED',
      },
    })
    rejectWithdrawalMutateAsync.mockResolvedValue({
      status: 200,
      data: {
        ...MOCK_WITHDRAWALS[0],
        status: 'REJECTED',
      },
    })

    vi.mocked(useListPaymentGateways).mockReturnValue({
      data: {
        status: 200,
        data: MOCK_GATEWAYS,
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useListPaymentGateways>)

    vi.mocked(useListBanks).mockReturnValue({
      data: {
        status: 200,
        data: MOCK_BANKS,
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useListBanks>)

    vi.mocked(useLookupAccount).mockReturnValue({
      mutateAsync: lookupAccountMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useLookupAccount>)

    vi.mocked(useUpdatePaymentGateway).mockReturnValue({
      mutateAsync: updateGatewayMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdatePaymentGateway>)

    vi.mocked(useListPaymentTransactions).mockReturnValue({
      data: {
        status: 200,
        data: {
          items: MOCK_TRANSACTIONS,
          total: MOCK_TRANSACTIONS.length,
          page: 0,
          size: 15,
        },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useListPaymentTransactions>)

    vi.mocked(useMarkTransactionRefunded).mockReturnValue({
      mutateAsync: markRefundedMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useMarkTransactionRefunded>)

    vi.mocked(useListAdminWithdrawals).mockReturnValue({
      data: {
        status: 200,
        data: {
          items: MOCK_WITHDRAWALS,
          total: MOCK_WITHDRAWALS.length,
          page: 0,
          size: 15,
        },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useListAdminWithdrawals>)

    vi.mocked(useApproveWithdrawal).mockReturnValue({
      mutateAsync: approveWithdrawalMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useApproveWithdrawal>)

    vi.mocked(useRejectWithdrawal).mockReturnValue({
      mutateAsync: rejectWithdrawalMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useRejectWithdrawal>)

    vi.mocked(useListRefundRequests).mockReturnValue({
      data: {
        status: 200,
        data: { items: [], total: 0, page: 0, size: 15 },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useListRefundRequests>)

    vi.mocked(useApproveRefundRequest).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useApproveRefundRequest>)

    vi.mocked(useRejectRefundRequest).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useRejectRefundRequest>)

    vi.mocked(useListAdminBuyerWithdrawals).mockReturnValue({
      data: {
        status: 200,
        data: { items: [], total: 0, page: 0, size: 15 },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useListAdminBuyerWithdrawals>)

    vi.mocked(useApproveBuyerWithdrawal).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useApproveBuyerWithdrawal>)

    vi.mocked(useRejectBuyerWithdrawal).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useRejectBuyerWithdrawal>)
  })

  afterEach(function () {
    cleanup()
  })

  it('hiển thị cấu hình COD và VIETQR, gọi API danh sách ngân hàng + tra cứu chủ tài khoản Napas 24/7 và lưu cấu hình', async function () {
    renderPage()

    expect(screen.getByText('Thanh toán khi nhận hàng (COD)')).toBeTruthy()
    expect(screen.getByText('Chuyển khoản ngân hàng (VietQR)')).toBeTruthy()

    const bankTrigger = screen.getByLabelText(/Ngân hàng thụ hưởng/i)
    const accountNumberInput = screen.getByLabelText('Số tài khoản nhận tiền') as HTMLInputElement
    const accountNameInput = screen.getByLabelText('Tên chủ tài khoản') as HTMLInputElement
    const webhookSecretInput = screen.getByLabelText('Webhook Secret') as HTMLInputElement

    expect(accountNumberInput.value).toBe('0123456789')
    expect(accountNameInput.value).toBe('CONG TY TNHH NET')
    expect(webhookSecretInput.placeholder).toBe('Đã thiết lập — để trống nếu giữ nguyên')
    expect(screen.queryByRole('switch', { name: 'Chế độ Demo Sandbox' })).toBeNull()

    fireEvent.change(accountNumberInput, { target: { value: '9999888877' } })
    fireEvent.click(bankTrigger)
    fireEvent.click(screen.getByText('MBBank'))

    await waitFor(function () {
      expect(lookupAccountMutateAsync).toHaveBeenCalledWith({
        data: {
          bin: '970422',
          accountNumber: '9999888877',
        },
      })
    })

    await waitFor(function () {
      expect(accountNameInput.value).toBe('CONG TY CP NET')
    })
    expect(screen.getByText('Đã xác thực Napas 24/7')).toBeTruthy()

    fireEvent.change(webhookSecretInput, { target: { value: 'secret-2026' } })

    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình VietQR' }))

    await waitFor(function () {
      expect(updateGatewayMutateAsync).toHaveBeenCalledTimes(1)
    })

    expect(updateGatewayMutateAsync).toHaveBeenCalledWith({
      code: 'VIETQR',
      data: {
        enabled: true,
        bankBin: '970422',
        accountNumber: '9999888877',
        accountName: 'CONG TY CP NET',
        webhookSecret: 'secret-2026',
      },
    })
  })

  it('hiển thị danh sách giao dịch, hỗ trợ đánh dấu hoàn tiền và không có nút giả lập nhận tiền', async function () {
    renderPage()

    fireEvent.click(screen.getByRole('tab', { name: 'Hoàn tiền về ví & Giao dịch' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Giao dịch VietQR' }))

    expect(screen.getAllByText('NET261126ABCD').length).toBeGreaterThan(0)
    expect(screen.getAllByText('NET261126RFND').length).toBeGreaterThan(0)
    expect(screen.getAllByText('NET261126PEND').length).toBeGreaterThan(0)
    expect(
      screen.getAllByText('Đơn hàng #DH-102 bị hủy sau khi đã thanh toán').length,
    ).toBeGreaterThan(0)

    const needRefundBtn = screen.getByRole('button', { name: /Cần hoàn tiền/i })
    fireEvent.click(needRefundBtn)

    expect(useListPaymentTransactions).toHaveBeenLastCalledWith(
      expect.objectContaining({
        refundStatus: 'PENDING',
        page: 0,
      }),
    )

    const queueLinks = screen.getAllByRole('button', { name: 'Duyệt tại hàng đợi hoàn ví' })
    expect(queueLinks.length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Đánh dấu đã hoàn tiền' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Xác nhận nhận tiền' })).toBeNull()

    fireEvent.click(queueLinks[0])
    expect(
      screen.getByRole('tab', { name: 'Hàng đợi hoàn tiền về ví' }).getAttribute('aria-selected'),
    ).toBe('true')
  })

  it('hiển thị danh sách yêu cầu rút tiền của Shop và hỗ trợ Duyệt đã chuyển khoản hoặc Từ chối', async function () {
    renderPage()

    fireEvent.click(screen.getByRole('tab', { name: 'Yêu cầu rút tiền Shop' }))

    expect(screen.getAllByText('Atelier Saigon').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Maison Hanoi').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/9988776655/).length).toBeGreaterThan(0)

    const approveBtns = screen.getAllByRole('button', { name: 'Duyệt đã chuyển khoản' })
    expect(approveBtns.length).toBeGreaterThan(0)
    fireEvent.click(approveBtns[0])

    // Một click chỉ mở hộp xác nhận, chưa gọi API.
    expect(screen.getByRole('heading', { name: 'Duyệt lệnh rút tiền' })).toBeTruthy()
    expect(screen.getByText(/2\.500\.000.*9988776655.*NGUYEN VAN A/)).toBeTruthy()
    expect(approveWithdrawalMutateAsync).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Đã chuyển khoản, duyệt lệnh' }))

    await waitFor(function () {
      expect(approveWithdrawalMutateAsync).toHaveBeenCalledWith({ id: 'wd-1' })
    })
    await waitFor(function () {
      expect(screen.queryByRole('heading', { name: 'Duyệt lệnh rút tiền' })).toBeNull()
    })

    const rejectBtns = screen.getAllByRole('button', { name: 'Từ chối' })
    expect(rejectBtns.length).toBeGreaterThan(0)
    fireEvent.click(rejectBtns[0])

    expect(screen.getByRole('heading', { name: 'Từ chối lệnh rút tiền' })).toBeTruthy()
    expect(rejectWithdrawalMutateAsync).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Từ chối lệnh rút' }))

    await waitFor(function () {
      expect(rejectWithdrawalMutateAsync).toHaveBeenCalledWith({ id: 'wd-1' })
    })
  })

  it('hủy hộp xác nhận thì không duyệt lệnh rút tiền', function () {
    renderPage('/admin/payments?tab=withdrawals')

    fireEvent.click(screen.getAllByRole('button', { name: 'Duyệt đã chuyển khoản' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))

    expect(screen.queryByRole('heading', { name: 'Duyệt lệnh rút tiền' })).toBeNull()
    expect(approveWithdrawalMutateAsync).not.toHaveBeenCalled()
  })

  it('mở đúng tab theo tham số ?tab trên URL', function () {
    renderPage('/admin/payments?tab=withdrawals')

    expect(
      screen.getByRole('tab', { name: 'Yêu cầu rút tiền Shop' }).getAttribute('aria-selected'),
    ).toBe('true')
    expect(screen.getAllByText('Atelier Saigon').length).toBeGreaterThan(0)
  })

  it('bấm tab "Rút tiền Khách hàng" thì ở lại tab đó, không bật về tab đầu tiên', async function () {
    renderPage()

    fireEvent.click(screen.getByRole('tab', { name: 'Rút tiền Khách hàng' }))

    const buyerTab = screen.getByRole('tab', { name: 'Rút tiền Khách hàng' })
    expect(buyerTab.getAttribute('aria-selected')).toBe('true')
    await waitFor(function () {
      expect(screen.getByText('Yêu cầu rút tiền của Khách hàng')).toBeTruthy()
    })
    expect(screen.queryByRole('heading', { name: 'Cổng thanh toán' })).toBeNull()
  })

  it('không hiện nhãn sandbox và nút giả lập kể cả khi cổng VietQR còn sandboxMode', function () {
    renderPage()

    expect(screen.queryByText('Chế độ sandbox')).toBeNull()

    fireEvent.click(screen.getByRole('tab', { name: 'Hoàn tiền về ví & Giao dịch' }))
    expect(screen.queryByRole('button', { name: 'Giả lập nhận tiền' })).toBeNull()
  })

  it('chỉ gọi API tìm giao dịch sau khi admin ngừng gõ', async function () {
    renderPage('/admin/payments?tab=transactions')

    // Ô tìm kiếm nằm trong sub-tab Giao dịch VietQR.
    fireEvent.click(screen.getByRole('tab', { name: 'Giao dịch VietQR' }))

    fireEvent.change(screen.getByLabelText('Tìm kiếm giao dịch'), {
      target: { value: 'NET261126' },
    })

    expect(useListPaymentTransactions).not.toHaveBeenLastCalledWith(
      expect.objectContaining({ q: 'NET261126' }),
    )
    await waitFor(function () {
      expect(useListPaymentTransactions).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: 'NET261126' }),
      )
    })
  })

  it('tách riêng nhãn Chờ hoàn và Đã hoàn khi giao dịch có cả refundAmount và refundedAmount', function () {
    const partialRefundTx = {
      ...MOCK_TRANSACTIONS[1],
      id: 'tx-partial',
      txnRef: 'NET261126PART',
      refundStatus: 'PENDING',
      refundAmount: 30000,
      refundedAmount: 40000,
    }
    vi.mocked(useListPaymentTransactions).mockReturnValue({
      data: {
        status: 200,
        data: {
          items: [partialRefundTx],
          total: 1,
          page: 0,
          size: 15,
        },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useListPaymentTransactions>)

    renderPage('/admin/payments?tab=transactions')
    fireEvent.click(screen.getByRole('tab', { name: 'Giao dịch VietQR' }))

    expect(screen.getByText(/Chờ hoàn:\s*30\.000\s*₫/)).toBeTruthy()
    expect(screen.getByText(/Đã hoàn:\s*40\.000\s*₫/)).toBeTruthy()
    expect(screen.queryByText(/^Hoàn:/)).toBeNull()
  })
})
