import { MemoryRouter } from 'react-router'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import type { ShopProfileData } from '@/types/seller'

const {
  updateShopMutateAsync,
  updateProfileMutateAsync,
  lookupAccountMutateAsync,
  useGetShopRegistrationMock,
  notifyPromiseMock,
  notifyErrorMock,
} = vi.hoisted(() => ({
  updateShopMutateAsync: vi.fn(),
  updateProfileMutateAsync: vi.fn(),
  lookupAccountMutateAsync: vi.fn(),
  useGetShopRegistrationMock: vi.fn(),
  notifyPromiseMock: vi.fn((promise: Promise<unknown>) => promise),
  notifyErrorMock: vi.fn(),
}))

vi.mock('@generated/endpoints/shops/shops', () => ({
  getMineQueryKey: vi.fn(() => ['getMine']),
  useGetShopRegistration: useGetShopRegistrationMock,
  useUpdateProfile: vi.fn(() => ({
    mutateAsync: updateProfileMutateAsync,
    isPending: false,
  })),
  useUpdate2: vi.fn(() => ({
    mutateAsync: updateShopMutateAsync,
    isPending: false,
  })),
}))

vi.mock('@generated/endpoints/seller-staff-roles/seller-staff-roles', () => ({
  getGetMyShopsQueryKey: vi.fn(() => ['getMyShops']),
}))

vi.mock('@generated/endpoints/banks/banks', () => ({
  useListBanks: vi.fn(() => ({
    data: {
      status: 200,
      data: [
        { bin: '970407', code: 'TCB', shortName: 'Techcombank', name: 'Techcombank' },
        { bin: '970436', code: 'VCB', shortName: 'Vietcombank', name: 'Vietcombank' },
      ],
    },
  })),
  useLookupAccount: vi.fn(() => ({
    mutateAsync: lookupAccountMutateAsync,
    isPending: false,
  })),
}))

vi.mock('@generated/endpoints/locations/locations', () => ({
  useListProvinces: vi.fn(() => ({ data: { status: 200, data: [] } })),
  useListWards: vi.fn(() => ({ data: { status: 200, data: [] }, isPending: false })),
}))

vi.mock('@/lib/notifications', () => ({
  notify: {
    promise: notifyPromiseMock,
    error: notifyErrorMock,
    safeErrorMessage: vi.fn((_err: unknown, _ep?: string, fallback?: string) => fallback ?? 'Err'),
  },
}))

import { SellerProfileTab } from './SellerProfileTab'

