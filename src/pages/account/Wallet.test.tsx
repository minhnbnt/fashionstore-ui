// @vitest-environment happy-dom
import { MemoryRouter } from 'react-router'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import Wallet from './Wallet'

const {
  mockLookupMutateAsync,
  mockUpdateBankMutate,
  mockCreateWithdrawalMutate,
  mockCancelWithdrawalMutate,
  mockNotifySuccess,
  mockNotifyFromError,
} = vi.hoisted(() => ({
  mockLookupMutateAsync: vi.fn(),
  mockUpdateBankMutate: vi.fn(),
  mockCreateWithdrawalMutate: vi.fn(),
  mockCancelWithdrawalMutate: vi.fn(),
  mockNotifySuccess: vi.fn(),
  mockNotifyFromError: vi.fn(),
}))

vi.mock('@generated/endpoints/users/users', () => ({
  useMe: vi.fn(),
}))

vi.mock('@generated/endpoints/banks/banks', () => ({
  useListBanks: vi.fn(),
  useLookupAccount: vi.fn(() => ({
    mutateAsync: mockLookupMutateAsync,
    isPending: false,
  })),
}))

vi.mock('@generated/endpoints/buyer-wallet/buyer-wallet', () => ({
  getGetMyWalletQueryKey: vi.fn(() => ['/api/wallet'] as const),
  getListWalletTransactionsQueryKey: vi.fn(() => ['/api/wallet/transactions'] as const),
  getListBuyerWithdrawalsQueryKey: vi.fn(() => ['/api/wallet/withdrawals'] as const),
  useGetMyWallet: vi.fn(),
  useListWalletTransactions: vi.fn(),
  useListBuyerWithdrawals: vi.fn(),
  useUpdateWalletBankAccount: vi.fn(() => ({
    mutate: mockUpdateBankMutate,
    isPending: false,
  })),
  useCreateBuyerWithdrawal: vi.fn(() => ({
    mutate: mockCreateWithdrawalMutate,
    isPending: false,
  })),
  useCancelBuyerWithdrawal: vi.fn(() => ({
    mutate: mockCancelWithdrawalMutate,
    isPending: false,
  })),
}))

vi.mock('@/lib/notifications', () => ({
  notify: {
    success: mockNotifySuccess,
    error: vi.fn(),
    fromError: mockNotifyFromError,
  },
}))

import { useListBanks } from '@generated/endpoints/banks/banks'
import {
  useGetMyWallet,
  useListBuyerWithdrawals,
  useListWalletTransactions,
} from '@generated/endpoints/buyer-wallet/buyer-wallet'
import { useMe } from '@generated/endpoints/users/users'

const ACTIVE_PROFILE = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'buyer@fashionstore.local',
  displayName: 'Nguyễn Văn A',
  role: 'CUSTOMER',
  status: 'ACTIVE',
  statusReason: null,
}

const LOCKED_PROFILE = {
  ...ACTIVE_PROFILE,
  status: 'LOCKED',
  statusReason: 'Vi phạm chính sách giao dịch.',
}

const BANKS = [
  {
    bin: '970436',
    code: 'VCB',
    shortName: 'Vietcombank',
    name: 'Ngân hàng TMCP Ngoại thương Việt Nam',
    logo: '',
  },
  {
    bin: '970422',
    code: 'MB',
    shortName: 'MBBank',
    name: 'Ngân hàng TMCP Quân đội',
    logo: '',
  },
]

const VERIFIED_WALLET = {
  balance: 250000,
  pendingWithdrawalAmount: 100000,
  totalRefunded: 500000,
  minWithdrawAmount: 50000,
  bankBin: '970436',
  bankCode: 'VCB',
  bankName: 'Vietcombank',
  bankAccount: '0123456789',
  bankHolder: 'NGUYEN VAN A',
  bankVerifiedAt: '2026-12-20T08:00:00Z',
}

const UNVERIFIED_WALLET = {
  balance: 250000,
  pendingWithdrawalAmount: 0,
  totalRefunded: 250000,
  minWithdrawAmount: 50000,
}

