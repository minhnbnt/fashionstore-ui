// @vitest-environment happy-dom
import { useListBanks, useLookupAccount } from '@generated/endpoints/banks/banks'
import { useListProvinces, useListWards } from '@generated/endpoints/locations/locations'
import {
  useGetShopRegistration,
  useRegister,
  useResubmitShop,
} from '@generated/endpoints/shops/shops'
import { useUpsert } from '@generated/endpoints/users/users'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { ApiError } from '@/lib/api/apiFetch'

import ShopKycRegistrationModal from './ShopKycRegistrationModal'

import type { BankResponse } from '@generated/model/bankResponse'
import type { ShopRegistrationResponse } from '@generated/model/shopRegistrationResponse'

vi.mock('@generated/endpoints/banks/banks', () => ({
  useListBanks: vi.fn(),
  useLookupAccount: vi.fn(),
}))

vi.mock('@generated/endpoints/shops/shops', () => ({
  getGetShopRegistrationQueryKey: vi.fn((id: string) => [`/api/shops/${id}/registration`]),
  useGetShopRegistration: vi.fn(),
  useRegister: vi.fn(),
  useResubmitShop: vi.fn(),
}))

vi.mock('@generated/endpoints/users/users', () => ({
  useUpsert: vi.fn(),
}))

vi.mock('@generated/endpoints/locations/locations', () => ({
  useListProvinces: vi.fn(),
  useListWards: vi.fn(),
}))

const MOCK_BANKS: BankResponse[] = [
  {
    id: 'bank-vcb',
    name: 'Ngân hàng TMCP Ngoại thương Việt Nam',
    code: 'VCB',
    bin: '970436',
    shortName: 'Vietcombank',
    logo: undefined,
    lookupSupported: true,
  },
  {
    id: 'bank-tcb',
    name: 'Ngân hàng TMCP Kỹ thương Việt Nam',
    code: 'TCB',
    bin: '970407',
    shortName: 'Techcombank',
    logo: undefined,
    lookupSupported: true,
  },
]

const MOCK_REGISTRATION: ShopRegistrationResponse = {
  id: 'shop-edit-1',
  name: 'Nét Boutique',
  slug: 'net-boutique-4f2a',
  description: 'Chuyên thời trang thiết kế chính hãng',
  logoUrl: 'https://cdn.test/logo.png',
  logoUploadId: 'up-logo-1',
  bannerUrl: 'https://cdn.test/banner.png',
  bannerUploadId: 'up-banner-1',
  phone: '0912345678',
  address: '123 Phố Huế, Phường Bùi Thị Xuân, Thành phố Hà Nội',
  sellerType: 'INDIVIDUAL',
  legalName: 'NGUYỄN VĂN A',
  idNumber: '001202001234',
  idIssuedDate: '15/08/2021',
  idIssuedPlace: 'Cục Cảnh sát QLHC về TTXH',
  taxCode: '8392019281',
  idFrontUrl: 'https://cdn.test/front.png',
  idFrontUploadId: 'up-front-1',
  idBackUrl: 'https://cdn.test/back.png',
  idBackUploadId: 'up-back-1',
  idSelfieUrl: 'https://cdn.test/selfie.png',
  idSelfieUploadId: 'up-selfie-1',
  businessCertUrl: 'https://cdn.test/cert.png',
  businessCertUploadId: 'up-cert-1',
  bankName: 'Techcombank',
  bankAccount: '19030012345678',
  bankHolder: 'NGUYEN VAN A',
  status: 'REJECTED',
  statusReason: 'Ảnh CCCD mặt trước bị mờ',
  kycStatus: 'REJECTED',
  kycRejectionReason: 'Ảnh bị chói sáng',
}

let upsertMutateAsync: ReturnType<typeof vi.fn>
let registerMutateAsync: ReturnType<typeof vi.fn>
let resubmitMutateAsync: ReturnType<typeof vi.fn>
let lookupMutateAsync: ReturnType<typeof vi.fn>
let registrationRefetch: ReturnType<typeof vi.fn>

