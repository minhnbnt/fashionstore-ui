// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import AdminRefundRequestsTab from './AdminRefundRequestsTab'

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
  getListPaymentTransactionsQueryKey: vi.fn(() => ['/api/admin/payments/transactions'] as const),
  getListRefundRequestsQueryKey: vi.fn(() => ['/api/admin/payments/refund-requests'] as const),
  useListRefundRequests: vi.fn(),
  useApproveRefundRequest: vi.fn(),
  useRejectRefundRequest: vi.fn(),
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
  useApproveRefundRequest,
  useListRefundRequests,
  useRejectRefundRequest,
} from '@generated/endpoints/admin-payments/admin-payments'

const MOCK_REFUND_REQUESTS = [
  {
    id: 'rr-cod-1',
    buyerId: 'buyer-1',
    buyerEmail: 'codbuyer@dhmq.vn',
    buyerName: 'Nguyễn Văn COD',
    sourceType: 'RETURN_COD',
    orderId: 'ord-cod-1',
    orderCode: 'DH-COD-001',
    amount: 320000,
    reason: 'Trả hàng COD do sai kích cỡ áo',
    status: 'PENDING',
    createdAt: '2026-12-20T09:00:00Z',
  },
  {
    id: 'rr-under-2',
    buyerId: 'buyer-2',
    buyerEmail: 'underbuyer@dhmq.vn',
    buyerName: 'Trần Thị Thiếu',
    sourceType: 'UNDERPAYMENT',
    orderId: 'ord-under-2',
    orderCode: 'DH-UNDER-002',
    txnRef: 'DHMQ261220UND',
    amount: 150000,
    reason: 'Khách chuyển thiếu tiền đơn VietQR đã hết hạn',
    status: 'CREDITED_TO_WALLET',
    adminNote: 'Đã đối soát sao kê MB và cộng ví khách',
    createdAt: '2026-12-19T14:00:00Z',
    processedAt: '2026-12-19T15:30:00Z',
  },
  {
    id: 'rr-rej-3',
    buyerId: 'buyer-3',
    buyerEmail: 'rejbuyer@dhmq.vn',
    buyerName: 'Lê Văn Từ Chối',
    sourceType: 'RETURN_VIETQR',
    orderId: 'ord-rej-3',
    orderCode: 'DH-REJ-003',
    amount: 500000,
    reason: 'Yêu cầu hoàn tiền trùng lặp',
    status: 'REJECTED',
    rejectReason: 'Đơn hàng đã được hoàn tiền trước đó',
    createdAt: '2026-12-18T10:00:00Z',
    processedAt: '2026-12-18T12:00:00Z',
  },
]

function renderTab() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminRefundRequestsTab />
    </QueryClientProvider>,
  )
}