describe('SellerProfileTab', () => {
  const sampleProfile: ShopProfileData = {
    shopName: 'nét Concept',
    slug: 'net-concept',
    bio: 'Thời trang thiết kế hiện đại',
    logoUrl: 'https://cdn.example.com/logo-1.jpg',
    logoUploadId: 'logo-id-1',
    bannerUrl: 'https://cdn.example.com/banner-1.jpg',
    bannerUploadId: 'banner-id-1',
    phone: '0901234567',
    pickupAddress: '123 Phố Huế, Hà Nội',
    city: 'Hà Nội',
    daysToShip: 2,
    businessType: 'INDIVIDUAL',
    isVerified: true,
    bankName: 'Techcombank',
    bankAccount: '1903123456789',
    bankHolder: 'NGUYEN VAN A',
    workingHours: '08:30 - 21:30',
    returnPolicy: 'Hỗ trợ đổi size trong vòng 7 ngày',
  }

  beforeEach(() => {
    vi.clearAllMocks()
    useGetShopRegistrationMock.mockReturnValue({
      data: {
        status: 200,
        data: {
          id: 'shop-uuid-123',
          legalName: 'NGUYEN VAN A',
        },
      },
      isPending: false,
      isError: false,
    })
    updateShopMutateAsync.mockResolvedValue({ status: 200, data: {} })
    updateProfileMutateAsync.mockResolvedValue({ status: 200, data: {} })
    lookupAccountMutateAsync.mockResolvedValue({
      status: 200,
      data: { bankCode: 'TCB', accountNumber: '190399998888', accountName: 'NGUYEN VAN A' },
    })
  })

  afterEach(() => {
    cleanup()
  })

  function renderProfile(profile: ShopProfileData = sampleProfile) {
    const queryClient = new QueryClient()
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
    const view = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <SellerProfileTab shopId="shop-uuid-123" profile={profile} />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    return { ...view, invalidateSpy }
  }

  it('render đầy đủ các trường và giới hạn DTS chỉ từ 1-3 ngày', () => {
    renderProfile()

    expect((screen.getByLabelText(/Tên gian hàng/i) as HTMLInputElement).value).toBe('nét Concept')
    expect((screen.getByLabelText(/Đường dẫn Shop URL/i) as HTMLInputElement).value).toBe(
      'net-concept',
    )
    expect(screen.getByText('Chính sách đổi trả riêng của Shop')).toBeTruthy()
    expect(
      (screen.getByLabelText('Chính sách đổi trả riêng của Shop') as HTMLTextAreaElement).value,
    ).toBe('Hỗ trợ đổi size trong vòng 7 ngày')

    expect(screen.getByText('1 ngày (Giao hàng hỏa tốc / Chuẩn bị ngay trong ngày)')).toBeTruthy()
    expect(screen.getByText('2 ngày (Tiêu chuẩn sàn DHMQ)')).toBeTruthy()
    expect(screen.getByText('3 ngày (Mức tối đa cho phép)')).toBeTruthy()
    expect(screen.queryByText(/7 ngày \(Hàng đặt trước/)).toBeNull()
  })

  it('lưu tuần tự, echo logoUploadId/bannerUploadId cũ, cho phép xóa trắng returnPolicy và invalidate mine + my-shops', async () => {
    const user = userEvent.setup()
    const callOrder: string[] = []
    let resolveUpdateShop: (() => void) | undefined
    updateShopMutateAsync.mockImplementation(
      () =>
        new Promise((resolve) => {
          callOrder.push('updateShop:start')
          resolveUpdateShop = () => {
            callOrder.push('updateShop:end')
            resolve({ status: 200, data: {} })
          }
        }),
    )
    updateProfileMutateAsync.mockImplementation(async () => {
      callOrder.push('updateProfile:start')
      return { status: 200, data: {} }
    })

    const { invalidateSpy } = renderProfile()

    const returnPolicyField = screen.getByLabelText('Chính sách đổi trả riêng của Shop')
    await user.clear(returnPolicyField)
    await user.click(screen.getByRole('button', { name: 'Lưu hồ sơ shop' }))

    expect(updateShopMutateAsync).toHaveBeenCalledTimes(1)
    expect(updateShopMutateAsync).toHaveBeenCalledWith({
      id: 'shop-uuid-123',
      data: {
        name: 'nét Concept',
        description: 'Thời trang thiết kế hiện đại',
        logoUploadId: 'logo-id-1',
        bannerUploadId: 'banner-id-1',
      },
    })
    // updateProfile chưa được gọi khi updateShop chưa xong (tuần tự, không Promise.all)
    expect(updateProfileMutateAsync).not.toHaveBeenCalled()

    resolveUpdateShop?.()

    await waitFor(() => {
      expect(updateProfileMutateAsync).toHaveBeenCalledTimes(1)
    })
    expect(callOrder).toEqual(['updateShop:start', 'updateShop:end', 'updateProfile:start'])
    expect(updateProfileMutateAsync).toHaveBeenCalledWith({
      id: 'shop-uuid-123',
      data: {
        phone: '0901234567',
        address: '123 Phố Huế, Hà Nội',
        returnPolicy: '',
        processingDays: 2,
        bankName: 'Techcombank',
        bankAccount: '1903123456789',
        bankHolder: 'NGUYEN VAN A',
        workingHours: '08:30 - 21:30',
      },
    })
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['getMine'] })
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['getMyShops'] })
    })
  })

  it('bấm Bỏ ảnh logo sẽ gửi logoUploadId: null nhưng vẫn giữ bannerUploadId cũ', async () => {
    const user = userEvent.setup()
    renderProfile()

    const removeButtons = screen.getAllByRole('button', { name: /Bỏ ảnh/i })
    await user.click(removeButtons[0])
    await user.click(screen.getByRole('button', { name: 'Lưu hồ sơ shop' }))

    await waitFor(() => {
      expect(updateShopMutateAsync).toHaveBeenCalledWith({
        id: 'shop-uuid-123',
        data: {
          name: 'nét Concept',
          description: 'Thời trang thiết kế hiện đại',
          logoUploadId: null,
          bannerUploadId: 'banner-id-1',
        },
      })
    })
  })

  it('chặn lưu khi đổi số tài khoản ngân hàng mà chưa tra cứu lại Napas, cho lưu sau khi xác thực Napas', async () => {
    const user = userEvent.setup()
    renderProfile()

    const accountInput = screen.getByLabelText(/Số tài khoản ngân hàng/i) as HTMLInputElement
    const holderInput = screen.getByLabelText(/Tên chủ tài khoản/i) as HTMLInputElement
    const saveBtn = screen.getByRole('button', { name: 'Lưu hồ sơ shop' }) as HTMLButtonElement

    expect(holderInput.readOnly).toBe(true)

    await user.clear(accountInput)
    await user.type(accountInput, '190399998888')

    expect(holderInput.value).toBe('')
    expect(saveBtn.disabled).toBe(true)
    expect(screen.getByRole('alert').textContent).toContain('Tra cứu Napas')

    await user.click(screen.getByRole('button', { name: 'Tra cứu Napas' }))

    await waitFor(() => {
      expect(lookupAccountMutateAsync).toHaveBeenCalledWith({
        data: { bin: '970407', accountNumber: '190399998888' },
      })
    })
    expect(holderInput.value).toBe('NGUYEN VAN A')
    expect(saveBtn.disabled).toBe(false)

    await user.click(saveBtn)
    await waitFor(() => {
      expect(updateProfileMutateAsync).toHaveBeenCalledTimes(1)
    })
  })
})