beforeEach(() => {
  upsertMutateAsync = vi.fn().mockResolvedValue({ status: 200, data: {} })
  registerMutateAsync = vi.fn().mockResolvedValue({ status: 201, data: {} })
  resubmitMutateAsync = vi.fn().mockResolvedValue({ status: 200, data: {} })
  lookupMutateAsync = vi.fn().mockResolvedValue({
    status: 200,
    data: { accountName: 'NGUYEN VAN A' },
  })
  registrationRefetch = vi.fn().mockResolvedValue({ status: 200, data: MOCK_REGISTRATION })

  vi.mocked(useListBanks).mockReturnValue({
    data: { status: 200, data: MOCK_BANKS },
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useListBanks>)

  vi.mocked(useLookupAccount).mockReturnValue({
    mutateAsync: lookupMutateAsync,
    isPending: false,
  } as unknown as ReturnType<typeof useLookupAccount>)

  vi.mocked(useUpsert).mockReturnValue({
    mutateAsync: upsertMutateAsync,
    isPending: false,
  } as unknown as ReturnType<typeof useUpsert>)

  vi.mocked(useRegister).mockReturnValue({
    mutateAsync: registerMutateAsync,
    isPending: false,
  } as unknown as ReturnType<typeof useRegister>)

  vi.mocked(useResubmitShop).mockReturnValue({
    mutateAsync: resubmitMutateAsync,
    isPending: false,
  } as unknown as ReturnType<typeof useResubmitShop>)

  vi.mocked(useGetShopRegistration).mockReturnValue({
    data: { status: 200, data: MOCK_REGISTRATION },
    isPending: false,
    isError: false,
    error: null,
    refetch: registrationRefetch,
  } as unknown as ReturnType<typeof useGetShopRegistration>)

  vi.mocked(useListProvinces).mockReturnValue({
    data: { status: 200, data: [] },
    isPending: false,
  } as unknown as ReturnType<typeof useListProvinces>)

  vi.mocked(useListWards).mockReturnValue({
    data: { status: 200, data: [] },
    isPending: false,
  } as unknown as ReturnType<typeof useListWards>)
})

afterEach(cleanup)

function renderModal(props?: {
  editShopId?: string | null
  onClose?: () => void
  onSuccess?: () => void
}) {
  const queryClient = new QueryClient()
  const onClose = props?.onClose ?? vi.fn()
  const onSuccess = props?.onSuccess ?? vi.fn()

  return {
    onClose,
    onSuccess,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ShopKycRegistrationModal
          isOpen={true}
          userEmail="owner@shop.test"
          editShopId={props?.editShopId}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      </QueryClientProvider>,
    ),
  }
}