describe('AdminRefundRequestsTab', () => {
  const approveMutateAsync = vi.fn()
  const rejectMutateAsync = vi.fn()

  beforeEach(function () {
    vi.clearAllMocks()

    approveMutateAsync.mockResolvedValue({
      status: 200,
      data: {
        ...MOCK_REFUND_REQUESTS[0],
        status: 'CREDITED_TO_WALLET',
      },
    })
    rejectMutateAsync.mockResolvedValue({
      status: 200,
      data: {
        ...MOCK_REFUND_REQUESTS[0],
        status: 'REJECTED',
      },
    })

    vi.mocked(useListRefundRequests).mockReturnValue({
      data: {
        status: 200,
        data: {
          items: MOCK_REFUND_REQUESTS,
          total: MOCK_REFUND_REQUESTS.length,
          page: 0,
          size: 15,
        },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useListRefundRequests>)

    vi.mocked(useApproveRefundRequest).mockReturnValue({
      mutateAsync: approveMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useApproveRefundRequest>)

    vi.mocked(useRejectRefundRequest).mockReturnValue({
      mutateAsync: rejectMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useRejectRefundRequest>)
  })

  afterEach(function () {
    cleanup()
  })

  it('hiển thị badge nguồn Trả hàng COD, Chuyển thiếu và ghi chú/lý do đã xử lý', function () {
    renderTab()

    expect(screen.getAllByText('Trả hàng COD').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Chuyển thiếu').length).toBeGreaterThan(0)
    expect(screen.getByText('#DH-COD-001')).toBeTruthy()
    expect(screen.getByText('DHMQ261220UND')).toBeTruthy()
    expect(screen.getByText(/Đã đối soát sao kê MB và cộng ví khách/)).toBeTruthy()
    expect(screen.getByText(/Đơn hàng đã được hoàn tiền trước đó/)).toBeTruthy()
  })

  it('lọc theo sourceType khi chọn nguồn hoàn tiền', function () {
    renderTab()

    const sourceSelect = screen.getByLabelText('Lọc theo nguồn hoàn tiền')
    fireEvent.change(sourceSelect, { target: { value: 'RETURN_COD' } })

    expect(useListRefundRequests).toHaveBeenLastCalledWith(
      expect.objectContaining({
        sourceType: 'RETURN_COD',
        page: 0,
        size: 15,
      }),
    )
  })

  it('kiểm tra validation ghi chú 5–500 ký tự khi duyệt hoàn về ví và gọi approveRefundRequest khi hợp lệ', async function () {
    renderTab()

    fireEvent.click(screen.getByRole('button', { name: 'Duyệt hoàn về ví' }))

    expect(screen.getByRole('heading', { name: 'Duyệt hoàn tiền về ví khách hàng' })).toBeTruthy()

    const noteTextarea = screen.getByLabelText('Ghi chú đối soát hoàn tiền')
    fireEvent.change(noteTextarea, { target: { value: 'ok' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn về ví' }))

    expect(screen.getByRole('alert')).toBeTruthy()
    expect(mockNotifyWarning).toHaveBeenCalled()
    expect(approveMutateAsync).not.toHaveBeenCalled()

    fireEvent.change(noteTextarea, {
      target: { value: 'Đã kiểm tra hàng hoàn về kho và duyệt cộng ví' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn về ví' }))

    await waitFor(function () {
      expect(approveMutateAsync).toHaveBeenCalledTimes(1)
    })

    expect(approveMutateAsync).toHaveBeenCalledWith({
      id: 'rr-cod-1',
      data: {
        note: 'Đã kiểm tra hàng hoàn về kho và duyệt cộng ví',
      },
    })
  })

  it('kiểm tra validation lý do 5–500 ký tự khi từ chối và gọi rejectRefundRequest khi hợp lệ', async function () {
    renderTab()

    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }))

    expect(screen.getByRole('heading', { name: 'Từ chối yêu cầu hoàn tiền' })).toBeTruthy()

    const reasonTextarea = screen.getByLabelText('Lý do từ chối')
    fireEvent.change(reasonTextarea, { target: { value: '1234' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }))

    expect(screen.getByRole('alert')).toBeTruthy()
    expect(mockNotifyWarning).toHaveBeenCalled()
    expect(rejectMutateAsync).not.toHaveBeenCalled()

    fireEvent.change(reasonTextarea, {
      target: { value: 'Thông tin đối soát không khớp chứng từ hoàn hàng' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }))

    await waitFor(function () {
      expect(rejectMutateAsync).toHaveBeenCalledTimes(1)
    })

    expect(rejectMutateAsync).toHaveBeenCalledWith({
      id: 'rr-cod-1',
      data: {
        reason: 'Thông tin đối soát không khớp chứng từ hoàn hàng',
      },
    })
  })

  it('tự lùi về trang hợp lệ khi trang hiện tại không còn dữ liệu sau khi xử lý', async function () {
    // Giả lập admin đã duyệt hết item ở trang cuối: tổng giảm từ 30 xuống 15
    // (size 15 → chỉ còn 1 trang), trang 1 cũ giờ trả về rỗng.
    vi.mocked(useListRefundRequests).mockImplementation(function (params?: { page?: number }) {
      const page = params?.page ?? 0
      return {
        data: {
          status: 200,
          data: {
            items: page === 0 ? MOCK_REFUND_REQUESTS : [],
            total: page === 0 ? 30 : 15,
            page,
            size: 15,
          },
        },
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as unknown as ReturnType<typeof useListRefundRequests>
    })

    renderTab()

    expect(screen.getByText('#DH-COD-001')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }))

    // Không được kẹt ở trang rỗng: phải tự lùi về trang 0 và hiện lại danh sách.
    await waitFor(function () {
      expect(screen.queryByText('Chưa có yêu cầu hoàn tiền')).toBeNull()
    })
    expect(screen.getByText('#DH-COD-001')).toBeTruthy()
    expect(useListRefundRequests).toHaveBeenLastCalledWith(expect.objectContaining({ page: 0 }))
  })

  it('không lùi trang trong lúc đang tải trang mới (chỉ clamp khi đã có dữ liệu)', function () {
    // Trang 0 có dữ liệu; khi admin bấm sang trang 1, query key mới chưa có
    // cache (generated hooks không dùng keepPreviousData) → data undefined.
    // Clamp không được xem đó là "trang rỗng" mà bật ngược về trang 0.
    vi.mocked(useListRefundRequests).mockImplementation(function (params?: { page?: number }) {
      const page = params?.page ?? 0
      if (page === 0) {
        return {
          data: {
            status: 200,
            data: { items: MOCK_REFUND_REQUESTS, total: 30, page: 0, size: 15 },
          },
          isLoading: false,
          isError: false,
          error: null,
          refetch: vi.fn(),
        } as unknown as ReturnType<typeof useListRefundRequests>
      }
      return {
        data: undefined,
        isLoading: true,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as unknown as ReturnType<typeof useListRefundRequests>
    })

    renderTab()

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }))

    expect(useListRefundRequests).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }))
  })

  it('chỉ gọi API tìm kiếm sau khi admin ngừng gõ', async function () {
    renderTab()

    fireEvent.change(screen.getByLabelText('Tìm kiếm yêu cầu hoàn tiền'), {
      target: { value: 'DH-COD' },
    })

    expect(useListRefundRequests).not.toHaveBeenLastCalledWith(
      expect.objectContaining({ q: 'DH-COD' }),
    )
    await waitFor(function () {
      expect(useListRefundRequests).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: 'DH-COD' }),
      )
    })
  })

  it('không cho bấm ra ngoài đóng hộp duyệt khi mutation đang chờ', async function () {
    // Giả lập mutation đang chạy (react-query sẽ đưa isPending=true trong lúc chờ):
    // khi đó backdrop không được render, admin không thể vô tình đóng hộp.
    let approvePending = false
    approveMutateAsync.mockImplementation(function () {
      approvePending = true
      return new Promise(function () {})
    })
    vi.mocked(useApproveRefundRequest).mockImplementation(function () {
      return {
        mutateAsync: approveMutateAsync,
        isPending: approvePending,
      } as unknown as ReturnType<typeof useApproveRefundRequest>
    })

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const view = render(
      <QueryClientProvider client={queryClient}>
        <AdminRefundRequestsTab />
      </QueryClientProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Duyệt hoàn về ví' }))
    expect(screen.getByRole('heading', { name: 'Duyệt hoàn tiền về ví khách hàng' })).toBeTruthy()
    // Chưa pending → backdrop vẫn đóng được như bình thường.
    expect(screen.getByLabelText('Đóng hộp thoại')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Ghi chú đối soát hoàn tiền'), {
      target: { value: 'Đã kiểm tra chứng từ và cộng ví cho khách' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn về ví' }))
    await waitFor(function () {
      expect(approveMutateAsync).toHaveBeenCalledTimes(1)
    })

    // isPending=true lan vào render mới: backdrop biến mất, hộp thoại còn nguyên.
    view.rerender(
      <QueryClientProvider client={queryClient}>
        <AdminRefundRequestsTab />
      </QueryClientProvider>,
    )
    expect(screen.queryByLabelText('Đóng hộp thoại')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Duyệt hoàn tiền về ví khách hàng' })).toBeTruthy()
  })
})
