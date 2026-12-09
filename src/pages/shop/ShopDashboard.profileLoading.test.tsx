import { MemoryRouter } from 'react-router'

// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import type { ShopProfileData } from '@/types/seller'
import type { SellerShopMembershipResponse } from '@generated/model/sellerShopMembershipResponse'
import type { ShopResponse } from '@generated/model/shopResponse'

const { useGetMyShopsMock, useMineMock, profileSpy } = vi.hoisted(() => ({
  useGetMyShopsMock: vi.fn(),
  useMineMock: vi.fn(),
  profileSpy: vi.fn<(props: { shopId: string; profile: ShopProfileData }) => void>(),
}))

vi.mock('@generated/endpoints/seller-staff-roles/seller-staff-roles', () => ({
  useGetMyShops: useGetMyShopsMock,
}))

vi.mock('@generated/endpoints/shops/shops', () => ({
  useMine: useMineMock,
}))

vi.mock('@generated/endpoints/seller-orders/seller-orders', () => ({
  useList5: vi.fn(() => ({ data: undefined })),
}))

vi.mock('@generated/endpoints/seller-returns/seller-returns', () => ({
  useList4: vi.fn(() => ({ data: undefined })),
}))

vi.mock('@generated/endpoints/seller-products-inventory/seller-products-inventory', () => ({
  useInventory: vi.fn(() => ({ data: undefined })),
}))

vi.mock('@generated/endpoints/chat/chat', () => ({
  useSellerConversations: vi.fn(() => ({ data: undefined })),
}))

vi.mock('@generated/endpoints/seller-q-a/seller-q-a', () => ({
  useGetSellerQnaStats: vi.fn(() => ({ data: undefined })),
}))

vi.mock('../../components/seller-dashboard-tab/SellerLayout', () => ({
  SellerLayout: function SellerLayoutMock({ children }: { children: React.ReactNode }) {
    return <div data-testid="seller-layout">{children}</div>
  },
}))

vi.mock('../../components/seller-dashboard-tab', () => ({
  SellerAddProductTab: () => null,
  SellerChatTab: () => null,
  SellerDecorationTab: () => null,
  SellerEditProductTab: () => null,
  SellerInventoryTab: () => null,
  SellerOrdersTab: () => null,
  SellerOverviewTab: () => null,
  SellerProductsTab: () => null,
  SellerProfileTab: function SellerProfileTabMock(props: {
    shopId: string
    profile: ShopProfileData
  }) {
    profileSpy(props)
    return (
      <div data-testid="seller-profile-tab">
        {props.profile.phone}|{props.profile.logoUploadId ?? ''}
      </div>
    )
  },
  SellerQnaTab: () => null,
  SellerReturnsTab: () => null,
  SellerRevenueTab: () => null,
  SellerReviewsTab: () => null,
  SellerStaffTab: () => null,
  SellerStatsCustomersTab: () => null,
  SellerStatsProductsTab: () => null,
  SellerStatsRevenueTab: () => null,
  SellerVouchersTab: () => null,
}))

import ShopDashboard from './ShopDashboard'

const ownerMembership: SellerShopMembershipResponse = {
  shopId: 'shop-1',
  shopName: 'Nét Lab',
  shopSlug: 'net-lab',
  shopStatus: 'APPROVED',
  role: 'OWNER',
  roleName: 'Chủ gian hàng',
  memberStatus: 'ACTIVE',
  joinedAt: '2026-10-01T00:00:00Z',
  permissions: ['ALL'],
}

describe('ShopDashboard PROFILE tab loading guard', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('không mount SellerProfileTab với dữ liệu rỗng khi mineQuery chưa tải xong, chỉ mount khi đã có currentShop', () => {
    useGetMyShopsMock.mockReturnValue({
      data: { status: 200, data: [ownerMembership] },
      isPending: false,
      isError: false,
    })
    useMineMock.mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
    })

    const { rerender } = render(
      <MemoryRouter initialEntries={['/shop?shopId=shop-1&tab=profile']}>
        <ShopDashboard />
      </MemoryRouter>,
    )

    expect(screen.queryByTestId('seller-profile-tab')).toBeNull()
    expect(profileSpy).not.toHaveBeenCalled()

    const shopData: ShopResponse = {
      id: 'shop-1',
      name: 'Nét Lab',
      slug: 'net-lab',
      description: 'Bio thật',
      logoUrl: 'https://cdn.example.com/logo.webp',
      logoUploadId: 'logo-id-1',
      bannerUrl: 'https://cdn.example.com/banner.webp',
      bannerUploadId: 'banner-id-2',
      status: 'APPROVED',
      phone: '0901234567',
      address: '123 Phố Huế, Hà Nội',
      processingDays: 2,
      sellerType: 'INDIVIDUAL',
      kycStatus: 'VERIFIED',
      bankName: 'Vietcombank',
      bankAccount: '0011223344',
      bankHolder: 'NGUYEN VAN A',
      workingHours: '08:00-21:00',
    }
    useMineMock.mockReturnValue({
      data: { status: 200, data: [shopData] },
      isPending: false,
      isError: false,
    })

    rerender(
      <MemoryRouter initialEntries={['/shop?shopId=shop-1&tab=profile']}>
        <ShopDashboard />
      </MemoryRouter>,
    )

    expect(screen.getByTestId('seller-profile-tab').textContent).toBe('0901234567|logo-id-1')
    expect(profileSpy).toHaveBeenCalledTimes(1)
  })
})