describe('ShopKycRegistrationModal (edit & resubmit mode)', () => {
  it('điền sẵn toàn bộ hồ sơ, hiển thị lý do từ chối và giữ nguyên slug khi đổi tên shop', async () => {
    const user = userEvent.setup()
    renderModal({ editShopId: 'shop-edit-1' })

    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('Cập nhật & Nộp lại Hồ sơ Gian hàng')
    expect(dialog.textContent).toContain(
      'Yêu cầu chỉnh sửa từ quản trị viên: Ảnh CCCD mặt trước bị mờ',
    )
    expect(dialog.textContent).toContain(
      'Đường dẫn gian hàng được giữ cố định, không thay đổi khi nộp lại hồ sơ.',
    )

    const nameInput = document.getElementById('input-shop-name') as HTMLInputElement
    const slugInput = document.getElementById('input-shop-slug') as HTMLInputElement
    const phoneInput = document.getElementById('input-shop-phone') as HTMLInputElement
    const descInput = document.getElementById('input-shop-desc') as HTMLTextAreaElement

    expect(nameInput.value).toBe('Nét Boutique')
    expect(slugInput.value).toBe('net-boutique-4f2a')
    expect(phoneInput.value).toBe('0912345678')
    expect(descInput.value).toBe('Chuyên thời trang thiết kế chính hãng')

    await user.clear(nameInput)
    await user.type(nameInput, 'Nét Boutique Bản Mới')

    expect(nameInput.value).toBe('Nét Boutique Bản Mới')
    expect(slugInput.value).toBe('net-boutique-4f2a')

    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    const legalNameInput = document.getElementById('input-legal-name') as HTMLInputElement
    const idNumberInput = document.getElementById('input-id-number') as HTMLInputElement
    expect(legalNameInput.value).toBe('NGUYỄN VĂN A')
    expect(idNumberInput.value).toBe('001202001234')
    expect(screen.getByRole('button', { name: 'Bỏ ảnh giấy phép' })).toBeTruthy()
  })

  it('bỏ qua Napas ở Bước 3 khi không đổi ngân hàng/STK và nộp lại bằng useResubmitShop không kèm slug', async () => {
    const user = userEvent.setup()
    const { onSuccess } = renderModal({ editShopId: 'shop-edit-1' })

    const nameInput = document.getElementById('input-shop-name') as HTMLInputElement
    await user.clear(nameInput)
    await user.type(nameInput, 'Nét Boutique Cập Nhật')

    // Bước 1 -> Bước 2
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    // Bỏ ảnh giấy phép kinh doanh tùy chọn
    await user.click(screen.getByRole('button', { name: 'Bỏ ảnh giấy phép' }))
    expect(screen.queryByRole('button', { name: 'Bỏ ảnh giấy phép' })).toBeNull()

    // Bước 2 -> Bước 3
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    const bankAccountInput = document.getElementById('input-bank-account') as HTMLInputElement
    const bankHolderInput = document.getElementById('input-bank-holder') as HTMLInputElement
    expect(bankAccountInput.value).toBe('19030012345678')
    expect(bankHolderInput.value).toBe('NGUYEN VAN A')
    expect(lookupMutateAsync).not.toHaveBeenCalled()

    const nextFromStep3 = screen.getByRole('button', { name: 'Tiếp tục' }) as HTMLButtonElement
    expect(nextFromStep3.disabled).toBe(false)

    // Bước 3 -> Bước 4
    await user.click(nextFromStep3)

    const submitButton = screen.getByRole('button', {
      name: 'Cập nhật & Nộp lại hồ sơ',
    }) as HTMLButtonElement
    expect(submitButton.disabled).toBe(true)

    await user.click(document.getElementById('pledge-genuine') as HTMLInputElement)
    await user.click(document.getElementById('pledge-legal') as HTMLInputElement)
    await user.click(document.getElementById('pledge-tax') as HTMLInputElement)
    expect(submitButton.disabled).toBe(false)

    await user.click(submitButton)

    expect(resubmitMutateAsync).toHaveBeenCalledTimes(1)
    const callArg = resubmitMutateAsync.mock.calls[0][0] as {
      id: string
      data: Record<string, unknown>
    }
    expect(callArg.id).toBe('shop-edit-1')
    expect('slug' in callArg.data).toBe(false)
    expect(callArg.data).toEqual({
      name: 'Nét Boutique Cập Nhật',
      description: 'Chuyên thời trang thiết kế chính hãng',
      logoUploadId: 'up-logo-1',
      bannerUploadId: 'up-banner-1',
      phone: '0912345678',
      address: '123 Phố Huế, Phường Bùi Thị Xuân, Thành phố Hà Nội',
      sellerType: 'INDIVIDUAL',
      legalName: 'NGUYỄN VĂN A',
      idNumber: '001202001234',
      idIssuedDate: '15/08/2021',
      idIssuedPlace: 'Cục Cảnh sát QLHC về TTXH',
      taxCode: '8392019281',
      idFrontUploadId: 'up-front-1',
      idBackUploadId: 'up-back-1',
      idSelfieUploadId: 'up-selfie-1',
      businessCertUploadId: null,
      bankName: 'Techcombank',
      bankAccount: '19030012345678',
      bankHolder: 'NGUYEN VAN A',
    })
    expect(registerMutateAsync).not.toHaveBeenCalled()
    expect(upsertMutateAsync).not.toHaveBeenCalled()
    expect(lookupMutateAsync).not.toHaveBeenCalled()
    expect(onSuccess).toHaveBeenCalledTimes(1)
  })

  it('bắt buộc tra cứu lại Napas ở Bước 3 khi thay đổi số tài khoản ngân hàng', async () => {
    const user = userEvent.setup()
    renderModal({ editShopId: 'shop-edit-1' })

    // Bước 1 -> 2 -> 3
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    const bankAccountInput = document.getElementById('input-bank-account') as HTMLInputElement
    const bankHolderInput = document.getElementById('input-bank-holder') as HTMLInputElement
    const nextButton = screen.getByRole('button', { name: 'Tiếp tục' }) as HTMLButtonElement

    await user.clear(bankAccountInput)
    await user.type(bankAccountInput, '999988887777')

    expect(bankHolderInput.value).toBe('')
    expect(nextButton.disabled).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Tra cứu Napas' }))

    expect(lookupMutateAsync).toHaveBeenCalledTimes(1)
    expect(lookupMutateAsync).toHaveBeenCalledWith({
      data: {
        bin: '970407',
        accountNumber: '999988887777',
      },
    })
    expect(bankHolderInput.value).toBe('NGUYEN VAN A')
    expect(nextButton.disabled).toBe(false)
  })

  it('chặn Bước 3 khi đổi họ tên CCCD ở Bước 2 khiến tên chủ tài khoản không còn trùng khớp', async () => {
    const user = userEvent.setup()
    renderModal({ editShopId: 'shop-edit-1' })

    // Bước 1 -> Bước 2
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    const legalNameInput = document.getElementById('input-legal-name') as HTMLInputElement
    await user.clear(legalNameInput)
    await user.type(legalNameInput, 'TRẦN THỊ B')

    // Bước 2 -> Bước 3
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('phải trùng khớp 100% với Họ và tên trên CCCD')
    const nextButton = screen.getByRole('button', { name: 'Tiếp tục' }) as HTMLButtonElement
    expect(nextButton.disabled).toBe(true)
  })

  it('hiển thị trạng thái lỗi khi tải hồ sơ thất bại và gọi refetch khi bấm Thử lại', async () => {
    const user = userEvent.setup()
    vi.mocked(useGetShopRegistration).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new ApiError(500, 'Không thể kết nối máy chủ hồ sơ'),
      refetch: registrationRefetch,
    } as unknown as ReturnType<typeof useGetShopRegistration>)

    renderModal({ editShopId: 'shop-edit-1' })

    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('Cập nhật & Nộp lại Hồ sơ Gian hàng')
    expect(dialog.textContent).toContain('Không thể kết nối máy chủ hồ sơ')

    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(registrationRefetch).toHaveBeenCalledTimes(1)
  })

  it('giữ nguyên sellerType CORPORATE khi nộp lại và cấu hình staleTime: 0 để luôn tải hồ sơ mới', async () => {
    const user = userEvent.setup()
    vi.mocked(useGetShopRegistration).mockReturnValue({
      data: {
        status: 200,
        data: {
          ...MOCK_REGISTRATION,
          sellerType: 'CORPORATE',
        },
      },
      isPending: false,
      isFetching: false,
      isError: false,
      refetch: registrationRefetch,
    } as unknown as ReturnType<typeof useGetShopRegistration>)

    renderModal({ editShopId: 'shop-edit-1' })

    const registrationCall = vi.mocked(useGetShopRegistration).mock.calls[0]
    expect(registrationCall?.[0]).toBe('shop-edit-1')
    expect(registrationCall?.[1]?.query?.enabled).toBe(true)
    expect(registrationCall?.[1]?.query?.staleTime).toBe(0)
    expect(registrationCall?.[1]?.query?.refetchOnMount).toBe('always')

    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    await user.click(document.getElementById('pledge-genuine') as HTMLInputElement)
    await user.click(document.getElementById('pledge-legal') as HTMLInputElement)
    await user.click(document.getElementById('pledge-tax') as HTMLInputElement)
    await user.click(screen.getByRole('button', { name: 'Cập nhật & Nộp lại hồ sơ' }))

    expect(resubmitMutateAsync).toHaveBeenCalledTimes(1)
    const callArg = resubmitMutateAsync.mock.calls[0][0] as {
      id: string
      data: Record<string, unknown>
    }
    expect(callArg.data.sellerType).toBe('CORPORATE')
  })

  it('chặn Bước 2 khi ngày cấp CCCD không đúng định dạng dd/MM/yyyy', async () => {
    const user = userEvent.setup()
    renderModal({ editShopId: 'shop-edit-1' })

    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    const dateInput = document.getElementById('input-id-date') as HTMLInputElement
    await user.clear(dateInput)
    await user.type(dateInput, '15-08-2021')

    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    const errBox = document.getElementById('shop-registration-error')
    expect(errBox?.textContent).toContain('dd/MM/yyyy')
    // Vẫn đang ở Bước 2 (chưa chuyển sang Bước 3)
    expect(document.getElementById('input-id-date')).not.toBeNull()
  })

  it('ánh xạ lỗi 409 từ backend sang thông báo tiếng Việt khi nộp lại hồ sơ', async () => {
    const user = userEvent.setup()
    resubmitMutateAsync.mockRejectedValueOnce(
      new ApiError(409, 'Only rejected shops can be resubmitted'),
    )
    renderModal({ editShopId: 'shop-edit-1' })

    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    await user.click(document.getElementById('pledge-genuine') as HTMLInputElement)
    await user.click(document.getElementById('pledge-legal') as HTMLInputElement)
    await user.click(document.getElementById('pledge-tax') as HTMLInputElement)
    await user.click(screen.getByRole('button', { name: 'Cập nhật & Nộp lại hồ sơ' }))

    const errBox = document.getElementById('shop-registration-error')
    expect(errBox?.textContent).toContain('không còn ở trạng thái bị từ chối')
    expect(errBox?.textContent).not.toContain('Only rejected shops')
  })

  it('chặn Bước 2 khi ngày cấp CCCD không hợp lệ trên lịch, ở tương lai, hoặc trước năm sinh', async () => {
    const user = userEvent.setup()
    renderModal({ editShopId: 'shop-edit-1' })

    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    const dateInput = document.getElementById('input-id-date') as HTMLInputElement
    await user.clear(dateInput)
    await user.type(dateInput, '31/02/2021')
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    expect(document.getElementById('shop-registration-error')?.textContent).toContain(
      'không hợp lệ',
    )

    const tomorrow = new Date(Date.now() + 86_400_000)
    const tomorrowStr = `${String(tomorrow.getDate()).padStart(2, '0')}/${String(
      tomorrow.getMonth() + 1,
    ).padStart(2, '0')}/${tomorrow.getFullYear()}`
    await user.clear(dateInput)
    await user.type(dateInput, tomorrowStr)
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    expect(document.getElementById('shop-registration-error')?.textContent).toContain('tương lai')

    await user.clear(dateInput)
    await user.type(dateInput, '01/01/2001')
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    expect(document.getElementById('shop-registration-error')?.textContent).toContain('năm sinh')
  })

  it('cho phép chọn loại hình CORPORATE và nhận file PDF cho giấy phép kinh doanh', async () => {
    const user = userEvent.setup()
    renderModal({ editShopId: 'shop-edit-1' })

    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    const sellerTypeSelect = document.getElementById('input-seller-type') as HTMLSelectElement
    expect(sellerTypeSelect).not.toBeNull()
    await user.selectOptions(sellerTypeSelect, 'CORPORATE')

    const businessCertInput = document.getElementById('upload-business-cert') as HTMLInputElement
    expect(businessCertInput.accept).toContain('application/pdf')

    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    await user.click(document.getElementById('pledge-genuine') as HTMLInputElement)
    await user.click(document.getElementById('pledge-legal') as HTMLInputElement)
    await user.click(document.getElementById('pledge-tax') as HTMLInputElement)
    await user.click(screen.getByRole('button', { name: 'Cập nhật & Nộp lại hồ sơ' }))

    expect(resubmitMutateAsync).toHaveBeenCalledTimes(1)
    const callArg = resubmitMutateAsync.mock.calls[0][0] as {
      id: string
      data: Record<string, unknown>
    }
    expect(callArg.data.sellerType).toBe('CORPORATE')
  })

  it('hiển thị chỉ báo PDF khi businessCertUrl là file PDF', async () => {
    const user = userEvent.setup()
    vi.mocked(useGetShopRegistration).mockReturnValue({
      data: {
        status: 200,
        data: {
          ...MOCK_REGISTRATION,
          businessCertUrl: 'https://cdn.test/kyc/owner/cert.pdf?X-Amz-Signature=abc',
        },
      },
      isPending: false,
      isFetching: false,
      isError: false,
      refetch: registrationRefetch,
    } as unknown as ReturnType<typeof useGetShopRegistration>)

    renderModal({ editShopId: 'shop-edit-1' })
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    expect(screen.getByText(/PDF/i)).toBeTruthy()
  })
})

