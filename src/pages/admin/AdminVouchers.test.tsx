// @vitest-environment happy-dom
import { MemoryRouter } from 'react-router'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import AdminVouchers from './AdminVouchers'

vi.mock('@generated/endpoints/admin-vouchers/admin-vouchers', () => ({
  getListAdminVouchersQueryKey: vi.fn(() => ['/api/admin/vouchers'] as const),
  getGetAdminVoucherStatsQueryKey: vi.fn(() => ['/api/admin/vouchers/stats'] as const),
  useListAdminVouchers: vi.fn(),
  useGetAdminVoucherStats: vi.fn(),
  useCreateAdminVoucher: vi.fn(),
  useUpdateAdminVoucher: vi.fn(),
  useToggleAdminVoucherActive: vi.fn(),
  useDeleteAdminVoucher: vi.fn(),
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
      user: { id: 'admin-1', email: 'admin@dhmq.vn', app_metadata: { role: 'admin' } },
    },
    isLoading: false,
  })),
}))

vi.mock('@/hooks/useAuthMutations', () => ({
  useSignOut: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}))

vi.mock('@/components/NotificationBell', () => ({
  default: () => <div data-testid="notification-bell" />,
}))

vi.mock('@/lib/notifications', () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
    loading: vi.fn(),
    fromError: vi.fn(),
    promise: vi.fn(),
  },
  safeErrorMessage: vi.fn(() => 'Đã xảy ra lỗi.'),
}))

import {
  useCreateAdminVoucher,
  useDeleteAdminVoucher,
  useGetAdminVoucherStats,
  useListAdminVouchers,
  useToggleAdminVoucherActive,
  useUpdateAdminVoucher,
} from '@generated/endpoints/admin-vouchers/admin-vouchers'

const UNUSED = {
  id: 'v-1',
  code: 'SALE10',
  name: 'Giảm tháng 12',
  description: '',
  discountType: 'PERCENTAGE',
  discountValue: 10,
  maxDiscountAmount: 30000,
  minOrderSubtotal: 100000,
  visibility: 'PUBLIC',
  usageLimit: null,
  usedCount: 0,
  startsAt: '2026-12-01T00:00:00Z',
  endsAt: '2026-12-31T00:00:00Z',
  active: true,
  status: 'ONGOING',
}

const USED = {
  ...UNUSED,
  id: 'v-2',
  code: 'USED20',
  name: 'Đã dùng',
  usageLimit: 50,
  usedCount: 3,
}

const createMutate = vi.fn()
const updateMutate = vi.fn()

function mockList(items: unknown[]) {
  vi.mocked(useListAdminVouchers).mockReturnValue({
    data: { status: 200, data: { items, total: items.length, page: 0, size: 20 } },
    isLoading: false,
    isError: false,
    isSuccess: true,
    error: null,
  } as unknown as ReturnType<typeof useListAdminVouchers>)
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AdminVouchers />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AdminVouchers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockList([{ ...UNUSED, usageLimit: null, usedCount: 3 }, USED])
    vi.mocked(useGetAdminVoucherStats).mockReturnValue({
      data: {
        status: 200,
        data: {
          total: 9,
          ongoing: 4,
          upcoming: 2,
          paused: 1,
          depleted: 1,
          expired: 1,
          totalUsed: 77,
        },
      },
      isSuccess: true,
      isError: false,
    } as unknown as ReturnType<typeof useGetAdminVoucherStats>)
    vi.mocked(useCreateAdminVoucher).mockReturnValue({
      mutate: createMutate,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useCreateAdminVoucher>)
    vi.mocked(useUpdateAdminVoucher).mockReturnValue({
      mutate: updateMutate,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useUpdateAdminVoucher>)
    vi.mocked(useToggleAdminVoucherActive).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useToggleAdminVoucherActive>)
    vi.mocked(useDeleteAdminVoucher).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useDeleteAdminVoucher>)
  })

  afterEach(() => {
    cleanup()
  })

  it('hiển thị tiến độ lượt dùng và "Không giới hạn"', () => {
    renderPage()
    expect(screen.getByText('3 / Không giới hạn')).toBeTruthy()
    expect(screen.getByText('3 / 50')).toBeTruthy()
  })

  it('hiển thị thẻ thống kê từ getAdminVoucherStats', () => {
    renderPage()
    expect(screen.getByText('Tổng lượt dùng')).toBeTruthy()
    expect(screen.getByText('77')).toBeTruthy()
    expect(screen.getAllByText('Đang diễn ra').length).toBeGreaterThan(1)
    expect(screen.getAllByText('Hết lượt').length).toBeGreaterThan(1)
  })

  it('đổi tab trạng thái gửi status lên useListAdminVouchers', () => {
    renderPage()
    fireEvent.click(screen.getByRole('tab', { name: 'Tạm dừng' }))
    expect(useListAdminVouchers).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'PAUSED' }),
      expect.anything(),
    )
  })

  it('form tạo: để trống số lượt gửi usageLimit null', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Tạo mã giảm giá/ }))
    fireEvent.change(screen.getByLabelText('Mã giảm giá'), { target: { value: 'newcode' } })
    fireEvent.change(screen.getByLabelText('Tên chương trình'), { target: { value: 'Mới' } })
    fireEvent.change(screen.getByLabelText('Giá trị giảm'), { target: { value: '20000' } })
    fireEvent.change(screen.getByLabelText('Số lượt dùng tối đa'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Bắt đầu'), { target: { value: '2026-12-10T08:00' } })
    fireEvent.change(screen.getByLabelText('Kết thúc'), { target: { value: '2026-12-20T08:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mã giảm giá' }))
    expect(createMutate).toHaveBeenCalledTimes(1)
    const variables = createMutate.mock.calls[0]?.[0] as { data: { usageLimit: number | null } }
    expect(variables.data.usageLimit).toBeNull()
  })

  it('form sửa voucher đã dùng khóa mã, loại, giá trị, trần, đơn tối thiểu', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Sửa USED20' }))
    expect((screen.getByLabelText('Mã giảm giá') as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByLabelText('Loại giảm giá') as HTMLSelectElement).disabled).toBe(true)
    expect((screen.getByLabelText('Giá trị giảm') as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByLabelText('Trần giảm tối đa') as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByLabelText('Đơn tối thiểu') as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByLabelText('Tên chương trình') as HTMLInputElement).disabled).toBe(false)
  })

  it('nút xóa ẩn khi usedCount > 0', () => {
    renderPage()
    expect(screen.queryByRole('button', { name: 'Xóa USED20' })).toBeNull()
    mockList([UNUSED])
    cleanup()
    renderPage()
    expect(screen.getByRole('button', { name: 'Xóa SALE10' })).toBeTruthy()
  })

  it('không có ô giới hạn mỗi người mua', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Tạo mã giảm giá/ }))
    expect(screen.queryByLabelText(/mỗi người/i)).toBeNull()
  })
})
