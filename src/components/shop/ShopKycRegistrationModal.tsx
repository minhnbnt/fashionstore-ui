import { useState } from 'react'

import { useListBanks, useLookupAccount } from '@generated/endpoints/banks/banks'
import {
  getGetShopRegistrationQueryKey,
  useGetShopRegistration,
  useRegister,
  useResubmitShop,
} from '@generated/endpoints/shops/shops'
import { useUpsert } from '@generated/endpoints/users/users'
import {
  ArrowClockwise,
  ArrowLeft,
  ArrowRight,
  Bank,
  Check,
  CheckCircle,
  Clock,
  FilePdf,
  ShieldCheck,
  UploadSimple,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'

import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PLACEHOLDER_IMAGE, apiErrorText, takeData } from '@/lib/api/apiAdapters'
import { ApiError } from '@/lib/api/apiFetch'
import { uploadImage, uploadKycDocument } from '@/lib/api/uploadImage'
import { normalizePersonName } from '@/lib/shop/personName'

import LocationAddressSelector from '../common/LocationAddressSelector'
import Modal from '../Modal'
import BankSearchSelector from '../seller/BankSearchSelector'

import type { BankResponse } from '@/types/bank'
import type { Step } from '@/types/seller'
import type { PresignRequestPurpose } from '@generated/model/presignRequestPurpose'
import type { ShopRegistrationResponse } from '@generated/model/shopRegistrationResponse'

function handleImageError(event: React.SyntheticEvent<HTMLImageElement>) {
  const target = event.currentTarget
  if (target.src !== PLACEHOLDER_IMAGE) {
    target.src = PLACEHOLDER_IMAGE
  }
}

interface Props {
  isOpen: boolean
  userEmail: string
  editShopId?: string | null
  onClose: () => void
  onSuccess: () => void
}

// Recipe input theo form chuẩn (account/AddressFormModal.tsx + docs/design-system.md):
// pill bo tròn, nền trắng trong mờ, focus xanh dương; dark dùng nền trắng mờ trên panel navy.
const INPUT_BASE =
  'mt-1 w-full rounded-full border border-zinc-300 bg-white/80 px-3.5 py-2.5 text-xs text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-blue-600 dark:border-white/15 dark:bg-white/10 dark:text-white dark:placeholder:text-zinc-500'

// Textarea nhiều dòng không dùng pill (đầu pill trông kỳ ở khối cao), giữ nguyên recipe còn lại.
const TEXTAREA_BASE =
  'mt-1 w-full rounded-2xl border border-zinc-300 bg-white/80 px-4 py-2.5 text-xs text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-blue-600 dark:border-white/15 dark:bg-white/10 dark:text-white dark:placeholder:text-zinc-500'

// Vùng thả ảnh (dashed dropzone) dùng chung cho logo, banner, CCCD, selfie, GPKD.
const DROPZONE_BASE =
  'group relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-zinc-300 bg-white/60 text-center transition hover:border-blue-500 hover:bg-blue-50/30 dark:border-white/20 dark:bg-white/5'

function slugify(text: string): string {
  let str = text.toLowerCase().trim()
  str = str.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  str = str.replace(/[đĐ]/g, 'd')
  str = str.replace(/[^a-z0-9\s-]/g, '')
  str = str.replace(/[\s-]+/g, '-')
  str = str.replace(/^-+|-+$/g, '')
  return str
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

function isPdfUrl(url: string | null): boolean {
  if (url === null) {
    return false
  }
  if (url.startsWith('data:application/pdf')) {
    return true
  }
  const pathPart = url.split('?')[0]?.toLowerCase() ?? ''
  return pathPart.endsWith('.pdf')
}

function validateIdIssuedDateAndAge(idIssuedDate: string, idNumber: string): string | null {
  const trimmed = idIssuedDate.trim()
  if (trimmed === '') {
    return 'Vui lòng nhập ngày cấp CCCD.'
  }
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed)
  if (!match) {
    return 'Ngày cấp CCCD phải đúng định dạng dd/MM/yyyy (VD: 15/08/2021).'
  }
  const day = Number(match[1])
  const month = Number(match[2])
  const year = Number(match[3])
  const parsed = new Date(year, month - 1, day)
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return 'Ngày cấp CCCD không hợp lệ trên lịch.'
  }

  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (parsed.getTime() > today.getTime()) {
    return 'Ngày cấp CCCD không được ở tương lai.'
  }

  const cleanId = idNumber.trim()
  if (/^\d{12}$/.test(cleanId)) {
    const centuryGender = Number(cleanId[3])
    const birthYear = 1900 + Math.floor(centuryGender / 2) * 100 + Number(cleanId.slice(4, 6))
    if (year < birthYear) {
      return 'Ngày cấp CCCD không thể trước năm sinh trên CCCD.'
    }
  }
  return null
}

function getStepClass(stepNumber: number, activeStep: number): string {
  if (stepNumber === activeStep) {
    return 'flex items-center gap-2 rounded-xl p-2 bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
  }
  if (activeStep > stepNumber) {
    return 'flex items-center gap-2 rounded-xl p-2 text-emerald-600 dark:text-emerald-400'
  }
  return 'flex items-center gap-2 rounded-xl p-2 text-zinc-400'
}

function renderStepBadge(stepNumber: number, activeStep: number) {
  if (activeStep > stepNumber) {
    return <Check size={12} weight="bold" />
  }
  return String(stepNumber)
}

function stepName(step: Step): string {
  if (step === 1) {
    return 'Thông tin Shop'
  }
  if (step === 2) {
    return 'Định danh eKYC'
  }
  if (step === 3) {
    return 'Ngân hàng thụ hưởng'
  }
  return 'Cam kết & Hoàn tất'
}