describe('ShopKycRegistrationModal (new registration mode)', () => {
  it('cho phép chọn sellerType CORPORATE khi đăng ký mới và gửi đúng sellerType', async () => {
    const user = userEvent.setup()
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)
    const uploadMod = await import('@/lib/api/uploadImage')
    vi.spyOn(uploadMod, 'uploadImage').mockResolvedValue('up-img-mock')
    vi.spyOn(uploadMod, 'uploadKycDocument').mockResolvedValue('up-pdf-mock')

    const { onSuccess } = renderModal({ editShopId: null })

    await user.type(document.getElementById('input-shop-name') as HTMLInputElement, 'Corp Shop')
    await user.type(document.getElementById('input-shop-phone') as HTMLInputElement, '0912345678')
    await user.type(document.getElementById('input-shop-detail') as HTMLInputElement, '123 Phố Huế')
    await user.type(
      document.getElementById('input-shop-desc') as HTMLTextAreaElement,
      'Thời trang doanh nghiệp',
    )
    await user.upload(
      document.getElementById('upload-shop-logo') as HTMLInputElement,
      new File(['x'], 'logo.png', { type: 'image/png' }),
    )
    await user.upload(
      document.getElementById('upload-shop-banner') as HTMLInputElement,
      new File(['x'], 'banner.png', { type: 'image/png' }),
    )
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    await user.selectOptions(
      document.getElementById('input-seller-type') as HTMLSelectElement,
      'CORPORATE',
    )
    await user.type(document.getElementById('input-legal-name') as HTMLInputElement, 'NGUYEN VAN A')
    await user.type(document.getElementById('input-id-number') as HTMLInputElement, '001202001234')
    await user.type(document.getElementById('input-id-date') as HTMLInputElement, '15/08/2021')
    await user.type(document.getElementById('input-id-place') as HTMLInputElement, 'Cuc QLHC')
    await user.upload(
      document.getElementById('upload-id-front') as HTMLInputElement,
      new File(['x'], 'front.png', { type: 'image/png' }),
    )
    await user.upload(
      document.getElementById('upload-id-back') as HTMLInputElement,
      new File(['x'], 'back.png', { type: 'image/png' }),
    )
    await user.upload(
      document.getElementById('upload-id-selfie') as HTMLInputElement,
      new File(['x'], 'selfie.png', { type: 'image/png' }),
    )
    await user.upload(
      document.getElementById('upload-business-cert') as HTMLInputElement,
      new File(['%PDF'], 'cert.pdf', { type: 'application/pdf' }),
    )
    expect(uploadMod.uploadKycDocument).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    await user.type(document.getElementById('input-bank-account') as HTMLInputElement, '0123456789')
    await user.click(screen.getByRole('button', { name: 'Tra cứu Napas' }))
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    await user.click(document.getElementById('pledge-genuine') as HTMLInputElement)
    await user.click(document.getElementById('pledge-legal') as HTMLInputElement)
    await user.click(document.getElementById('pledge-tax') as HTMLInputElement)
    await user.click(screen.getByRole('button', { name: 'Nộp hồ sơ eKYC & Mở shop' }))

    expect(registerMutateAsync).toHaveBeenCalledTimes(1)
    const arg = registerMutateAsync.mock.calls[0][0] as { data: Record<string, unknown> }
    expect(arg.data.sellerType).toBe('CORPORATE')
    expect(arg.data.businessCertUploadId).toBe('up-pdf-mock')
    expect(onSuccess).toHaveBeenCalledTimes(1)

    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
})
