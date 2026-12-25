// @vitest-environment happy-dom
import { MemoryRouter, Route, Routes } from 'react-router'

import {
  useApproveShop,
  useGetAdminShop,
  useReinstateShop,
  useRejectShop,
  useSuspendShop,
  useToggleShopTrust,
} from '@generated/endpoints/admin-shops/admin-shops'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import AdminShopDetail from './AdminShopDetail'

vi.mock('@generated/endpoints/admin-shops/admin-shops', () => ({
  getGetAdminShopQueryKey: vi.fn((id: string) => [`/api/admin/shops/${id}`]),
  getListAdminShopsQueryKey: vi.fn(() => ['/api/admin/shops']),
  useGetAdminShop: vi.fn(),
  useApproveShop: vi.fn(),
  useReinstateShop: vi.fn(),
  useRejectShop: vi.fn(),
  useSuspendShop: vi.fn(),
  useToggleShopTrust: vi.fn(),
}))

vi.mock('@generated/endpoints/admin-stats/admin-stats', () => ({
  getGetAdminStatsQueryKey: vi.fn(() => ['/api/admin/stats']),
}))

vi.mock('@generated/endpoints/admin-users/admin-users', () => ({
  getListAdminUsersQueryKey: vi.fn(() => ['/api/admin/users']),
}))

vi.mock('@/components/admin/AdminShell', () => ({
  default: ({
    title,
    actions,
    children,
  }: {
    title: string
    actions?: React.ReactNode
    children: React.ReactNode
  }) => (
    <div>
      <h1>{title}</h1>
      <div data-testid="actions">{actions}</div>
      {children}
    </div>
  ),
}))

vi.mock('@/lib/notifications', () => ({
  notify: {
    success: vi.fn(),
    fromError: vi.fn(),
  },
}))

const BASE_SHOP = {
  id: 'shop-1',
  name: 'Shop Demo',
  slug: 'shop-demo',
  description: 'Mô tả shop',
  status: 'APPROVED',
  kycStatus: 'VERIFIED',
  submittedAt: '2026-12-01T00:00:00Z',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  isTrusted: false,
}

let toggleTrustMutate: ReturnType<typeof vi.fn>

beforeEach(() => {
  toggleTrustMutate = vi.fn()
  const idleMutation = { mutate: vi.fn(), isPending: false, isError: false, error: null }
  vi.mocked(useApproveShop).mockReturnValue(
    idleMutation as unknown as ReturnType<typeof useApproveShop>,
  )
  vi.mocked(useReinstateShop).mockReturnValue(
    idleMutation as unknown as ReturnType<typeof useReinstateShop>,
  )
  vi.mocked(useRejectShop).mockReturnValue(
    idleMutation as unknown as ReturnType<typeof useRejectShop>,
  )
  vi.mocked(useSuspendShop).mockReturnValue(
    idleMutation as unknown as ReturnType<typeof useSuspendShop>,
  )
  vi.mocked(useToggleShopTrust).mockReturnValue({
    mutate: toggleTrustMutate,
    isPending: false,
    isError: false,
    error: null,
  } as unknown as ReturnType<typeof useToggleShopTrust>)
})

afterEach(cleanup)

function renderDetail(isTrusted: boolean) {
  vi.mocked(useGetAdminShop).mockReturnValue({
    data: {
      status: 200,
      data: {
        shop: { ...BASE_SHOP, isTrusted },
        productCount: 3,
        orderCount: 1,
        history: [],
      },
    },
    isPending: false,
    isError: false,
    error: null,
  } as unknown as ReturnType<typeof useGetAdminShop>)

  const queryClient = new QueryClient()
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin/shops/shop-1']}>
        <Routes>
          <Route path="/admin/shops/:id" element={<AdminShopDetail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AdminShopDetail trust toggle', () => {
  it('cho phép cấp quyền Shop uy tín khi isTrusted=false', async () => {
    const user = userEvent.setup()
    renderDetail(false)

    expect(screen.getByText(/Chưa bật cờ Shop uy tín/i)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Cấp quyền Shop uy tín' }))
    await user.click(screen.getByRole('button', { name: 'Cấp quyền uy tín' }))

    expect(toggleTrustMutate).toHaveBeenCalledWith({
      id: 'shop-1',
      params: { trusted: true },
    })
  })

  it('hiển thị badge Shop uy tín và cho phép gỡ cờ khi isTrusted=true', async () => {
    const user = userEvent.setup()
    renderDetail(true)

    expect(screen.getByText('Shop uy tín')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Gỡ cờ Shop uy tín' }))
    await user.click(screen.getByRole('button', { name: 'Gỡ cờ uy tín' }))

    expect(toggleTrustMutate).toHaveBeenCalledWith({
      id: 'shop-1',
      params: { trusted: false },
    })
  })
})
