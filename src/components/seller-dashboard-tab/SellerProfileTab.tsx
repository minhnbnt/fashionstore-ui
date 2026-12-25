import { useState } from 'react'

import { useListBanks, useLookupAccount } from '@generated/endpoints/banks/banks'
import { getGetMyShopsQueryKey } from '@generated/endpoints/seller-staff-roles/seller-staff-roles'
import {
  getMineQueryKey,
  useGetShopRegistration,
  useUpdate2,
  useUpdateProfile,
} from '@generated/endpoints/shops/shops'
import {
  ArrowClockwise,
  Bank,
  CheckCircle,
  CircleNotch,
  Clock,
  FloppyDisk,
  IdentificationBadge,
  MapPin,
  ShieldCheck,
  ShieldWarning,
  Storefront,
  Warning,
} from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'

import ImageUploadField from '@/components/admin/fields/ImageUploadField'
import LocationAddressSelector from '@/components/common/LocationAddressSelector'
import BankSearchSelector from '@/components/seller/BankSearchSelector'
import RichTextEditor from '@/components/ui/RichTextEditor'
import { apiErrorText, takeData } from '@/lib/api/apiAdapters'
import { splitFullAddress } from '@/lib/format'
import { notify } from '@/lib/notifications'
import { normalizePersonName } from '@/lib/shop/personName'

import type { BankResponse } from '@/types/bank'
import type { ShopProfileData } from '@/types/seller'

interface SellerProfileTabProps {
  shopId: string
  profile: ShopProfileData
}

function findMatchingBankBin(banks: BankResponse[], bankName: string): string {
  const normalized = bankName.trim().toLowerCase()
  if (normalized === '') {
    return ''
  }
  for (const b of banks) {
    if (
      (b.shortName ?? '').toLowerCase() === normalized ||
      (b.code ?? '').toLowerCase() === normalized ||
      (b.name ?? '').toLowerCase() === normalized ||
      (b.bin ?? '').toLowerCase() === normalized
    ) {
      return b.bin ?? ''
    }
  }
  return ''
}