export default function ShopKycRegistrationModal({
  isOpen,
  userEmail,
  editShopId,
  onClose,
  onSuccess,
}: Props) {
  const isEditMode = editShopId !== undefined && editShopId !== null && editShopId !== ''
  const [currentStep, setCurrentStep] = useState<Step>(1)
  const [hydratedShopId, setHydratedShopId] = useState<string | null>(null)

  // Step 1: Shop Basic Info & Branding
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugSuffix] = useState(function () {
    return Math.random().toString(36).substring(2, 6)
  })
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [description, setDescription] = useState('')

  const [logoUploadId, setLogoUploadId] = useState('')
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [logoUploading, setLogoUploading] = useState(false)

  const [bannerUploadId, setBannerUploadId] = useState('')
  const [bannerPreview, setBannerPreview] = useState<string | null>(null)
  const [bannerUploading, setBannerUploading] = useState(false)

  // Step 2: eKYC Identity Info (giữ nguyên loại hình người bán khi cập nhật hồ sơ bị từ chối)
  const [sellerType, setSellerType] = useState<'INDIVIDUAL' | 'CORPORATE'>('INDIVIDUAL')
  const [legalName, setLegalName] = useState('')
  const [idNumber, setIdNumber] = useState('')
  const [idIssuedDate, setIdIssuedDate] = useState('')
  const [idIssuedPlace, setIdIssuedPlace] = useState('')
  const [taxCode, setTaxCode] = useState('')

  const [idFrontUploadId, setIdFrontUploadId] = useState('')
  const [idFrontPreview, setIdFrontPreview] = useState<string | null>(null)
  const [idFrontUploading, setIdFrontUploading] = useState(false)

  const [idBackUploadId, setIdBackUploadId] = useState('')
  const [idBackPreview, setIdBackPreview] = useState<string | null>(null)
  const [idBackUploading, setIdBackUploading] = useState(false)

  const [idSelfieUploadId, setIdSelfieUploadId] = useState('')
  const [idSelfiePreview, setIdSelfiePreview] = useState<string | null>(null)
  const [idSelfieUploading, setIdSelfieUploading] = useState(false)

  const [businessCertUploadId, setBusinessCertUploadId] = useState('')
  const [businessCertPreview, setBusinessCertPreview] = useState<string | null>(null)
  const [businessCertUploading, setBusinessCertUploading] = useState(false)
  const [businessCertFileName, setBusinessCertFileName] = useState<string | null>(null)

  // Step 3: Bank Account for Settlement (Tự động tra cứu Napas 24/7)
  const [bankName, setBankName] = useState('Vietcombank')
  const [selectedBankBin, setSelectedBankBin] = useState('970436')
  const [bankAccount, setBankAccount] = useState('')
  const [bankHolder, setBankHolder] = useState('')
  const [bankLookupLoading, setBankLookupLoading] = useState(false)
  const [bankLookupError, setBankLookupError] = useState<string | null>(null)
  const [isNapasVerified, setIsNapasVerified] = useState(false)

  // Step 4: Pledges
  const [pledgeGenuine, setPledgeGenuine] = useState(false)
  const [pledgeLegal, setPledgeLegal] = useState(false)
  const [pledgeTax, setPledgeTax] = useState(false)

  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false)

  const queryClient = useQueryClient()
  const upsertUser = useUpsert()
  const registerShop = useRegister()
  const resubmitShop = useResubmitShop()
  const banksQuery = useListBanks()
  const lookupAccountMutation = useLookupAccount()
  const registrationQuery = useGetShopRegistration(editShopId ?? '', {
    query: {
      enabled: isOpen && isEditMode,
      staleTime: 0,
      refetchOnMount: 'always',
    },
  })

  let banksList: BankResponse[] = []
  if (banksQuery.data !== undefined) {
    try {
      banksList = takeData(banksQuery.data)
    } catch {
      banksList = []
    }
  }

  let registration: ShopRegistrationResponse | undefined
  if (isEditMode && registrationQuery.data !== undefined) {
    try {
      registration = takeData(registrationQuery.data)
    } catch {
      registration = undefined
    }
  }

  if (
    isOpen &&
    isEditMode &&
    editShopId !== undefined &&
    editShopId !== null &&
    registration !== undefined &&
    registrationQuery.isFetching !== true &&
    hydratedShopId !== editShopId
  ) {
    setHydratedShopId(editShopId)

    setName(registration.name ?? '')
    setSlug(registration.slug ?? '')
    setPhone(registration.phone ?? '')
    setAddress(registration.address ?? '')
    setDescription(registration.description ?? '')
    setLogoUploadId(registration.logoUploadId ?? '')
    setLogoPreview(registration.logoUrl ?? null)
    setBannerUploadId(registration.bannerUploadId ?? '')
    setBannerPreview(registration.bannerUrl ?? null)

    if (registration.sellerType === 'CORPORATE') {
      setSellerType('CORPORATE')
    } else {
      setSellerType('INDIVIDUAL')
    }
    setLegalName(registration.legalName ?? '')
    setIdNumber(registration.idNumber ?? '')
    setIdIssuedDate(registration.idIssuedDate ?? '')
    setIdIssuedPlace(registration.idIssuedPlace ?? '')
    setTaxCode(registration.taxCode ?? '')
    setIdFrontUploadId(registration.idFrontUploadId ?? '')
    setIdFrontPreview(registration.idFrontUrl ?? null)
    setIdBackUploadId(registration.idBackUploadId ?? '')
    setIdBackPreview(registration.idBackUrl ?? null)
    setIdSelfieUploadId(registration.idSelfieUploadId ?? '')
    setIdSelfiePreview(registration.idSelfieUrl ?? null)
    setBusinessCertUploadId(registration.businessCertUploadId ?? '')
    setBusinessCertPreview(registration.businessCertUrl ?? null)
    setBusinessCertFileName(null)

    const regBankName = registration.bankName ?? ''
    const regBankAccount = registration.bankAccount ?? ''
    const regBankHolder = registration.bankHolder ?? ''
    setBankName(regBankName)
    setBankAccount(regBankAccount)
    setBankHolder(regBankHolder)
    setSelectedBankBin('')
    setBankLookupError(null)
    const hasPrefilledBank =
      regBankName.trim() !== '' && regBankAccount.trim() !== '' && regBankHolder.trim() !== ''
    setIsNapasVerified(hasPrefilledBank)
  }

  let effectiveBankBin = selectedBankBin
  if (effectiveBankBin === '' && bankName.trim() !== '' && banksList.length > 0) {
    effectiveBankBin = findMatchingBankBin(banksList, bankName)
  }

  async function handleLookupAccount(binToUse?: string, accToUse?: string) {
    const bin = binToUse ?? effectiveBankBin
    const acc = (accToUse ?? bankAccount).trim()
    if (bin === '' || acc.length < 6) {
      return
    }
    setBankLookupLoading(true)
    setBankLookupError(null)
    try {
      const res = await lookupAccountMutation.mutateAsync({
        data: {
          bin,
          accountNumber: acc,
        },
      })
      const data = takeData(res)
      if (data.accountName) {
        setBankHolder(data.accountName)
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

  if (isOpen === false) {
    return null
  }

  let modalTitle = 'Đăng ký Mở Shop & Định danh eKYC'
  if (isEditMode) {
    modalTitle = 'Cập nhật & Nộp lại Hồ sơ Gian hàng'
  }

  const isLoadingRegistration =
    registrationQuery.isPending ||
    (hydratedShopId !== editShopId && registrationQuery.isFetching === true)

  if (isEditMode && isLoadingRegistration) {
    return (
      <Modal title={modalTitle} onClose={onClose} widthClass="max-w-2xl">
        <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400">
          <ArrowClockwise size={28} className="animate-spin text-blue-600 dark:text-sky-300" />
          <p className="mt-3 text-xs font-medium">Đang tải thông tin hồ sơ gian hàng…</p>
        </div>
      </Modal>
    )
  }

  if (isEditMode && registrationQuery.isError) {
    return (
      <Modal title={modalTitle} onClose={onClose} widthClass="max-w-2xl">
        <div className="mt-4 space-y-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
            <WarningCircle
              size={18}
              weight="fill"
              className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400"
            />
            <span>
              {apiErrorText(registrationQuery.error, 'Không thể tải thông tin hồ sơ gian hàng.')}
            </span>
          </div>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-full px-4 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/10"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={function () {
                void registrationQuery.refetch()
              }}
              className="btn-primary inline-flex cursor-pointer items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold"
            >
              <ArrowClockwise size={14} weight="bold" />
              <span>Thử lại</span>
            </button>
          </div>
        </div>
      </Modal>
    )
  }

  const isUploadingAny =
    logoUploading ||
    bannerUploading ||
    idFrontUploading ||
    idBackUploading ||
    idSelfieUploading ||
    businessCertUploading

  const isBusy =
    upsertUser.isPending || registerShop.isPending || resubmitShop.isPending || isUploadingAny

  const hasUnsavedData =
    name.trim() !== '' ||
    phone.trim() !== '' ||
    address.trim() !== '' ||
    description.trim() !== '' ||
    logoUploadId !== '' ||
    bannerUploadId !== '' ||
    legalName.trim() !== '' ||
    idNumber.trim() !== '' ||
    idIssuedDate.trim() !== '' ||
    idIssuedPlace.trim() !== '' ||
    taxCode.trim() !== '' ||
    idFrontUploadId !== '' ||
    idBackUploadId !== '' ||
    idSelfieUploadId !== '' ||
    businessCertUploadId !== '' ||
    bankAccount.trim() !== '' ||
    bankHolder.trim() !== ''

  function handleRequestClose() {
    if (isBusy) {
      return
    }
    if (hasUnsavedData) {
      setConfirmCloseOpen(true)
      return
    }
    onClose()
  }

  async function handleUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    onKey: (key: string) => void,
    onPreview: (url: string | null) => void,
    onBusy: (busy: boolean) => void,
    purpose?: PresignRequestPurpose,
  ) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) {
      return
    }

    onBusy(true)
    setErrorMessage(null)

    const reader = new FileReader()
    reader.onload = function (event) {
      if (typeof event.target?.result === 'string') {
        onPreview(event.target.result)
      }
    }
    reader.readAsDataURL(file)

    try {
      const key = await uploadImage(file, purpose)
      onKey(key)
    } catch (err: unknown) {
      let msg = 'Tải ảnh thất bại, vui lòng thử lại.'
      if (err instanceof Error && err.message) {
        msg = err.message
      }
      setErrorMessage(msg)
      onPreview(null)
      onKey('')
    } finally {
      onBusy(false)
    }
  }

  async function handleBusinessCertUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) {
      return
    }

    setBusinessCertUploading(true)
    setErrorMessage(null)
    setBusinessCertFileName(file.name)

    if (file.type === 'application/pdf') {
      setBusinessCertPreview(`data:application/pdf;name=${encodeURIComponent(file.name)}`)
    } else {
      const reader = new FileReader()
      reader.onload = function (event) {
        if (typeof event.target?.result === 'string') {
          setBusinessCertPreview(event.target.result)
        }
      }
      reader.readAsDataURL(file)
    }

    try {
      const key = await uploadKycDocument(file)
      setBusinessCertUploadId(key)
    } catch (err: unknown) {
      let msg = 'Tải giấy phép thất bại, vui lòng thử lại.'
      if (err instanceof Error && err.message) {
        msg = err.message
      }
      setErrorMessage(msg)
      setBusinessCertPreview(null)
      setBusinessCertUploadId('')
      setBusinessCertFileName(null)
    } finally {
      setBusinessCertUploading(false)
    }
  }

  function handleNameChange(val: string) {
    setName(val)
    if (isEditMode) {
      return
    }
    const clean = slugify(val)
    if (clean === '') {
      setSlug('')
      return
    }
    setSlug(`${clean}-${slugSuffix}`)
  }

  function handleLegalNameChange(val: string) {
    setLegalName(val.toUpperCase())
  }

  const isBankHolderMatch =
    bankHolder.trim() !== '' &&
    legalName.trim() !== '' &&
    normalizePersonName(bankHolder) === normalizePersonName(legalName)

  let lookupButtonLabel = 'Tra cứu Napas'
  if (bankLookupLoading) {
    lookupButtonLabel = 'Đang tra...'
  }

  function validateStep1(): boolean {
    if (name.trim() === '') {
      setErrorMessage('Vui lòng nhập tên gian hàng.')
      return false
    }
    if (!isEditMode) {
      if (slug.trim() === '') {
        setErrorMessage('Vui lòng nhập định danh Shop (slug).')
        return false
      }
      const slugRegex = /^[a-z0-9-]+$/
      if (slugRegex.test(slug.trim()) === false) {
        setErrorMessage('Slug chỉ được chứa chữ thường không dấu, số và dấu gạch ngang.')
        return false
      }
    }
    if (phone.trim() === '') {
      setErrorMessage('Vui lòng nhập số điện thoại kho hàng.')
      return false
    }
    if (address.trim() === '') {
      setErrorMessage('Vui lòng nhập địa chỉ lấy hàng.')
      return false
    }
    if (description.trim() === '') {
      setErrorMessage('Vui lòng nhập mô tả phong cách gian hàng.')
      return false
    }
    if (logoUploadId.trim() === '') {
      setErrorMessage('Vui lòng tải lên ảnh Logo gian hàng.')
      return false
    }
    if (bannerUploadId.trim() === '') {
      setErrorMessage('Vui lòng tải lên Ảnh bìa gian hàng.')
      return false
    }
    setErrorMessage(null)
    return true
  }

  function validateStep2(): boolean {
    if (legalName.trim() === '') {
      setErrorMessage('Vui lòng nhập Họ và tên thật theo Căn cước công dân.')
      return false
    }
    const cleanId = idNumber.trim()
    if (cleanId === '') {
      setErrorMessage('Vui lòng nhập số Căn cước công dân (9 hoặc 12 số).')
      return false
    }
    const idRegex = /^\d{9}$|^\d{12}$/
    if (idRegex.test(cleanId) === false) {
      setErrorMessage('Số CCCD/CMND phải gồm đúng 9 hoặc 12 chữ số hợp lệ.')
      return false
    }
    const dateError = validateIdIssuedDateAndAge(idIssuedDate, cleanId)
    if (dateError !== null) {
      setErrorMessage(dateError)
      return false
    }
    if (idIssuedPlace.trim() === '') {
      setErrorMessage('Vui lòng nhập nơi cấp CCCD.')
      return false
    }
    if (idFrontUploadId.trim() === '') {
      setErrorMessage('Vui lòng tải lên ảnh mặt trước CCCD.')
      return false
    }
    if (idBackUploadId.trim() === '') {
      setErrorMessage('Vui lòng tải lên ảnh mặt sau CCCD.')
      return false
    }
    if (idSelfieUploadId.trim() === '') {
      setErrorMessage('Vui lòng tải lên ảnh chân dung cầm CCCD.')
      return false
    }
    setErrorMessage(null)
    return true
  }

  function validateStep3(): boolean {
    if (bankName.trim() === '') {
      setErrorMessage('Vui lòng chọn ngân hàng thụ hưởng.')
      return false
    }
    if (bankAccount.trim() === '') {
      setErrorMessage('Vui lòng nhập số tài khoản ngân hàng nhận tiền doanh thu.')
      return false
    }
    if (bankHolder.trim() === '' || !isNapasVerified) {
      setErrorMessage(
        'Vui lòng hoàn tất tra cứu tài khoản Napas 24/7 để xác thực tên chủ tài khoản ngân hàng.',
      )
      return false
    }
    if (!isBankHolderMatch) {
      setErrorMessage(
        `Tên chủ tài khoản ngân hàng (${bankHolder.trim()}) phải trùng khớp 100% với Họ và tên trên CCCD (${legalName.trim()}) để phòng chống gian lận & rửa tiền.`,
      )
      return false
    }
    setErrorMessage(null)
    return true
  }

  function handleNext() {
    if (currentStep === 1) {
      if (validateStep1()) {
        setCurrentStep(2)
      }
      return
    }
    if (currentStep === 2) {
      if (validateStep2()) {
        setCurrentStep(3)
      }
      return
    }
    if (currentStep === 3) {
      if (validateStep3()) {
        setCurrentStep(4)
      }
      return
    }
  }

  function handleBack() {
    setErrorMessage(null)
    if (currentStep === 4) {
      setCurrentStep(3)
      return
    }
    if (currentStep === 3) {
      setCurrentStep(2)
      return
    }
    if (currentStep === 2) {
      setCurrentStep(1)
      return
    }
  }

  async function handleFinalSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!pledgeGenuine || !pledgeLegal || !pledgeTax) {
      setErrorMessage('Vui lòng tích chọn cam kết tuân thủ đầy đủ cả 3 điều khoản để nộp hồ sơ.')
      return
    }

    if (isUploadingAny) {
      setErrorMessage('Hình ảnh đang được tải lên máy chủ, vui lòng đợi trong giây lát.')
      return
    }

    setErrorMessage(null)

    try {
      if (editShopId !== undefined && editShopId !== null && editShopId !== '') {
        await resubmitShop.mutateAsync({
          id: editShopId,
          data: {
            name: name.trim(),
            description: description.trim(),
            logoUploadId: logoUploadId.trim(),
            bannerUploadId: bannerUploadId.trim(),
            phone: phone.trim(),
            address: address.trim(),
            sellerType,
            legalName: legalName.trim(),
            idNumber: idNumber.trim(),
            idIssuedDate: idIssuedDate.trim(),
            idIssuedPlace: idIssuedPlace.trim(),
            taxCode: taxCode.trim() || null,
            idFrontUploadId: idFrontUploadId.trim(),
            idBackUploadId: idBackUploadId.trim(),
            idSelfieUploadId: idSelfieUploadId.trim(),
            businessCertUploadId: businessCertUploadId.trim() || null,
            bankName: bankName.trim(),
            bankAccount: bankAccount.trim(),
            bankHolder: bankHolder.trim(),
          },
        })
        await queryClient.invalidateQueries({
          queryKey: getGetShopRegistrationQueryKey(editShopId),
        })
        onSuccess()
        return
      }

      const displayName = legalName.trim() || userEmail.split('@')[0] || 'Chủ shop'
      await upsertUser.mutateAsync({
        data: {
          email: userEmail,
          displayName,
        },
      })

      await registerShop.mutateAsync({
        data: {
          name: name.trim(),
          slug: slug.trim(),
          description: description.trim(),
          logoUploadId: logoUploadId.trim(),
          bannerUploadId: bannerUploadId.trim(),
          phone: phone.trim(),
          address: address.trim(),
          sellerType,
          legalName: legalName.trim(),
          idNumber: idNumber.trim(),
          idIssuedDate: idIssuedDate.trim(),
          idIssuedPlace: idIssuedPlace.trim(),
          taxCode: taxCode.trim() || null,
          idFrontUploadId: idFrontUploadId.trim(),
          idBackUploadId: idBackUploadId.trim(),
          idSelfieUploadId: idSelfieUploadId.trim(),
          businessCertUploadId: businessCertUploadId.trim() || null,
          bankName: bankName.trim(),
          bankAccount: bankAccount.trim(),
          bankHolder: bankHolder.trim(),
        },
      })

      onSuccess()
    } catch (err: unknown) {
      const raw = apiErrorText(err, '')
      let msg = 'Đăng ký hồ sơ mở shop không thành công. Vui lòng kiểm tra lại thông tin.'
      if (isEditMode) {
        msg = 'Cập nhật và nộp lại hồ sơ không thành công. Vui lòng kiểm tra lại thông tin.'
      }
      if (
        !isEditMode &&
        (raw.includes('409') || raw.includes('Conflict') || raw.includes('taken'))
      ) {
        msg = 'Định danh shop (slug) này đã có người đăng ký. Vui lòng chọn slug khác.'
      }
      if (raw.includes('trùng khớp') || raw.includes('CCCD') || raw.includes('match ID card')) {
        msg =
          'Tên chủ tài khoản ngân hàng phải trùng khớp 100% với Họ và tên trên Căn cước công dân.'
      } else if (isEditMode) {
        if (
          (err instanceof ApiError && err.status === 409) ||
          raw.includes('Only rejected shops')
        ) {
          msg = 'Hồ sơ gian hàng không còn ở trạng thái bị từ chối nên không thể nộp lại.'
        } else if (err instanceof ApiError && err.status === 403) {
          msg = 'Chỉ chủ gian hàng mới có quyền cập nhật và nộp lại hồ sơ.'
        } else if (err instanceof ApiError && err.status === 400) {
          msg =
            'Thông tin hồ sơ chưa hợp lệ. Vui lòng kiểm tra lại các trường bắt buộc và định dạng ngày cấp (dd/MM/yyyy).'
        }
      }
      setErrorMessage(msg)
    }
  }

  let rejectionReason = ''
  if (registration !== undefined) {
    const statusReasonText = (registration.statusReason ?? '').trim()
    const kycReasonText = (registration.kycRejectionReason ?? '').trim()
    if (statusReasonText !== '') {
      rejectionReason = statusReasonText
    } else if (kycReasonText !== '') {
      rejectionReason = kycReasonText
    }
  }

  let submitIdleLabel = 'Nộp hồ sơ eKYC & Mở shop'
  let submitBusyLabel = 'Đang xử lý nộp hồ sơ…'
  if (isEditMode) {
    submitIdleLabel = 'Cập nhật & Nộp lại hồ sơ'
    submitBusyLabel = 'Đang cập nhật & nộp lại…'
  }

  return (
    <>
      <Modal title={modalTitle} onClose={handleRequestClose} widthClass="max-w-2xl">
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Chống hàng giả, gian lận & rửa tiền theo quy chuẩn TMĐT
        </p>

        {isEditMode && rejectionReason !== '' && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200"
          >
            <WarningCircle
              size={18}
              weight="fill"
              className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400"
            />
            <p className="leading-relaxed">
              <span className="font-bold">Yêu cầu chỉnh sửa từ quản trị viên:</span>{' '}
              {rejectionReason}
            </p>
          </div>
        )}

        {/* Multi-Step Stepper Header */}
        <div className="mt-4 grid grid-cols-4 gap-2 text-xs font-bold">
          <div className={getStepClass(1, currentStep)}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-current">
              <span className="text-[11px] font-extrabold text-white">
                {renderStepBadge(1, currentStep)}
              </span>
            </span>
            <span className="hidden sm:inline">1. Thông tin Shop</span>
          </div>

          <div className={getStepClass(2, currentStep)}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-current">
              <span className="text-[11px] font-extrabold text-white">
                {renderStepBadge(2, currentStep)}
              </span>
            </span>
            <span className="hidden sm:inline">2. Định danh eKYC</span>
          </div>

          <div className={getStepClass(3, currentStep)}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-current">
              <span className="text-[11px] font-extrabold text-white">
                {renderStepBadge(3, currentStep)}
              </span>
            </span>
            <span className="hidden sm:inline">3. Ngân hàng</span>
          </div>

          <div className={getStepClass(4, currentStep)}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-current">
              <span className="text-[11px] font-extrabold text-white">4</span>
            </span>
            <span className="hidden sm:inline">4. Cam kết</span>
          </div>
        </div>
        <p className="mt-2 text-xs font-bold text-blue-700 sm:hidden dark:text-sky-300">
          Bước {currentStep}/4: {stepName(currentStep)}
        </p>

        {/* Modal Body / Steps */}
        <div className="mt-5 text-sm">
          {/* STEP 1: Thông tin Gian hàng, Kho & Nhận diện Logo/Banner */}
          {currentStep === 1 && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-sky-50/80 p-3.5 text-xs text-sky-900 dark:bg-sky-500/10 dark:text-sky-200">
                <span className="font-bold">Bước 1/4:</span> Thiết lập thông tin nhận diện gian
                hàng, ảnh đại diện, ảnh bìa và địa chỉ kho lấy hàng khi phát sinh đơn.
              </div>

              <div>
                <label
                  htmlFor="input-shop-name"
                  className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
                >
                  Tên gian hàng hiển thị <span className="text-rose-500">*</span>
                </label>
                <input
                  id="input-shop-name"
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="VD: DHMQ Boutique, Thời Trang GenZ, An Fashion..."
                  className={`${INPUT_BASE} font-medium`}
                />
              </div>

              <div>
                <label
                  htmlFor="input-shop-slug"
                  className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
                >
                  Định danh Shop / Slug (URL){' '}
                  {isEditMode && <span className="font-normal text-zinc-400">(Cố định)</span>}
                  {!isEditMode && (
                    <span className="font-normal text-zinc-400">(Tự sinh độc nhất)</span>
                  )}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="mt-1 flex items-center rounded-full border border-zinc-300 bg-white/80 px-4 py-2 dark:border-white/15 dark:bg-white/10">
                  <span className="text-xs text-zinc-400">/shops/</span>
                  <input
                    id="input-shop-slug"
                    type="text"
                    value={slug}
                    readOnly
                    placeholder="VD: net-boutique-4f2a"
                    className="w-full bg-transparent px-1 text-xs font-medium text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-white dark:placeholder:text-zinc-500"
                  />
                </div>
                <span className="mt-1 block text-[11px] text-zinc-400">
                  {isEditMode &&
                    'Đường dẫn gian hàng được giữ cố định, không thay đổi khi nộp lại hồ sơ.'}
                  {!isEditMode &&
                    'Đường dẫn độc nhất toàn sàn được tự động tạo kèm mã định danh để tránh trùng lặp.'}
                </span>
              </div>

              <div>
                <label
                  htmlFor="input-shop-phone"
                  className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
                >
                  Số điện thoại liên hệ kho <span className="text-rose-500">*</span>
                </label>
                <input
                  id="input-shop-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="VD: 0912345678"
                  className={`${INPUT_BASE} font-medium`}
                />
              </div>

              <div>
                <LocationAddressSelector
                  value={address}
                  onChange={setAddress}
                  required
                  idPrefix="input-shop"
                />
              </div>

              <div>
                <label
                  htmlFor="input-shop-desc"
                  className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
                >
                  Mô tả giới thiệu gian hàng <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="input-shop-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="VD: Chuyên cung cấp thời trang nam nữ cao cấp, thiết kế hiện đại, cam kết chính hãng 100%..."
                  className={`${TEXTAREA_BASE} font-medium`}
                />
              </div>

              {/* Upload Logo và Banner Shop */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Logo gian hàng */}
                <div>
                  <p className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    Logo gian hàng (Tỉ lệ 1:1) <span className="text-rose-500">*</span>
                  </p>
                  <label htmlFor="upload-shop-logo" className={`${DROPZONE_BASE} mt-1.5 h-32 p-2`}>
                    <input
                      id="upload-shop-logo"
                      type="file"
                      accept="image/*"
                      disabled={logoUploading}
                      onChange={(e) => {
                        void handleUpload(e, setLogoUploadId, setLogoPreview, setLogoUploading)
                      }}
                      className="hidden"
                    />
                    {!logoPreview && (
                      <span className="block py-2 text-center">
                        <UploadSimple
                          size={24}
                          className="mx-auto text-blue-600 transition group-hover:scale-110"
                        />
                        <span className="mt-1 block text-xs font-bold text-zinc-800 dark:text-zinc-200">
                          {logoUploading && 'Đang tải lên…'}
                          {!logoUploading && 'Tải Logo Shop'}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-zinc-400 italic">
                          Vuông 1:1, tối đa 5MB
                        </span>
                      </span>
                    )}
                    {logoPreview && (
                      <span className="relative block h-full w-full">
                        <img
                          src={logoPreview}
                          alt="Logo Shop"
                          onError={handleImageError}
                          className="h-full w-full rounded-xl object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40 opacity-0 transition group-hover:opacity-100">
                          <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-zinc-900 shadow dark:bg-[#11182a] dark:text-white">
                            Đổi ảnh
                          </span>
                        </span>
                      </span>
                    )}
                  </label>
                  {logoUploadId && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <Check size={12} weight="bold" />
                      <span>Đã tải logo</span>
                    </p>
                  )}
                </div>

                {/* Ảnh bìa / Banner gian hàng */}
                <div>
                  <p className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    Ảnh bìa / Banner (Tỉ lệ 16:9) <span className="text-rose-500">*</span>
                  </p>
                  <label
                    htmlFor="upload-shop-banner"
                    className={`${DROPZONE_BASE} mt-1.5 h-32 p-2`}
                  >
                    <input
                      id="upload-shop-banner"
                      type="file"
                      accept="image/*"
                      disabled={bannerUploading}
                      onChange={(e) => {
                        void handleUpload(
                          e,
                          setBannerUploadId,
                          setBannerPreview,
                          setBannerUploading,
                        )
                      }}
                      className="hidden"
                    />
                    {!bannerPreview && (
                      <span className="block py-2 text-center">
                        <UploadSimple
                          size={24}
                          className="mx-auto text-blue-600 transition group-hover:scale-110"
                        />
                        <span className="mt-1 block text-xs font-bold text-zinc-800 dark:text-zinc-200">
                          {bannerUploading && 'Đang tải lên…'}
                          {!bannerUploading && 'Tải Ảnh Bìa Shop'}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-zinc-400 italic">
                          Ngang 16:9, tối đa 5MB
                        </span>
                      </span>
                    )}
                    {bannerPreview && (
                      <span className="relative block h-full w-full">
                        <img
                          src={bannerPreview}
                          alt="Banner Shop"
                          onError={handleImageError}
                          className="h-full w-full rounded-xl object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40 opacity-0 transition group-hover:opacity-100">
                          <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-zinc-900 shadow dark:bg-[#11182a] dark:text-white">
                            Đổi ảnh
                          </span>
                        </span>
                      </span>
                    )}
                  </label>
                  {bannerUploadId && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <Check size={12} weight="bold" />
                      <span>Đã tải ảnh bìa</span>
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Định danh Người bán eKYC (CCCD + GPKD nếu có) */}
          {currentStep === 2 && (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-2xl bg-indigo-50/80 p-3.5 text-xs text-indigo-950 dark:bg-indigo-500/10 dark:text-indigo-200">
                <ShieldCheck size={20} className="mt-0.5 shrink-0 text-indigo-600" weight="bold" />
                <div>
                  <p className="font-bold">Định danh người bán chính chủ (eKYC Bắt Buộc)</p>
                  <p className="mt-0.5 leading-relaxed">
                    Theo quy định TMĐT Việt Nam, chủ shop bắt buộc phải khai báo CCCD thật để chống
                    lừa đảo, bán hàng giả và bảo vệ quyền lợi người tiêu dùng.
                  </p>
                </div>
              </div>

              {/* Loại hình người bán */}
              <div>
                <label
                  htmlFor="input-seller-type"
                  className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
                >
                  Loại hình người bán <span className="text-rose-500">*</span>
                </label>
                <select
                  id="input-seller-type"
                  value={sellerType}
                  onChange={(e) =>
                    setSellerType(e.target.value === 'CORPORATE' ? 'CORPORATE' : 'INDIVIDUAL')
                  }
                  className={`${INPUT_BASE} font-medium`}
                >
                  <option value="INDIVIDUAL">Cá nhân</option>
                  <option value="CORPORATE">Hộ kinh doanh / Doanh nghiệp</option>
                </select>
              </div>

              {/* Họ tên thật theo CCCD */}
              <div>
                <label
                  htmlFor="input-legal-name"
                  className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
                >
                  Họ và tên thật chủ shop (theo CCCD) <span className="text-rose-500">*</span>
                </label>
                <input
                  id="input-legal-name"
                  type="text"
                  value={legalName}
                  onChange={(e) => handleLegalNameChange(e.target.value)}
                  placeholder="VD: NGUYỄN VĂN A"
                  className={`${INPUT_BASE} font-bold uppercase`}
                />
                <span className="mt-1 block text-[11px] text-zinc-400">
                  Họ tên này bắt buộc phải trùng khớp với Tên chủ tài khoản ngân hàng ở Bước 3.
                </span>
              </div>

              {/* Số CCCD & Mã số thuế */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="input-id-number"
                    className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
                  >
                    Số CCCD / CMND (9 hoặc 12 số) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="input-id-number"
                    type="text"
                    maxLength={12}
                    value={idNumber}
                    onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, ''))}
                    placeholder="VD: 001202001234"
                    className={`${INPUT_BASE} font-mono font-bold`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="input-tax-code"
                    className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
                  >
                    Mã số thuế (nếu có)
                  </label>
                  <input
                    id="input-tax-code"
                    type="text"
                    value={taxCode}
                    onChange={(e) => setTaxCode(e.target.value)}
                    placeholder="VD: 8392019281 (nếu có)"
                    className={`${INPUT_BASE} font-mono font-medium`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="input-id-date"
                    className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
                  >
                    Ngày cấp CCCD <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="input-id-date"
                    type="text"
                    value={idIssuedDate}
                    onChange={(e) => setIdIssuedDate(e.target.value)}
                    placeholder="VD: 15/08/2021"
                    className={`${INPUT_BASE} font-medium`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="input-id-place"
                    className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
                  >
                    Nơi cấp CCCD <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="input-id-place"
                    type="text"
                    value={idIssuedPlace}
                    onChange={(e) => setIdIssuedPlace(e.target.value)}
                    placeholder="VD: Cục Cảnh sát QLHC về TTXH"
                    className={`${INPUT_BASE} font-medium`}
                  />
                </div>
              </div>

              {/* Upload ảnh định danh eKYC */}
              <div>
                <p className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  Tải lên giấy tờ định danh (Ảnh CCCD & Chân dung){' '}
                  <span className="text-rose-500">*</span>
                </p>
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {/* Mặt trước CCCD */}
                  <label htmlFor="upload-id-front" className={DROPZONE_BASE}>
                    <input
                      id="upload-id-front"
                      type="file"
                      accept="image/*"
                      disabled={idFrontUploading}
                      onChange={(e) => {
                        void handleUpload(
                          e,
                          setIdFrontUploadId,
                          setIdFrontPreview,
                          setIdFrontUploading,
                          'kyc',
                        )
                      }}
                      className="hidden"
                    />
                    {!idFrontPreview && (
                      <span className="block py-2 text-center">
                        <UploadSimple
                          size={24}
                          className="mx-auto text-blue-600 transition group-hover:scale-110"
                        />
                        <span className="mt-1 block text-xs font-bold text-zinc-800 dark:text-zinc-200">
                          {idFrontUploading && 'Đang tải lên…'}
                          {!idFrontUploading && 'Mặt trước CCCD *'}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-zinc-400 italic">
                          Nhấn để tải ảnh
                        </span>
                      </span>
                    )}
                    {idFrontPreview && (
                      <span className="relative block w-full">
                        <img
                          src={idFrontPreview}
                          alt="Mặt trước CCCD"
                          onError={handleImageError}
                          className="h-24 w-full rounded-xl object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40 opacity-0 transition group-hover:opacity-100">
                          <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-zinc-900 shadow dark:bg-[#11182a] dark:text-white">
                            Đổi ảnh
                          </span>
                        </span>
                      </span>
                    )}
                  </label>

                  {/* Mặt sau CCCD */}
                  <label htmlFor="upload-id-back" className={DROPZONE_BASE}>
                    <input
                      id="upload-id-back"
                      type="file"
                      accept="image/*"
                      disabled={idBackUploading}
                      onChange={(e) => {
                        void handleUpload(
                          e,
                          setIdBackUploadId,
                          setIdBackPreview,
                          setIdBackUploading,
                          'kyc',
                        )
                      }}
                      className="hidden"
                    />
                    {!idBackPreview && (
                      <span className="block py-2 text-center">
                        <UploadSimple
                          size={24}
                          className="mx-auto text-blue-600 transition group-hover:scale-110"
                        />
                        <span className="mt-1 block text-xs font-bold text-zinc-800 dark:text-zinc-200">
                          {idBackUploading && 'Đang tải lên…'}
                          {!idBackUploading && 'Mặt sau CCCD *'}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-zinc-400 italic">
                          Nhấn để tải ảnh
                        </span>
                      </span>
                    )}
                    {idBackPreview && (
                      <span className="relative block w-full">
                        <img
                          src={idBackPreview}
                          alt="Mặt sau CCCD"
                          onError={handleImageError}
                          className="h-24 w-full rounded-xl object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40 opacity-0 transition group-hover:opacity-100">
                          <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-zinc-900 shadow dark:bg-[#11182a] dark:text-white">
                            Đổi ảnh
                          </span>
                        </span>
                      </span>
                    )}
                  </label>

                  {/* Selfie cầm CCCD */}
                  <label htmlFor="upload-id-selfie" className={DROPZONE_BASE}>
                    <input
                      id="upload-id-selfie"
                      type="file"
                      accept="image/*"
                      disabled={idSelfieUploading}
                      onChange={(e) => {
                        void handleUpload(
                          e,
                          setIdSelfieUploadId,
                          setIdSelfiePreview,
                          setIdSelfieUploading,
                          'kyc',
                        )
                      }}
                      className="hidden"
                    />
                    {!idSelfiePreview && (
                      <span className="block py-2 text-center">
                        <UploadSimple
                          size={24}
                          className="mx-auto text-blue-600 transition group-hover:scale-110"
                        />
                        <span className="mt-1 block text-xs font-bold text-zinc-800 dark:text-zinc-200">
                          {idSelfieUploading && 'Đang tải lên…'}
                          {!idSelfieUploading && 'Ảnh Selfie CCCD *'}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-zinc-400 italic">
                          Nhấn để tải ảnh
                        </span>
                      </span>
                    )}
                    {idSelfiePreview && (
                      <span className="relative block w-full">
                        <img
                          src={idSelfiePreview}
                          alt="Ảnh Selfie cầm CCCD"
                          onError={handleImageError}
                          className="h-24 w-full rounded-xl object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40 opacity-0 transition group-hover:opacity-100">
                          <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-zinc-900 shadow dark:bg-[#11182a] dark:text-white">
                            Đổi ảnh
                          </span>
                        </span>
                      </span>
                    )}
                  </label>
                </div>
              </div>

              {/* Giấy phép kinh doanh (nếu có - tùy chọn) */}
              <div>
                <p className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  Giấy phép kinh doanh / ĐKKD (Nếu có - không bắt buộc)
                </p>
                <label
                  htmlFor="upload-business-cert"
                  className={`${DROPZONE_BASE} mt-1.5 h-24 p-3`}
                >
                  <input
                    id="upload-business-cert"
                    type="file"
                    accept="image/*,application/pdf"
                    disabled={businessCertUploading}
                    onChange={(e) => {
                      void handleBusinessCertUpload(e)
                    }}
                    className="hidden"
                  />
                  {!businessCertPreview && (
                    <span className="block text-center">
                      <UploadSimple
                        size={20}
                        className="mx-auto text-zinc-500 transition group-hover:scale-110 group-hover:text-blue-600"
                      />
                      <span className="mt-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                        {businessCertUploading && 'Đang tải lên…'}
                        {!businessCertUploading && 'Tải ảnh hoặc PDF Giấy phép kinh doanh (nếu có)'}
                      </span>
                    </span>
                  )}
                  {businessCertPreview && isPdfUrl(businessCertPreview) && (
                    <span className="flex items-center justify-center gap-2 text-xs font-semibold text-blue-700 dark:text-sky-300">
                      <FilePdf size={24} weight="fill" className="shrink-0 text-rose-600" />
                      <span className="truncate">
                        {businessCertFileName ?? 'Tài liệu PDF giấy phép đã tải lên'}
                      </span>
                    </span>
                  )}
                  {businessCertPreview && !isPdfUrl(businessCertPreview) && (
                    <span className="relative block h-full w-full">
                      <img
                        src={businessCertPreview}
                        alt="Giấy phép kinh doanh"
                        onError={handleImageError}
                        className="h-full w-full rounded-xl object-cover"
                      />
                      <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40 opacity-0 transition group-hover:opacity-100">
                        <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-zinc-900 shadow dark:bg-[#11182a] dark:text-white">
                          Đổi tệp
                        </span>
                      </span>
                    </span>
                  )}
                </label>
                {businessCertPreview !== null && (
                  <div className="mt-1.5 flex justify-end">
                    <button
                      type="button"
                      onClick={function () {
                        setBusinessCertUploadId('')
                        setBusinessCertPreview(null)
                        setBusinessCertFileName(null)
                      }}
                      className="cursor-pointer text-xs font-semibold text-rose-600 transition hover:underline dark:text-rose-400"
                    >
                      Bỏ ảnh giấy phép
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 3: Tài khoản Ngân hàng (Cho phép điền + Real-time Anti-Fraud Check) */}
          {currentStep === 3 && (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-2xl bg-amber-50/80 p-3.5 text-xs text-amber-950 dark:bg-amber-500/10 dark:text-amber-200">
                <Bank size={20} className="mt-0.5 shrink-0 text-amber-700" weight="bold" />
                <div>
                  <p className="font-bold">Quy tắc Phòng Chống Rửa Tiền & Gian Lận</p>
                  <p className="mt-0.5 leading-relaxed">
                    Tên chủ tài khoản nhận doanh thu bắt buộc phải trùng khớp 100% với Họ và tên
                    trên Căn cước công dân đã khai báo ({legalName || 'Họ tên CCCD'}). Hệ thống tự
                    động đối soát để ngăn chặn tẩu tán tiền và gian lận thương mại.
                  </p>
                </div>
              </div>

              {/* Bank Selector with Search (50+ banks) */}
              <BankSearchSelector
                banks={banksList}
                selectedBankBin={effectiveBankBin}
                fallbackBankLabel={bankName}
                onSelectBank={(bank) => {
                  const nextBin = bank.bin ?? ''
                  const nextName = bank.shortName ?? bank.name ?? ''
                  if (nextBin === effectiveBankBin && nextName === bankName) {
                    return
                  }
                  setSelectedBankBin(nextBin)
                  setBankName(nextName)
                  setBankHolder('')
                  setIsNapasVerified(false)
                  setBankLookupError(null)
                }}
                idPrefix="step3-bank"
              />

              <div>
                <label
                  htmlFor="input-bank-account"
                  className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
                >
                  Số tài khoản ngân hàng <span className="text-rose-500">*</span>
                </label>
                <div className="relative mt-1">
                  <input
                    id="input-bank-account"
                    type="text"
                    value={bankAccount}
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^0-9a-zA-Z]/g, '')
                      if (val === bankAccount) {
                        return
                      }
                      setBankAccount(val)
                      setBankHolder('')
                      setIsNapasVerified(false)
                      setBankLookupError(null)
                    }}
                    onBlur={(e) => {
                      if (
                        e.relatedTarget instanceof HTMLElement &&
                        e.relatedTarget.id === 'btn-lookup-napas'
                      ) {
                        return
                      }
                      const cleanAcc = bankAccount.trim()
                      if (
                        cleanAcc.length >= 6 &&
                        effectiveBankBin &&
                        !bankLookupLoading &&
                        !isNapasVerified
                      ) {
                        void handleLookupAccount(effectiveBankBin, cleanAcc)
                      }
                    }}
                    placeholder="VD: 0011001234567 (STK chính chủ)"
                    className={`${INPUT_BASE} mt-0 pr-28 font-mono font-bold`}
                  />
                  <button
                    type="button"
                    id="btn-lookup-napas"
                    disabled={bankLookupLoading || bankAccount.length < 6}
                    onClick={() => void handleLookupAccount()}
                    className="absolute top-1.5 right-1.5 flex cursor-pointer items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {bankLookupLoading && <ArrowClockwise size={13} className="animate-spin" />}
                    <span>{lookupButtonLabel}</span>
                  </button>
                </div>

                {bankLookupError && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                    <Warning size={14} weight="bold" className="shrink-0" />
                    <span>{bankLookupError}</span>
                  </p>
                )}
              </div>

              {/* Tên chủ tài khoản: Tự động điền từ Napas 24/7 */}
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="input-bank-holder"
                    className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
                  >
                    Tên chủ tài khoản ngân hàng <span className="text-rose-500">*</span>
                  </label>
                  {isNapasVerified && (
                    <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                      <CheckCircle size={12} weight="fill" />
                      Đã xác thực Napas 24/7
                    </span>
                  )}
                </div>
                <input
                  id="input-bank-holder"
                  type="text"
                  readOnly
                  value={bankHolder}
                  placeholder="Tự động điền sau khi tra cứu Napas"
                  className={`${INPUT_BASE} cursor-not-allowed bg-zinc-100 font-bold tracking-wider uppercase dark:bg-white/5`}
                />

                {/* Real-time Match Validation Alert */}
                {bankHolder.trim() !== '' && isBankHolderMatch && (
                  <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle size={15} weight="fill" className="shrink-0" />
                    <span>Trùng khớp hoàn toàn với Họ tên trên CCCD: {legalName}</span>
                  </div>
                )}

                {bankHolder.trim() !== '' && !isBankHolderMatch && (
                  <div className="mt-2 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-2.5 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                    <Warning size={15} weight="bold" className="mt-0.5 shrink-0" />
                    <span>
                      Tên chủ tài khoản ngân hàng ({bankHolder}) phải trùng khớp 100% với Họ và tên
                      trên CCCD ({legalName}) để phòng chống gian lận & rửa tiền.
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 4: Cam kết Pháp lý & Hoàn tất */}
          {currentStep === 4 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-white/10 dark:bg-white/5">
                <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                  Tóm tắt hồ sơ đăng ký mở shop:
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-zinc-400">Tên gian hàng:</span>{' '}
                    <span className="font-bold">{name}</span>
                  </div>
                  <div>
                    <span className="text-zinc-400">Đường dẫn:</span>{' '}
                    <span className="font-mono text-blue-600 dark:text-sky-300">/shops/{slug}</span>
                  </div>
                  <div>
                    <span className="text-zinc-400">Chủ shop (CCCD):</span>{' '}
                    <span className="font-bold">{legalName}</span>
                  </div>
                  <div>
                    <span className="text-zinc-400">Số CCCD:</span>{' '}
                    <span className="font-mono font-bold">{idNumber}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-zinc-400">Tài khoản nhận tiền:</span>{' '}
                    <span className="font-bold">
                      {bankAccount} ({bankName}) - {bankHolder}
                    </span>
                  </div>
                </div>
              </div>

              {/* Thông báo thời gian chờ duyệt 1-3 ngày làm việc */}
              <div className="flex items-center gap-2.5 rounded-2xl bg-sky-50 p-3.5 text-xs text-sky-950 dark:bg-sky-500/10 dark:text-sky-200">
                <Clock size={20} weight="bold" className="shrink-0 text-sky-600" />
                <div>
                  <p className="font-bold">Thời gian xét duyệt hồ sơ</p>
                  <p className="mt-0.5 leading-relaxed">
                    Hồ sơ mở shop của bạn sẽ được Ban kiểm duyệt thẩm định trong vòng{' '}
                    <strong>1-3 ngày làm việc</strong> (không tính Thứ 7, Chủ Nhật và ngày Lễ).
                  </p>
                </div>
              </div>

              {/* Cam kết tuân thủ chính sách sàn */}
              <div className="space-y-2.5 rounded-2xl bg-sky-50/70 p-4 dark:bg-sky-500/10">
                <p className="text-xs font-extrabold text-sky-900 dark:text-sky-200">
                  Cam kết người bán & Trách nhiệm pháp lý:
                </p>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-zinc-700 select-none dark:text-zinc-300">
                  <input
                    id="pledge-genuine"
                    type="checkbox"
                    checked={pledgeGenuine}
                    onChange={(e) => setPledgeGenuine(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-600 dark:border-white/15 dark:bg-white/10"
                  />
                  <span>
                    Tôi cam kết chỉ bán sản phẩm thời trang chính hãng, có nguồn gốc xuất xứ rõ
                    ràng, không kinh doanh hàng giả, hàng nhái hoặc vi phạm quyền sở hữu trí tuệ.
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-zinc-700 select-none dark:text-zinc-300">
                  <input
                    id="pledge-legal"
                    type="checkbox"
                    checked={pledgeLegal}
                    onChange={(e) => setPledgeLegal(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-600 dark:border-white/15 dark:bg-white/10"
                  />
                  <span>
                    Tôi hoàn toàn chịu trách nhiệm trước pháp luật và bồi thường 100% thiệt hại phát
                    sinh nếu có hành vi gian lận, lừa đảo hoặc gửi hàng sai lệch cho người mua.
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-zinc-700 select-none dark:text-zinc-300">
                  <input
                    id="pledge-tax"
                    type="checkbox"
                    checked={pledgeTax}
                    onChange={(e) => setPledgeTax(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-600 dark:border-white/15 dark:bg-white/10"
                  />
                  <span>
                    Tôi đồng ý để sàn DHMQ lưu trữ dữ liệu định danh eKYC và cung cấp số liệu doanh
                    thu cho Cơ quan Thuế theo quy định TMĐT Việt Nam.
                  </span>
                </label>
              </div>
            </div>
          )}

          {errorMessage !== null && (
            <div
              id="shop-registration-error"
              className="mt-4 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <WarningCircle size={18} weight="fill" className="shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Footer / Navigation */}
        <div className="mt-6 flex items-center justify-between gap-3 border-t border-zinc-100 pt-4 dark:border-white/10">
          <div>
            {currentStep > 1 && (
              <button
                type="button"
                id="btn-kyc-prev-step"
                onClick={handleBack}
                disabled={isBusy}
                className="flex items-center gap-1.5 rounded-full border border-zinc-200 px-4 py-2.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/10"
              >
                <ArrowLeft size={14} weight="bold" />
                <span>Quay lại</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              id="btn-cancel-shop-registration"
              onClick={handleRequestClose}
              disabled={isBusy}
              className="cursor-pointer rounded-full px-4 py-2.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-white/10"
            >
              Hủy
            </button>

            {currentStep < 4 && (
              <button
                type="button"
                id="btn-kyc-next-step"
                onClick={handleNext}
                disabled={isBusy || (currentStep === 3 && (!isNapasVerified || !isBankHolderMatch))}
                className="btn-primary flex cursor-pointer items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>Tiếp tục</span>
                <ArrowRight size={14} weight="bold" />
              </button>
            )}

            {currentStep === 4 && (
              <button
                type="button"
                id="btn-submit-kyc-registration"
                onClick={function (e) {
                  void handleFinalSubmit(e)
                }}
                disabled={isBusy || !pledgeGenuine || !pledgeLegal || !pledgeTax}
                className="btn-primary flex cursor-pointer items-center gap-2 rounded-full px-6 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShieldCheck size={16} weight="bold" />
                {isBusy && <span>{submitBusyLabel}</span>}
                {!isBusy && <span>{submitIdleLabel}</span>}
              </button>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmCloseOpen}
        title="Đóng biểu mẫu đăng ký mở shop?"
        description="Thông tin eKYC bạn đã nhập sẽ không được lưu lại. Bạn có chắc chắn muốn thoát?"
        confirmLabel="Thoát và hủy dữ liệu"
        cancelLabel="Tiếp tục điền"
        variant="danger"
        onConfirm={function () {
          setConfirmCloseOpen(false)
          onClose()
        }}
        onCancel={function () {
          setConfirmCloseOpen(false)
        }}
      />
    </>
  )
}
