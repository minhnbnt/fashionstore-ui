// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import AdminBuyerWithdrawalsTab from './AdminBuyerWithdrawalsTab'

const { mockNotifySuccess, mockNotifyWarning, mockNotifyPromise } = vi.hoisted(() => ({
  mockNotifySuccess: vi.fn(),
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
  getListAdminBuyerWithdrawalsQueryKey: vi.fn(
    () => ['/api/admin/payments/buyer-withdrawals'] as const,
  ),
  useListAdminBuyerWithdrawals: vi.fn(),
  useApproveBuyerWithdrawal: vi.fn(),
  useRejectBuyerWithdrawal: vi.fn(),
}))

vi.mock('@/lib/notifications', () => ({
  notify: {
    success: mockNotifySuccess,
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
  useListAdminBuyerWithdrawals,
  useRejectBuyerWithdrawal,
} from '@generated/endpoints/admin-payments/admin-payments'

const MOCK_BUYER_WITHDRAWALS = [
  {
    id: 'bwd-1',
    buyerId: 'buyer-locked',
    buyerEmail: 'locked@dhmq.vn',
    buyerName: 'Phạm Văn Khóa',
    buyerStatus: 'LOCKED',
    amount: 450000,
    bankBin: '970436',
    bankCode: 'VCB',
    bankName: 'Vietcombank',
    bankAccount: '1020304050',
    bankHolder: 'PHAM VAN KHOA',
    status: 'REQUESTED',
    createdAt: '2026-12-20T08:00:00Z',
  },
  {
    id: 'bwd-2',
    buyerId: 'buyer-active',
    buyerEmail: 'active@dhmq.vn',
    buyerName: 'Nguyễn Thị Bình',
    buyerStatus: 'ACTIVE',
    amount: 200000,
    bankBin: '970422',
    bankCode: 'MB',
    bankName: 'MBBank',
    bankAccount: '9988776655',
    bankHolder: 'NGUYEN THI BINH',
    status: 'COMPLETED',
    adminNote: 'FT261220123456',
    createdAt: '2026-12-19T09:00:00Z',
    processedAt: '2026-12-19T10:30:00Z',
  },
]

function renderTab() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminBuyerWithdrawalsTab />
    </QueryClientProvider>,
  )
}

describe('AdminBuyerWithdrawalsTab', () => {
  const approveMutateAsync = vi.fn()
  const rejectMutateAsync = vi.fn()
  const writeTextMock = vi.fn()

  beforeEach(function () {
    vi.clearAllMocks()

    writeTextMock.mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    })

    approveMutateAsync.mockResolvedValue({
      status: 200,
      data: {
        ...MOCK_BUYER_WITHDRAWALS[0],
        status: 'COMPLETED',
      },
    })
    rejectMutateAsync.mockResolvedValue({
      status: 200,
      data: {
        ...MOCK_BUYER_WITHDRAWALS[0],
        status: 'REJECTED',
      },
    })

    vi.mocked(useListAdminBuyerWithdrawals).mockReturnValue({
      data: {
        status: 200,
        data: {
          items: MOCK_BUYER_WITHDRAWALS,
          total: MOCK_BUYER_WITHDRAWALS.length,
          page: 0,
          size: 15,
        },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useListAdminBuyerWithdrawals>)

    vi.mocked(useApproveBuyerWithdrawal).mockReturnValue({
      mutateAsync: approveMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useApproveBuyerWithdrawal>)

    vi.mocked(useRejectBuyerWithdrawal).mockReturnValue({
      mutateAsync: rejectMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useRejectBuyerWithdrawal>)
  })

  afterEach(function () {
    cleanup()
  })

  it('hiển thị badge cảnh báo Tài khoản bị khóa khi buyerStatus là LOCKED', function () {
    renderTab()

    expect(screen.getByText('Tài khoản bị khóa')).toBeTruthy()
    expect(screen.getByText('Phạm Văn Khóa')).toBeTruthy()
    expect(screen.getByText(/FT261220123456/)).toBeTruthy()
  })

  it('sao chép số tài khoản vào clipboard khi bấm nút Sao chép STK', async function () {
    renderTab()

    const copyButtons = screen.getAllByRole('button', { name: 'Sao chép STK' })
    fireEvent.click(copyButtons[0])

    await waitFor(function () {
      expect(writeTextMock).toHaveBeenCalledWith('1020304050')
    })
    expect(mockNotifySuccess).toHaveBeenCalledWith('Đã sao chép số tài khoản')
  })

  it('kiểm tra validation ghi chú 5–500 ký tự khi duyệt chuyển khoản và gọi approveBuyerWithdrawal', async function () {
    renderTab()

    fireEvent.click(screen.getByRole('button', { name: 'Duyệt đã chuyển khoản' }))

    expect(screen.getByRole('heading', { name: 'Xác nhận đã chuyển khoản cho khách' })).toBeTruthy()

    const noteTextarea = screen.getByLabelText('Ghi chú đối soát chuyển khoản')
    fireEvent.change(noteTextarea, { target: { value: '123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã chuyển khoản' }))

    expect(screen.getByRole('alert')).toBeTruthy()
    expect(mockNotifyWarning).toHaveBeenCalled()
    expect(approveMutateAsync).not.toHaveBeenCalled()

    fireEvent.change(noteTextarea, { target: { value: 'VCB FT261220998877 đã chuyển khoản' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã chuyển khoản' }))

    await waitFor(function () {
      expect(approveMutateAsync).toHaveBeenCalledTimes(1)
    })

    expect(approveMutateAsync).toHaveBeenCalledWith({
      id: 'bwd-1',
      data: {
        note: 'VCB FT261220998877 đã chuyển khoản',
      },
    })
  })

  it('kiểm tra cảnh báo hoàn ví và validation lý do 5–500 ký tự khi từ chối lệnh rút', async function () {
    renderTab()

    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }))

    expect(screen.getByRole('heading', { name: 'Từ chối lệnh rút tiền khách hàng' })).toBeTruthy()
    expect(
      screen.getByText('Số tiền sẽ được hoàn trả lại vào ví khả dụng của khách hàng.'),
    ).toBeTruthy()

    const reasonTextarea = screen.getByLabelText('Lý do từ chối')
    fireEvent.change(reasonTextarea, { target: { value: 'sai' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }))

    expect(screen.getByRole('alert')).toBeTruthy()
    expect(mockNotifyWarning).toHaveBeenCalled()
    expect(rejectMutateAsync).not.toHaveBeenCalled()

    fireEvent.change(reasonTextarea, {
      target: { value: 'Tên chủ tài khoản không khớp hồ sơ khách hàng' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }))

    await waitFor(function () {
      expect(rejectMutateAsync).toHaveBeenCalledTimes(1)
    })

    expect(rejectMutateAsync).toHaveBeenCalledWith({
      id: 'bwd-1',
      data: {
        reason: 'Tên chủ tài khoản không khớp hồ sơ khách hàng',
      },
    })
  })

  it('tự lùi về trang hợp lệ khi trang hiện tại không còn dữ liệu sau khi xử lý', async function () {
    // Giả lập admin đã duyệt hết item ở trang cuối: tổng giảm từ 30 xuống 15
    // (size 15 → chỉ còn 1 trang), trang 1 cũ giờ trả về rỗng.
    vi.mocked(useListAdminBuyerWithdrawals).mockImplementation(function (params?: {
      page?: number
    }) {
      const page = params?.page ?? 0
      return {
        data: {
          status: 200,
          data: {
            items: page === 0 ? MOCK_BUYER_WITHDRAWALS : [],
            total: page === 0 ? 30 : 15,
            page,
            size: 15,
          },
        },
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as unknown as ReturnType<typeof useListAdminBuyerWithdrawals>
    })

    renderTab()

    expect(screen.getAllByText(MOCK_BUYER_WITHDRAWALS[0].buyerEmail).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }))

    await waitFor(function () {
      expect(screen.queryByText('Chưa có yêu cầu rút tiền')).toBeNull()
    })
    expect(screen.getAllByText(MOCK_BUYER_WITHDRAWALS[0].buyerEmail).length).toBeGreaterThan(0)
    expect(useListAdminBuyerWithdrawals).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 0 }),
    )
  })

  it('không lùi trang trong lúc đang tải trang mới (chỉ clamp khi đã có dữ liệu)', function () {
    // Trang 0 có dữ liệu; trang 1 mới được yêu cầu, query key chưa có cache →
    // data undefined. Clamp không được bật ngược về trang 0 trong lúc tải.
    vi.mocked(useListAdminBuyerWithdrawals).mockImplementation(function (params?: {
      page?: number
    }) {
      const page = params?.page ?? 0
      if (page === 0) {
        return {
          data: {
            status: 200,
            data: { items: MOCK_BUYER_WITHDRAWALS, total: 30, page: 0, size: 15 },
          },
          isLoading: false,
          isError: false,
          error: null,
          refetch: vi.fn(),
        } as unknown as ReturnType<typeof useListAdminBuyerWithdrawals>
      }
      return {
        data: undefined,
        isLoading: true,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as unknown as ReturnType<typeof useListAdminBuyerWithdrawals>
    })

    renderTab()

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }))

    expect(useListAdminBuyerWithdrawals).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1 }),
    )
  })

  it('chỉ gọi API tìm kiếm sau khi admin ngừng gõ', async function () {
    renderTab()

    fireEvent.change(screen.getByLabelText('Tìm kiếm yêu cầu rút tiền khách hàng'), {
      target: { value: 'nguyen' },
    })

    expect(useListAdminBuyerWithdrawals).not.toHaveBeenLastCalledWith(
      expect.objectContaining({ q: 'nguyen' }),
    )
    await waitFor(function () {
      expect(useListAdminBuyerWithdrawals).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: 'nguyen' }),
      )
    })
  })

  it('không cho bấm ra ngoài đóng hộp duyệt khi mutation đang chờ', async function () {
    let approvePending = false
    approveMutateAsync.mockImplementation(function () {
      approvePending = true
      return new Promise(function () {})
    })
    vi.mocked(useApproveBuyerWithdrawal).mockImplementation(function () {
      return {
        mutateAsync: approveMutateAsync,
        isPending: approvePending,
      } as unknown as ReturnType<typeof useApproveBuyerWithdrawal>
    })

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const view = render(
      <QueryClientProvider client={queryClient}>
        <AdminBuyerWithdrawalsTab />
      </QueryClientProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Duyệt đã chuyển khoản' }))
    expect(screen.getByRole('heading', { name: 'Xác nhận đã chuyển khoản cho khách' })).toBeTruthy()
    expect(screen.getByLabelText('Đóng hộp thoại')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Ghi chú đối soát chuyển khoản'), {
      target: { value: 'Đã đối soát sao kê và chuyển khoản cho khách' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã chuyển khoản' }))
    await waitFor(function () {
      expect(approveMutateAsync).toHaveBeenCalledTimes(1)
    })

    view.rerender(
      <QueryClientProvider client={queryClient}>
        <AdminBuyerWithdrawalsTab />
      </QueryClientProvider>,
    )
    expect(screen.queryByLabelText('Đóng hộp thoại')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Xác nhận đã chuyển khoản cho khách' })).toBeTruthy()
  })
})