export function SellerProfileTab({ shopId, profile }: SellerProfileTabProps) {
  const queryClient = useQueryClient()
  const [formData, setFormData] = useState<ShopProfileData>(profile)
  // Echo uploadId cũ để giữ nguyên logo/banner; upload ảnh mới → id mới; bấm "Bỏ ảnh" → null (xóa).
  const [logoUploadId, setLogoUploadId] = useState<string | null>(profile.logoUploadId ?? null)
  const [bannerUploadId, setBannerUploadId] = useState<string | null>(
    profile.bannerUploadId ?? null,
  )
  const [logoUploading, setLogoUploading] = useState(false)
  const [bannerUploading, setBannerUploading] = useState(false)
  const [bankLookupLoading, setBankLookupLoading] = useState(false)
  const [bankLookupError, setBankLookupError] = useState<string | null>(null)
  const [isNapasVerified, setIsNapasVerified] = useState(
    profile.bankName.trim() !== '' &&
      profile.bankAccount.trim() !== '' &&
      profile.bankHolder.trim() !== '',
  )

  const banksQuery = useListBanks()
  const lookupAccountMutation = useLookupAccount()
  let banks: BankResponse[] = []
  if (banksQuery.data !== undefined) {
    const rawBanks = takeData(banksQuery.data)
    if (Array.isArray(rawBanks)) {
      banks = rawBanks
    }
  }
  const selectedBankBin = findMatchingBankBin(banks, formData.bankName)

  const registrationQuery = useGetShopRegistration(shopId, {
    query: { enabled: shopId !== '' },
  })
  let legalName = ''
  if (registrationQuery.data !== undefined) {
    try {
      const reg = takeData(registrationQuery.data)
      if (reg.legalName !== null && reg.legalName !== undefined) {
        legalName = reg.legalName.trim()
      }
    } catch {
      legalName = ''
    }
  }

  const hasLegalName = legalName !== ''
  const normalizedLegalName = normalizePersonName(legalName)
  const normalizedBankHolder = normalizePersonName(formData.bankHolder)
  const bankChanged =
    formData.bankName.trim() !== profile.bankName.trim() ||
    formData.bankAccount.trim() !== profile.bankAccount.trim() ||
    formData.bankHolder.trim() !== profile.bankHolder.trim()
  const requiresNapasReverify = bankChanged && !isNapasVerified
  const isBankHolderMatch =
    hasLegalName && normalizedBankHolder !== '' && normalizedBankHolder === normalizedLegalName
  const isBankHolderMismatch =
    hasLegalName &&
    formData.bankHolder.trim() !== '' &&
    normalizedBankHolder !== normalizedLegalName

  async function handleLookupAccount() {
    const acc = formData.bankAccount.trim()
    if (selectedBankBin === '' || acc.length < 6) {
      return
    }
    setBankLookupLoading(true)
    setBankLookupError(null)
    try {
      const res = await lookupAccountMutation.mutateAsync({
        data: { bin: selectedBankBin, accountNumber: acc },
      })
      const data = takeData(res)
      if (data.accountName) {
        setFormData((prev) => ({ ...prev, bankHolder: data.accountName ?? '' }))
        setIsNapasVerified(true)
      }
    } catch (err: unknown) {
      setIsNapasVerified(false)
      setBankLookupError(
        apiErrorText(
          err,
          'Không tìm thấy tài khoản tại ngân hàng đã chọn. Vui lòng kiểm tra lại số tài khoản.',
        ),
      )
    } finally {
      setBankLookupLoading(false)
    }
  }

  const updateProfileMutation = useUpdateProfile()
  const updateShopMutation = useUpdate2()

  const isSaving = updateShopMutation.isPending || updateProfileMutation.isPending
  const isUploading = logoUploading || bannerUploading
  const isBusy = isSaving || isUploading

  function handleSaveProfile(next: ShopProfileData) {
    const returnPolicy = next.returnPolicy ?? ''

    const saveTask = async () => {
      await updateShopMutation.mutateAsync({
        id: shopId,
        data: {
          name: next.shopName,
          description: next.bio,
          logoUploadId,
          bannerUploadId,
        },
      })
      await updateProfileMutation.mutateAsync({
        id: shopId,
        data: {
          phone: next.phone,
          address: next.pickupAddress,
          returnPolicy,
          processingDays: next.daysToShip,
          bankName: next.bankName,
          bankAccount: next.bankAccount,
          bankHolder: next.bankHolder,
          workingHours: next.workingHours,
        },
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getMineQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetMyShopsQueryKey() }),
      ])
    }

    void notify
      .promise(saveTask(), {
        loading: 'Đang lưu hồ sơ gian hàng...',
        success: 'Cập nhật thông tin hồ sơ Shop & Cấu hình vận hành thành công!',
        error: function (err: unknown) {
          const raw = apiErrorText(err, '')
          if (raw.includes('match ID card') || raw.includes('CCCD')) {
            return 'Tên chủ tài khoản ngân hàng phải trùng khớp với Họ và tên trên CCCD.'
          }
          return notify.safeErrorMessage(
            err,
            'shops',
            'Không thể lưu hồ sơ gian hàng. Vui lòng thử lại.',
          )
        },
      })
      .catch(function () {
        // Đã hiển thị thông báo lỗi qua notify.promise
      })
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (isBusy) return
    if (requiresNapasReverify) {
      notify.error('Vui lòng tra cứu và xác thực Napas 24/7 khi thay đổi tài khoản ngân hàng.')
      return
    }
    if (isBankHolderMismatch) {
      notify.error(
        `Tên chủ tài khoản ngân hàng phải trùng khớp với Họ và tên trên CCCD (${legalName}).`,
      )
      return
    }
    handleSaveProfile(formData)
  }

  let returnPolicyValue = ''
  if (formData.returnPolicy !== undefined && formData.returnPolicy !== null) {
    returnPolicyValue = formData.returnPolicy
  }

  const isVerified = formData.isVerified === true

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Top Header Card */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-zinc-200/80 bg-white/80 p-5 shadow-sm md:flex-row md:items-center dark:border-white/10 dark:bg-[#11182a]">
        <div>
          <div className="flex items-center gap-2">
            <Storefront size={24} className="text-blue-700 dark:text-sky-300" />
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100">
              Hồ Sơ Shop & Định Danh (Shop Profile & KYC)
            </h2>
          </div>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Quản lý tên shop, logo, ảnh bìa, chính sách đổi trả, địa chỉ kho lấy hàng, thông tin tài
            khoản ngân hàng và chính sách vận hành.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={isBusy || isBankHolderMismatch || requiresNapasReverify}
            className="btn-primary flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isBusy && <CircleNotch size={16} className="animate-spin" />}
            {!isBusy && <FloppyDisk size={16} />}
            {isSaving && <span>Đang lưu...</span>}
            {!isSaving && isUploading && <span>Đang tải ảnh...</span>}
            {!isBusy && <span>Lưu hồ sơ shop</span>}
          </button>
        </div>
      </div>

      {/* Section 1: Basic Information */}
      <div className="space-y-5 rounded-3xl border border-zinc-200/80 bg-white/80 p-6 shadow-sm dark:border-white/10 dark:bg-[#11182a]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3 dark:border-white/10">
          <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-800 dark:text-zinc-100">
            <Storefront size={18} className="text-blue-700 dark:text-sky-300" />
            1. Thông tin cơ bản gian hàng
          </h3>
          {isVerified && (
            <div className="flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-300">
              <ShieldCheck size={14} weight="fill" />
              <span>Gian hàng đã xác thực eKYC DHMQ Mall</span>
            </div>
          )}
          {!isVerified && (
            <div className="flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300">
              <ShieldWarning size={14} weight="fill" />
              <span>Chờ xác thực eKYC</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="shopNameField"
              className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-200"
            >
              Tên gian hàng (Shop Name) *
            </label>
            <input
              id="shopNameField"
              type="text"
              required
              value={formData.shopName}
              onChange={(e) => setFormData({ ...formData, shopName: e.target.value })}
              className="w-full rounded-full border border-zinc-300 bg-white/80 px-3.5 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-white/15 dark:bg-white/10 dark:text-white"
            />
            <span className="mt-1 block text-[10px] text-zinc-400 dark:text-zinc-500">
              Tên hiển thị với người mua hàng.
            </span>
          </div>

          <div>
            <label
              htmlFor="slugField"
              className="mb-1 flex items-center justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-200"
            >
              <span>Đường dẫn Shop URL (Slug)</span>
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
                Chỉ xem
              </span>
            </label>
            <div className="flex items-center overflow-hidden rounded-full border border-zinc-200 bg-zinc-50 dark:border-white/10 dark:bg-white/5">
              <span className="border-r border-zinc-200 bg-zinc-100 px-3 py-2 text-xs text-zinc-500 select-none dark:border-white/10 dark:bg-white/10 dark:text-zinc-400">
                dhmq.vn/
              </span>
              <input
                id="slugField"
                type="text"
                readOnly
                value={formData.slug}
                className="w-full cursor-not-allowed bg-transparent px-3 py-2 text-xs text-zinc-500 focus:outline-none dark:text-zinc-400"
              />
            </div>
            <span className="mt-1 block text-[10px] text-zinc-400 dark:text-zinc-500">
              Đường dẫn cố định theo đăng ký ban đầu, không thể chỉnh sửa tại đây.
            </span>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="bioEditor"
              className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-200"
            >
              Mô tả Shop & Giới thiệu
            </label>
            <RichTextEditor
              id="bioEditor"
              value={formData.bio}
              onChange={(bio) => setFormData({ ...formData, bio })}
              placeholder="Giới thiệu về nét riêng của shop, phong cách thời trang, cam kết chất lượng..."
              rows={4}
            />
          </div>

          <div>
            <ImageUploadField
              label="Ảnh đại diện Shop (Avatar)"
              hint="Ảnh vuông tỉ lệ 1:1, tối đa 5MB. Định dạng JPG, PNG, WEBP."
              aspectClass="aspect-square max-w-[120px]"
              value={formData.logoUrl}
              onChange={(uploadId, previewUrl) => {
                setFormData((prev) => ({ ...prev, logoUrl: previewUrl }))
                setLogoUploadId(uploadId)
              }}
              onUploadingChange={setLogoUploading}
              optional
            />
          </div>

          <div>
            <ImageUploadField
              label="Ảnh bìa gian hàng (Banner)"
              hint="Tỉ lệ 3:1 (khuyên dùng 1200x400px), tối đa 5MB."
              aspectClass="aspect-[3/1] max-w-full"
              value={formData.bannerUrl}
              onChange={(uploadId, previewUrl) => {
                setFormData((prev) => ({ ...prev, bannerUrl: previewUrl }))
                setBannerUploadId(uploadId)
              }}
              onUploadingChange={setBannerUploading}
              optional
            />
          </div>

          <div className="space-y-2 md:col-span-2">
            <label
              htmlFor="returnPolicyField"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-200"
            >
              Chính sách đổi trả riêng của Shop
            </label>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/30 dark:bg-amber-950/20 dark:text-amber-200">
              <span className="font-semibold">Quy định tối thiểu của sàn:</span> Khách hàng được
              quyền đổi trả hàng trong vòng tối thiểu 7 ngày kể từ khi nhận kiện đối với sản phẩm bị
              lỗi do nhà sản xuất hoặc giao sai mẫu / kích thước. Chính sách riêng của Shop có thể
              kéo dài thời hạn (ví dụ 15 - 30 ngày) để tăng độ uy tín với khách hàng.
            </div>
            <textarea
              id="returnPolicyField"
              rows={3}
              value={returnPolicyValue}
              onChange={(e) => setFormData({ ...formData, returnPolicy: e.target.value })}
              placeholder="Nhập chi tiết điều kiện đổi trả, hoàn tiền, hỗ trợ đổi size của shop..."
              className="w-full rounded-2xl border border-zinc-300 bg-white/80 px-3.5 py-2.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-white/15 dark:bg-white/10 dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* Section 2: Warehouse Pickup & Shipping SLA */}
      <div className="space-y-5 rounded-3xl border border-zinc-200/80 bg-white/80 p-6 shadow-sm dark:border-white/10 dark:bg-[#11182a]">
        <div className="border-b border-zinc-100 pb-3 dark:border-white/10">
          <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-800 dark:text-zinc-100">
            <MapPin size={18} className="text-blue-700 dark:text-sky-300" />
            2. Địa chỉ lấy hàng & Thời gian chuẩn bị hàng (Warehouse & DTS)
          </h3>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Đơn vị vận chuyển sẽ đến địa chỉ này để lấy kiện hàng.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="phoneField"
              className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-200"
            >
              Số điện thoại liên hệ nhận hàng *
            </label>
            <input
              id="phoneField"
              type="tel"
              required
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className="w-full rounded-full border border-zinc-300 bg-white/80 px-3.5 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-white/15 dark:bg-white/10 dark:text-white"
            />
          </div>

          <div className="md:col-span-2">
            <LocationAddressSelector
              idPrefix="seller-profile"
              required
              value={formData.pickupAddress}
              onChange={(fullAddress) => {
                const parsed = splitFullAddress(fullAddress)
                setFormData({
                  ...formData,
                  pickupAddress: fullAddress,
                  city: parsed.province,
                })
              }}
            />
          </div>

          <div>
            <label
              htmlFor="daysToShipSelect"
              className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-200"
            >
              Thời gian chuẩn bị hàng (DTS - Days To Ship)
            </label>
            <select
              id="daysToShipSelect"
              value={formData.daysToShip}
              onChange={(e) => setFormData({ ...formData, daysToShip: Number(e.target.value) })}
              className="w-full rounded-full border border-zinc-300 bg-white px-3.5 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-white/15 dark:bg-[#0a0f1e] dark:text-white"
            >
              <option value={1}>1 ngày (Giao hàng hỏa tốc / Chuẩn bị ngay trong ngày)</option>
              <option value={2}>2 ngày (Tiêu chuẩn sàn DHMQ)</option>
              <option value={3}>3 ngày (Mức tối đa cho phép)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Section 3: Legal Identification & Bank Accounts */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* KYC Verification Card */}
        <div className="space-y-4 rounded-3xl border border-zinc-200/80 bg-white/80 p-6 shadow-sm dark:border-white/10 dark:bg-[#11182a]">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-2 dark:border-white/10">
            <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-800 dark:text-zinc-100">
              <IdentificationBadge size={18} className="text-blue-700 dark:text-sky-300" />
              3. Định danh pháp lý (KYC)
            </h3>
            {isVerified && (
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-300">
                ĐÃ DUYỆT
              </span>
            )}
            {!isVerified && (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300">
                CHỜ DUYỆT
              </span>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="businessTypeSelect"
                className="mb-1 flex items-center justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-200"
              >
                <span>Loại hình kinh doanh</span>
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
                  Chỉ xem
                </span>
              </label>
              <select
                id="businessTypeSelect"
                disabled
                value={formData.businessType}
                className="w-full cursor-not-allowed rounded-full border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs text-zinc-500 focus:outline-none dark:border-white/10 dark:bg-[#0a0f1e] dark:text-zinc-400"
              >
                <option value="INDIVIDUAL">Cá nhân (Căn cước công dân gắn chip)</option>
                <option value="BUSINESS">Hộ kinh doanh / Doanh nghiệp (Mã số thuế)</option>
              </select>
            </div>

            {hasLegalName && (
              <div>
                <label
                  htmlFor="legalNameReadonlyField"
                  className="mb-1 flex items-center justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-200"
                >
                  <span>Họ và tên chủ shop (theo CCCD)</span>
                  <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
                    Chỉ xem
                  </span>
                </label>
                <input
                  id="legalNameReadonlyField"
                  type="text"
                  readOnly
                  value={legalName}
                  className="w-full cursor-not-allowed rounded-full border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-bold text-zinc-700 uppercase focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-zinc-300"
                />
              </div>
            )}

            <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-3 text-[11px] leading-relaxed text-sky-900 dark:border-sky-900/40 dark:bg-sky-950/30 dark:text-sky-200">
              Thông tin pháp nhân (CCCD / mã số thuế) và loại hình kinh doanh được quản lý trong
              luồng eKYC đăng ký shop, không chỉnh sửa tại đây.
            </div>
          </div>
        </div>

        {/* Bank Account for Payouts */}
        <div className="space-y-4 rounded-3xl border border-zinc-200/80 bg-white/80 p-6 shadow-sm dark:border-white/10 dark:bg-[#11182a]">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-2 dark:border-white/10">
            <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-800 dark:text-zinc-100">
              <Bank size={18} className="text-blue-700 dark:text-sky-300" />
              4. Tài khoản ngân hàng nhận tiền
            </h3>
            <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:border-sky-900/40 dark:bg-sky-950/30 dark:text-sky-300">
              LIÊN KẾT CHÍNH
            </span>
          </div>

          <div className="space-y-3">
            <BankSearchSelector
              banks={banks}
              selectedBankBin={selectedBankBin}
              fallbackBankLabel={formData.bankName}
              idPrefix="seller-profile-bank"
              onSelectBank={(bank) => {
                const chosenName = bank.shortName || bank.name || bank.code || ''
                if (chosenName === formData.bankName) {
                  return
                }
                const matchesInitial = chosenName.trim() === profile.bankName.trim()
                setFormData({
                  ...formData,
                  bankName: chosenName,
                  bankHolder:
                    matchesInitial && formData.bankAccount.trim() === profile.bankAccount.trim()
                      ? profile.bankHolder
                      : '',
                })
                setIsNapasVerified(
                  matchesInitial &&
                    formData.bankAccount.trim() === profile.bankAccount.trim() &&
                    profile.bankHolder.trim() !== '',
                )
                setBankLookupError(null)
              }}
            />

            <div>
              <label
                htmlFor="bankAccountInput"
                className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-200"
              >
                Số tài khoản ngân hàng
              </label>
              <div className="relative">
                <input
                  id="bankAccountInput"
                  type="text"
                  value={formData.bankAccount}
                  onChange={(e) => {
                    const nextAcc = e.target.value
                    const matchesInitial =
                      nextAcc.trim() === profile.bankAccount.trim() &&
                      formData.bankName.trim() === profile.bankName.trim()
                    setFormData({
                      ...formData,
                      bankAccount: nextAcc,
                      bankHolder: matchesInitial ? profile.bankHolder : '',
                    })
                    setIsNapasVerified(matchesInitial && profile.bankHolder.trim() !== '')
                    setBankLookupError(null)
                  }}
                  className="w-full rounded-full border border-zinc-300 bg-white/80 py-2 pr-28 pl-3.5 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-white/15 dark:bg-white/10 dark:text-white"
                />
                <button
                  type="button"
                  id="btn-profile-lookup-napas"
                  disabled={
                    bankLookupLoading ||
                    selectedBankBin === '' ||
                    formData.bankAccount.trim().length < 6
                  }
                  onClick={() => {
                    void handleLookupAccount()
                  }}
                  className="absolute top-1 right-1 flex cursor-pointer items-center gap-1 rounded-full bg-blue-600 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {bankLookupLoading && <ArrowClockwise size={12} className="animate-spin" />}
                  <span>{bankLookupLoading ? 'Đang tra...' : 'Tra cứu Napas'}</span>
                </button>
              </div>
              {bankLookupError !== null && (
                <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  <Warning size={13} weight="bold" className="shrink-0" />
                  <span>{bankLookupError}</span>
                </p>
              )}
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="bankHolderInput"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-200"
                >
                  Tên chủ tài khoản (Xác thực Napas 24/7)
                </label>
                {isNapasVerified && (
                  <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                    <CheckCircle size={11} weight="fill" />
                    Đã xác thực
                  </span>
                )}
              </div>
              <input
                id="bankHolderInput"
                type="text"
                readOnly
                value={formData.bankHolder}
                placeholder="Tự động điền sau khi tra cứu Napas"
                className="w-full cursor-not-allowed rounded-full border border-zinc-200 bg-zinc-100 px-3.5 py-2 text-xs font-bold text-zinc-800 uppercase focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-zinc-200"
              />
              {requiresNapasReverify && (
                <div
                  role="alert"
                  className="mt-2 flex items-start gap-1.5 rounded-2xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200"
                >
                  <Warning size={14} weight="bold" className="mt-0.5 shrink-0" />
                  <span>
                    Bạn đã thay đổi thông tin ngân hàng. Vui lòng bấm &ldquo;Tra cứu Napas&rdquo; để
                    xác thực Napas 24/7 trước khi lưu.
                  </span>
                </div>
              )}
              {isBankHolderMatch && !requiresNapasReverify && (
                <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle size={14} weight="fill" className="shrink-0" />
                  <span>Trùng khớp với Họ tên trên CCCD: {legalName}</span>
                </div>
              )}
              {isBankHolderMismatch && (
                <div
                  role="alert"
                  className="mt-2 flex items-start gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 p-2.5 text-[11px] font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  <Warning size={14} weight="bold" className="mt-0.5 shrink-0" />
                  <span>
                    Tên chủ tài khoản ngân hàng phải trùng khớp với Họ và tên trên CCCD ({legalName}
                    ).
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Section 4: Operating Hours */}
      <div className="space-y-3 rounded-3xl border border-zinc-200/80 bg-white/80 p-6 shadow-sm dark:border-white/10 dark:bg-[#11182a]">
        <div className="flex items-center gap-2 border-b border-zinc-100 pb-2 dark:border-white/10">
          <Clock size={18} className="text-blue-700 dark:text-sky-300" />
          <h3 className="text-sm font-bold text-zinc-800 dark:text-zinc-100">
            5. Khung giờ làm việc & CSKH
          </h3>
        </div>
        <div>
          <label
            htmlFor="workingHoursInput"
            className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-200"
          >
            Khung giờ tiếp nhận & phản hồi chat
          </label>
          <input
            id="workingHoursInput"
            type="text"
            value={formData.workingHours}
            onChange={(e) => setFormData({ ...formData, workingHours: e.target.value })}
            className="w-full max-w-md rounded-full border border-zinc-300 bg-white/80 px-3.5 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-white/15 dark:bg-white/10 dark:text-white"
          />
        </div>
      </div>

      {/* Bottom Save Action */}
      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={isBusy || isBankHolderMismatch || requiresNapasReverify}
          className="btn-primary flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold shadow transition-colors disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isBusy && <CircleNotch size={18} className="animate-spin" />}
          {!isBusy && <FloppyDisk size={18} />}
          {isSaving && <span>Đang lưu thay đổi...</span>}
          {!isSaving && isUploading && <span>Đang tải ảnh lên...</span>}
          {!isBusy && <span>Lưu tất cả thay đổi hồ sơ Shop</span>}
        </button>
      </div>
    </form>
  )
}
