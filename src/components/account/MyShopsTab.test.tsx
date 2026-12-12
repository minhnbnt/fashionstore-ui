// @vitest-environment happy-dom
import { MemoryRouter } from 'react-router'

import { useGetMyShops } from '@generated/endpoints/seller-staff-roles/seller-staff-roles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import MyShopsTab from './MyShopsTab'

import type { SellerShopMembershipResponse } from '@generated/model/sellerShopMembershipResponse'

vi.mock('@generated/endpoints/seller-staff-roles/seller-staff-roles', () => ({
  getGetMyShopsQueryKey: vi.fn(() => ['getMyShops']),
  useGetMyShops: vi.fn(),
}))

afterEach(cleanup)

function renderMyShopsTab(props: {
  onOpenRegisterModal?: () => void
  onOpenEditRejectedShop?: (shopId: string) => void
}) {
  const queryClient = new QueryClient()
  const onOpenRegisterModal = props.onOpenRegisterModal ?? vi.fn()
  const onOpenEditRejectedShop = props.onOpenEditRejectedShop ?? vi.fn()

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <MyShopsTab
          onOpenRegisterModal={onOpenRegisterModal}
          onOpenEditRejectedShop={onOpenEditRejectedShop}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function mockMyShopsSuccess(shops: SellerShopMembershipResponse[]) {
  vi.mocked(useGetMyShops).mockReturnValue({
    data: { status: 200, data: shops },
    isLoading: false,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useGetMyShops>)
}

describe('MyShopsTab', () => {
  it('hiển thị danh sách gian hàng với vai trò OWNER và STAFF', () => {
    const mockShops: SellerShopMembershipResponse[] = [
      {
        shopId: 'shop-uuid-1',
        shopName: 'Nét Boutique',
        shopSlug: 'net-boutique',
        logoUrl: undefined,
        bannerUrl: undefined,
        shopStatus: 'APPROVED',
        statusReason: null,
        role: 'OWNER',
        roleId: undefined,
        roleName: 'Chủ gian hàng',
        memberStatus: 'ACTIVE',
        joinedAt: '2026-10-01T00:00:00Z',
        permissions: ['ALL'],
      },
      {
        shopId: 'shop-uuid-2',
        shopName: 'Thời Trang GenZ',
        shopSlug: 'thoi-trang-genz',
        logoUrl: undefined,
        bannerUrl: undefined,
        shopStatus: 'APPROVED',
        statusReason: null,
        role: 'STAFF',
        roleId: 'role-uuid-1',
        roleName: 'Kho vận (Warehouse)',
        memberStatus: 'ACTIVE',
        joinedAt: '2026-10-15T00:00:00Z',
        permissions: ['INVENTORY_READ', 'INVENTORY_WRITE'],
      },
    ]

    mockMyShopsSuccess(mockShops)
    const { container } = renderMyShopsTab({})

    expect(screen.getByText('Nét Boutique')).toBeTruthy()
    expect(screen.getByText('Thời Trang GenZ')).toBeTruthy()
    expect(screen.getByText('Chủ gian hàng')).toBeTruthy()
    expect(screen.getByText('Kho vận (Warehouse)')).toBeTruthy()
    expect(container.querySelector('a[href="/shop?shopId=shop-uuid-1"]')).toBeTruthy()
    expect(container.querySelector('a[href="/shop?shopId=shop-uuid-2"]')).toBeTruthy()
  })

  it('hiển thị trạng thái rỗng khi chưa tham gia shop nào', () => {
    mockMyShopsSuccess([])
    renderMyShopsTab({})

    expect(screen.getByText('Bạn chưa tham gia gian hàng nào')).toBeTruthy()
  })

  it('shop REJECTED của OWNER hiển thị lý do từ chối và gọi onOpenEditRejectedShop khi bấm cập nhật & nộp lại', async () => {
    const user = userEvent.setup()
    const onOpenEditRejectedShop = vi.fn()
    const mockShops: SellerShopMembershipResponse[] = [
      {
        shopId: 'shop-rejected-1',
        shopName: 'Shop Bị Từ Chối',
        shopSlug: 'shop-bi-tu-choi',
        logoUrl: undefined,
        bannerUrl: undefined,
        shopStatus: 'REJECTED',
        statusReason: 'Ảnh CCCD bị mờ',
        role: 'OWNER',
        roleId: undefined,
        roleName: 'Chủ gian hàng',
        memberStatus: 'ACTIVE',
        joinedAt: '2026-10-01T00:00:00Z',
        permissions: ['ALL'],
      },
    ]

    mockMyShopsSuccess(mockShops)
    const { container } = renderMyShopsTab({ onOpenEditRejectedShop })

    expect(container.textContent).toContain('Hồ sơ mở shop bị từ chối')
    expect(container.textContent).toContain('Lý do từ chối: Ảnh CCCD bị mờ')

    const editButton = screen.getByRole('button', { name: 'Cập nhật & nộp lại hồ sơ' })
    await user.click(editButton)

    expect(onOpenEditRejectedShop).toHaveBeenCalledTimes(1)
    expect(onOpenEditRejectedShop).toHaveBeenCalledWith('shop-rejected-1')
  })

  it('shop REJECTED của STAFF hiển thị thông báo và lý do từ chối nhưng không hiển thị nút cập nhật & nộp lại', () => {
    const mockShops: SellerShopMembershipResponse[] = [
      {
        shopId: 'shop-rejected-staff',
        shopName: 'Shop Staff Bị Từ Chối',
        shopSlug: 'shop-staff-bi-tu-choi',
        logoUrl: undefined,
        bannerUrl: undefined,
        shopStatus: 'REJECTED',
        statusReason: 'Ảnh CCCD bị mờ',
        role: 'STAFF',
        roleId: 'role-uuid-2',
        roleName: 'Nhân viên bán hàng',
        memberStatus: 'ACTIVE',
        joinedAt: '2026-10-01T00:00:00Z',
        permissions: ['ORDER_READ'],
      },
    ]

    mockMyShopsSuccess(mockShops)
    const { container } = renderMyShopsTab({})

    expect(container.textContent).toContain('Hồ sơ mở shop bị từ chối')
    expect(container.textContent).toContain('Lý do từ chối: Ảnh CCCD bị mờ')
    expect(screen.queryByRole('button', { name: 'Cập nhật & nộp lại hồ sơ' })).toBeNull()
  })

  it('shop APPROVED không hiển thị nút cập nhật & nộp lại hồ sơ', () => {
    const mockShops: SellerShopMembershipResponse[] = [
      {
        shopId: 'shop-ok-1',
        shopName: 'Shop OK',
        shopSlug: 'shop-ok',
        logoUrl: undefined,
        bannerUrl: undefined,
        shopStatus: 'APPROVED',
        statusReason: null,
        role: 'OWNER',
        roleId: undefined,
        roleName: 'Chủ gian hàng',
        memberStatus: 'ACTIVE',
        joinedAt: '2026-10-01T00:00:00Z',
        permissions: ['ALL'],
      },
    ]

    mockMyShopsSuccess(mockShops)
    renderMyShopsTab({})

    expect(screen.queryByRole('button', { name: 'Cập nhật & nộp lại hồ sơ' })).toBeNull()
  })
})