const SAMPLE_WITHDRAWALS = [
  {
    id: 'wd-requested-1',
    amount: 100000,
    bankBin: '970436',
    bankCode: 'VCB',
    bankName: 'Vietcombank',
    bankAccount: '0123456789',
    bankHolder: 'NGUYEN VAN A',
    status: 'REQUESTED',
    createdAt: '2026-12-24T10:00:00Z',
  },
  {
    id: 'wd-rejected-2',
    amount: 80000,
    bankBin: '970422',
    bankCode: 'MB',
    bankName: 'MBBank',
    bankAccount: '999888777',
    bankHolder: 'NGUYEN VAN A',
    status: 'REJECTED',
    adminNote: 'Đã đối soát sao kê',
    rejectReason: 'Sai thông tin chi nhánh',
    createdAt: '2026-12-22T09:00:00Z',
  },
]

function renderWallet() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Wallet />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Wallet page', () => {
  beforeEach(function () {
    vi.clearAllMocks()

    vi.mocked(useMe).mockReturnValue({
      data: { status: 200, data: ACTIVE_PROFILE },
    } as unknown as ReturnType<typeof useMe>)

    vi.mocked(useListBanks).mockReturnValue({
      data: { status: 200, data: BANKS },
    } as unknown as ReturnType<typeof useListBanks>)

    vi.mocked(useGetMyWallet).mockReturnValue({
      data: { status: 200, data: VERIFIED_WALLET },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useGetMyWallet>)

    vi.mocked(useListWalletTransactions).mockReturnValue({
      data: {
        status: 200,
        data: {
          items: [
            {
              id: 'tx-1',
              type: 'REFUND_ORDER_CANCEL',
              amount: 120000,
              balanceAfter: 240000,
              description: 'Hoàn tiền hủy đơn DH001',
              createdAt: '2026-12-24T08:00:00Z',
            },
          ],
          total: 1,
          page: 0,
          size: 10,
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useListWalletTransactions>)

    vi.mocked(useListBuyerWithdrawals).mockReturnValue({
      data: {
        status: 200,
        data: {
          items: SAMPLE_WITHDRAWALS,
          total: SAMPLE_WITHDRAWALS.length,
          page: 0,
          size: 10,
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useListBuyerWithdrawals>)

    mockLookupMutateAsync.mockResolvedValue({
      status: 200,
      data: { accountName: 'TRAN THI B' },
    })

    mockUpdateBankMutate.mockImplementation(function (
      _vars: unknown,
      options?: { onSuccess?: () => void },
    ) {
      options?.onSuccess?.()
    })

    mockCreateWithdrawalMutate.mockImplementation(function (
      _vars: unknown,
      options?: { onSuccess?: () => void },
    ) {
      options?.onSuccess?.()
    })

    mockCancelWithdrawalMutate.mockImplementation(function (
      _vars: unknown,
      options?: { onSuccess?: () => void },
    ) {
      options?.onSuccess?.()
    })
  })

  afterEach(function () {
    cleanup()
  })

  it('renders 3 KPI cards with formatted VND amounts', function () {
    renderWallet()

    expect(screen.getByText('Số dư khả dụng')).not.toBeNull()
    expect(screen.getByText('Đang chờ duyệt rút')).not.toBeNull()
    expect(screen.getByText('Tổng đã nhận hoàn')).not.toBeNull()

    expect(screen.getByText('250.000 ₫')).not.toBeNull()
    expect(screen.getByText('100.000 ₫')).not.toBeNull()
    expect(screen.getByText('500.000 ₫')).not.toBeNull()
  })

  it('requires Napas lookup before saving bank account and resets verification on account change', async function () {
    renderWallet()

    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật ngân hàng' }))

    const holderInput = screen.getByLabelText('Tên chủ tài khoản') as HTMLInputElement
    const saveButton = screen.getByRole('button', { name: 'Lưu tài khoản' }) as HTMLButtonElement
    const accountInput = screen.getByLabelText(/Số tài khoản ngân hàng/) as HTMLInputElement

    expect(holderInput.readOnly).toBe(true)
    expect(saveButton.disabled).toBe(true)

    fireEvent.change(accountInput, { target: { value: '1234567890' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tra cứu Napas' }))

    await waitFor(function () {
      expect(holderInput.value).toBe('TRAN THI B')
      expect(saveButton.disabled).toBe(false)
    })

    expect(mockLookupMutateAsync).toHaveBeenCalledWith({
      data: { bin: '970436', accountNumber: '1234567890' },
    })

    fireEvent.change(accountInput, { target: { value: '1234567899' } })
    expect(holderInput.value).toBe('')
    expect(saveButton.disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Tra cứu Napas' }))
    await waitFor(function () {
      expect(saveButton.disabled).toBe(false)
    })

    fireEvent.click(saveButton)
    expect(mockUpdateBankMutate.mock.calls[0]?.[0]).toEqual({
      data: { bankBin: '970436', bankAccount: '1234567899' },
    })
    expect(mockNotifySuccess).toHaveBeenCalled()
  })

  it('disables withdraw button when balance is below 50.000 and shows helper text', function () {
    vi.mocked(useGetMyWallet).mockReturnValue({
      data: {
        status: 200,
        data: { ...VERIFIED_WALLET, balance: 30000 },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useGetMyWallet>)

    renderWallet()

    const withdrawButton = screen.getByRole('button', { name: 'Rút tiền' }) as HTMLButtonElement
    expect(withdrawButton.disabled).toBe(true)
    expect(screen.getByText(/50\.000/)).not.toBeNull()
  })

  it('disables withdraw button when bank account is not verified', function () {
    vi.mocked(useGetMyWallet).mockReturnValue({
      data: { status: 200, data: UNVERIFIED_WALLET },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useGetMyWallet>)

    renderWallet()

    const withdrawButton = screen.getByRole('button', { name: 'Rút tiền' }) as HTMLButtonElement
    expect(withdrawButton.disabled).toBe(true)
    expect(screen.getByText(/xác minh tài khoản ngân hàng Napas/i)).not.toBeNull()
  })

  it('opens bank modal safely when backend returns null bank fields', function () {
    vi.mocked(useGetMyWallet).mockReturnValue({
      data: {
        status: 200,
        data: {
          balance: 200000,
          pendingWithdrawalAmount: 0,
          totalRefunded: 200000,
          minWithdrawAmount: 50000,
          bankBin: null,
          bankCode: null,
          bankName: null,
          bankAccount: null,
          bankHolder: null,
          bankVerifiedAt: null,
        } as unknown as typeof VERIFIED_WALLET,
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useGetMyWallet>)

    renderWallet()
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật ngân hàng' }))

    expect(screen.getByRole('heading', { name: 'Cập nhật tài khoản ngân hàng' })).not.toBeNull()
    const accountInput = screen.getByLabelText(/Số tài khoản ngân hàng/) as HTMLInputElement
    expect(accountInput.value).toBe('')
    const saveButton = screen.getByRole('button', { name: 'Lưu tài khoản' }) as HTMLButtonElement
    expect(saveButton.disabled).toBe(true)
  })

  it('submits valid withdrawal via "Rút tất cả" button', function () {
    renderWallet()

    fireEvent.click(screen.getByRole('button', { name: 'Rút tiền' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rút tất cả' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lệnh rút tiền' }))

    expect(mockCreateWithdrawalMutate.mock.calls[0]?.[0]).toEqual({
      data: { amount: 250000 },
    })
    expect(mockNotifySuccess).toHaveBeenCalled()
  })

  it('displays admin note and reject reason and confirms cancellation for REQUESTED withdrawal', function () {
    renderWallet()

    fireEvent.click(screen.getByRole('tab', { name: 'Yêu cầu rút tiền' }))

    expect(screen.getByText('Đã đối soát sao kê')).not.toBeNull()
    expect(screen.getByText(/Sai thông tin chi nhánh/)).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Hủy lệnh' }))
    expect(screen.getByText('Xác nhận hủy lệnh rút tiền')).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy' }))
    expect(mockCancelWithdrawalMutate.mock.calls[0]?.[0]).toEqual({
      id: 'wd-requested-1',
    })
    expect(mockNotifySuccess).toHaveBeenCalled()
  })

  it('shows locked banner and disables bank update, withdraw, and cancel buttons when LOCKED', function () {
    vi.mocked(useMe).mockReturnValue({
      data: { status: 200, data: LOCKED_PROFILE },
    } as unknown as ReturnType<typeof useMe>)

    renderWallet()

    expect(screen.getByText('Tài khoản đang bị khóa')).not.toBeNull()
    expect(screen.getByText('Vi phạm chính sách giao dịch.')).not.toBeNull()

    expect(
      (screen.getByRole('button', { name: 'Cập nhật ngân hàng' }) as HTMLButtonElement).disabled,
    ).toBe(true)
    expect((screen.getByRole('button', { name: 'Rút tiền' }) as HTMLButtonElement).disabled).toBe(
      true,
    )

    fireEvent.click(screen.getByRole('tab', { name: 'Yêu cầu rút tiền' }))
    expect((screen.getByRole('button', { name: 'Hủy lệnh' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
  })

  it('tự lùi về trang hợp lệ khi trang rút tiền hiện tại trả về rỗng', async function () {
    // Giả lập lệnh rút ở trang cuối vừa bị hủy hết: tổng giảm từ 20 xuống 10
    // (size 10 → chỉ còn 1 trang), trang 1 cũ giờ trả về rỗng.
    vi.mocked(useListBuyerWithdrawals).mockImplementation(function (params?: { page?: number }) {
      const page = params?.page ?? 0
      return {
        data: {
          status: 200,
          data: {
            items: page === 0 ? SAMPLE_WITHDRAWALS : [],
            total: page === 0 ? 20 : 10,
            page,
            size: 10,
          },
        },
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as unknown as ReturnType<typeof useListBuyerWithdrawals>
    })

    renderWallet()

    fireEvent.click(screen.getByRole('tab', { name: 'Yêu cầu rút tiền' }))
    expect(screen.getAllByText('0123456789').length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }))

    await waitFor(function () {
      expect(screen.queryByText('Chưa có yêu cầu rút tiền')).toBeNull()
    })
    expect(screen.getAllByText('0123456789').length).toBeGreaterThan(0)
    expect(useListBuyerWithdrawals).toHaveBeenLastCalledWith(expect.objectContaining({ page: 0 }))
  })

  it('hiện lý do và nút thử lại khi không tải được trạng thái tài khoản', async function () {
    const profileRefetch = vi.fn()
    vi.mocked(useMe).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('boom'),
      refetch: profileRefetch,
    } as unknown as ReturnType<typeof useMe>)

    renderWallet()

    // Không im lặng vô reason: phải giải thích vì sao nút bị khóa.
    expect(screen.getByText('Không tải được trạng thái tài khoản. Vui lòng thử lại.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Rút tiền' }) as HTMLButtonElement).disabled).toBe(
      true,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(profileRefetch).toHaveBeenCalledTimes(1)
  })

  it('không lùi/không âm trang trong lúc đang tải trang rút tiền mới', function () {
    // Trang 0 có dữ liệu (2 trang); trang 1 vừa được yêu cầu → data undefined
    // (không có keepPreviousData). Clamp không được chạy lúc này, và tuyệt đối
    // không được tính ra trang âm.
    vi.mocked(useListBuyerWithdrawals).mockImplementation(function (params?: { page?: number }) {
      const page = params?.page ?? 0
      if (page === 0) {
        return {
          data: {
            status: 200,
            data: { items: SAMPLE_WITHDRAWALS, total: 20, page: 0, size: 10 },
          },
          isLoading: false,
          isError: false,
          error: null,
          refetch: vi.fn(),
        } as unknown as ReturnType<typeof useListBuyerWithdrawals>
      }
      return {
        data: undefined,
        isLoading: true,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as unknown as ReturnType<typeof useListBuyerWithdrawals>
    })

    renderWallet()

    fireEvent.click(screen.getByRole('tab', { name: 'Yêu cầu rút tiền' }))
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }))

    expect(useListBuyerWithdrawals).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }))
  })

  it('giữ nguyên nội dung đang nhập khi ví refetch nền lỗi (không remount form ngân hàng)', function () {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const view = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Wallet />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật ngân hàng' }))
    const accountInput = screen.getByLabelText(/Số tài khoản ngân hàng/) as HTMLInputElement
    expect(accountInput.value).toBe('0123456789')

    fireEvent.change(accountInput, { target: { value: '999888777' } })

    // Người dùng đang gõ dở khi truy vấn ví refetch nền lỗi → data tạm undefined
    // (wallet?.bank* đều thành undefined). Form không được phép remount mất chữ.
    vi.mocked(useGetMyWallet).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('network'),
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useGetMyWallet>)
    view.rerender(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Wallet />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect((screen.getByLabelText(/Số tài khoản ngân hàng/) as HTMLInputElement).value).toBe(
      '999888777',
    )
  })
})
