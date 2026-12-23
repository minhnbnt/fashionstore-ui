import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { useList } from '@generated/endpoints/addresses/addresses'
import { useListPaymentMethods } from '@generated/endpoints/public-payments/public-payments'
import {
  ArrowLeft,
  ArrowRight,
  Buildings,
  CaretRight,
  CheckCircle,
  CreditCard,
  House,
  MapPin,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Storefront,
  Ticket,
  Truck,
  WarningCircle,
  X,
} from '@phosphor-icons/react'

import AddressFormModal from '@/components/account/AddressFormModal'
import PlatformVoucherModal from '@/components/checkout/PlatformVoucherModal'
import ShopVoucherModal from '@/components/checkout/ShopVoucherModal'
import Modal from '@/components/Modal'
import Breadcrumb from '@/components/ui/Breadcrumb'
import { PageSkeleton } from '@/components/ui/Skeleton'
import { useCart } from '@/hooks/useCart'
import { useCheckoutPreview } from '@/hooks/useCheckoutPreview'
import { useSessionQuery } from '@/hooks/useSession'
import { fallbackImageOnError, takeData, urlOrPlaceholder } from '@/lib/api/apiAdapters'
import { formatFullAddress, formatVnd } from '@/lib/format'
import { notify } from '@/lib/notifications'
import { codUnavailableReason } from '@/lib/order/orderStatus'
import { groupCartByShop } from '@/lib/shop/cartView'
import { cn, FOCUS_RING_CLASS } from '@/lib/ui/styles'

import type { AddressResponse } from '@generated/model/addressResponse'
import type { CartCheckoutRequest } from '@generated/model/cartCheckoutRequest'
import type { PaymentMethodOption } from '@generated/model/paymentMethodOption'
import type { ShopCheckoutPreview } from '@generated/model/shopCheckoutPreview'

function resolveShippingAddress(fullAddress: string): string {
  if (fullAddress !== '') {
    return fullAddress
  }
  return 'Địa chỉ giao hàng mặc định'
}

function hasErrorText(value: string | null | undefined): boolean {
  return value !== null && value !== undefined && value.trim() !== ''
}

function stepPillClass(status: 'active' | 'done' | 'upcoming'): string {
  if (status === 'active') {
    return 'btn-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold shadow-xs'
  }
  if (status === 'done') {
    return 'inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
  }
  return 'inline-flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-white/70 px-3.5 py-1.5 text-xs font-semibold text-zinc-500 dark:border-white/10 dark:bg-white/5 dark:text-zinc-400'
}

function radioIndicatorClass(selected: boolean): string {
  if (selected) {
    return 'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-blue-600 dark:border-sky-400'
  }
  return 'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-zinc-300 dark:border-white/25'
}

interface FeeState {
  loading: boolean
  error: boolean
}

// Hiển thị một số tiền phí ship từ bản xem trước của server: đang tính / lỗi / miễn phí / số tiền.
function ShippingFeeValue(props: { fee: number | undefined; state: FeeState }) {
  if (props.fee === undefined) {
    if (props.state.loading) {
      return <span className="text-zinc-500 dark:text-zinc-400">Đang tính…</span>
    }
    return <span className="text-zinc-500 dark:text-zinc-400">—</span>
  }
  if (props.fee === 0) {
    return <span className="text-emerald-600 dark:text-emerald-300">Miễn phí</span>
  }
  return <span className="tabular-nums">{formatVnd(props.fee)}</span>
}

function ShopShippingRow(props: { quote: ShopCheckoutPreview }) {
  const amountToFreeShip = props.quote.amountToFreeShip ?? 0
  return (
    <div className="mt-2 rounded-2xl border border-zinc-200/80 bg-white/60 px-3.5 py-2.5 text-xs dark:border-white/10 dark:bg-white/5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
          <Truck size={14} weight="bold" className="shrink-0" />
          Phí vận chuyển đơn này
        </span>
        <span className="font-extrabold text-[#17203a] dark:text-white">
          <ShippingFeeValue
            fee={props.quote.shippingFee}
            state={{ loading: false, error: false }}
          />
        </span>
      </div>
      {amountToFreeShip > 0 && (
        <p className="mt-1 text-zinc-500 dark:text-zinc-400">
          Mua thêm{' '}
          <strong className="font-extrabold text-blue-700 tabular-nums dark:text-sky-300">
            {formatVnd(amountToFreeShip)}
          </strong>{' '}
          từ shop này để được miễn phí vận chuyển
        </p>
      )}
    </div>
  )
}

function CheckoutSteps(props: { hasAddress: boolean }) {
  let step1Status: 'active' | 'done' | 'upcoming' = 'active'
  let step2Status: 'active' | 'done' | 'upcoming' = 'upcoming'
  let step3Status: 'active' | 'done' | 'upcoming' = 'upcoming'
  if (props.hasAddress) {
    step1Status = 'done'
    step2Status = 'done'
    step3Status = 'active'
  }

  return (
    <ol aria-label="Các bước thanh toán" className="mt-4 flex flex-wrap items-center gap-2">
      <li className={stepPillClass(step1Status)}>
        {step1Status === 'done' && <CheckCircle size={14} weight="fill" />}
        <span>1. Địa chỉ</span>
      </li>
      <li aria-hidden="true" className="text-zinc-400 dark:text-zinc-500">
        <CaretRight size={14} weight="bold" />
      </li>
      <li className={stepPillClass(step2Status)}>
        {step2Status === 'done' && <CheckCircle size={14} weight="fill" />}
        <span>2. Thanh toán</span>
      </li>
      <li aria-hidden="true" className="text-zinc-400 dark:text-zinc-500">
        <CaretRight size={14} weight="bold" />
      </li>
      <li className={stepPillClass(step3Status)}>
        <span>3. Xác nhận</span>
      </li>
    </ol>
  )
}

export default function Checkout() {
  const cart = useCart()
  const { data: session } = useSessionQuery()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  // Cart chi truyen mon da tick; rong = checkout ca gio.
  const wanted = (params.get('variantIds') ?? '').split(',').filter(function (id) {
    return id !== ''
  })

  const [pickerOpen, setPickerOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null)
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'COD' | 'VIETQR'>('COD')
  const [selectedVouchers, setSelectedVouchers] = useState<Record<string, string>>({})
  const [selectedAdminVouchers, setSelectedAdminVouchers] = useState<Record<string, string>>({})
  const [activeAdminVoucherShop, setActiveAdminVoucherShop] = useState<{
    shopId: string
    shopName: string
  } | null>(null)
  const [activeVoucherShop, setActiveVoucherShop] = useState<{
    shopId: string
    shopName: string
  } | null>(null)

  const addressesQuery = useList({
    query: {
      enabled: cart.isLoggedIn,
    },
  })

  const paymentMethodsQuery = useListPaymentMethods({
    query: {
      enabled: cart.isLoggedIn,
    },
  })

  let codMinTotal = 0
  let codMaxTotal = 0
  let codOption: PaymentMethodOption | null = {
    code: 'COD',
    name: 'Thanh toán khi nhận hàng (COD)',
  }
  let vietQrOption: PaymentMethodOption | null = {
    code: 'VIETQR',
    name: 'Chuyển khoản ngân hàng (VietQR)',
  }
  if (paymentMethodsQuery?.data !== undefined) {
    const pmData = takeData(paymentMethodsQuery.data)
    codMinTotal = pmData.codMinTotal ?? 0
    codMaxTotal = pmData.codMaxTotal ?? 0
    if (pmData.methods !== undefined && pmData.methods.length > 0) {
      codOption =
        pmData.methods.find(function (m) {
          return m.code === 'COD'
        }) ?? null
      vietQrOption =
        pmData.methods.find(function (m) {
          return m.code === 'VIETQR'
        }) ?? null
    }
  }

  let addresses: AddressResponse[] = []
  if (addressesQuery.data !== undefined) {
    addresses = takeData(addressesQuery.data)
  }

  // Chọn địa chỉ hiển thị
  let currentAddress: AddressResponse | null = null
  if (addresses.length > 0) {
    if (selectedAddressId !== null) {
      currentAddress =
        addresses.find(function (a) {
          return a.id === selectedAddressId
        }) || null
    }
    if (currentAddress === null) {
      currentAddress =
        addresses.find(function (a) {
          return a.defaultAddress === true
        }) ||
        addresses[0] ||
        null
    }
  }

  const missingPhone =
    currentAddress !== null &&
    (currentAddress.phoneNumber === undefined ||
      currentAddress.phoneNumber === null ||
      currentAddress.phoneNumber.trim() === '')

  // Chi tinh tren mon duoc chon khi co ?variantIds=, khong thi ca gio.
  let orderItems = cart.items
  if (wanted.length > 0) {
    orderItems = cart.items.filter(function (item) {
      return wanted.includes(item.variantId ?? '')
    })
  }

  const shopGroups = groupCartByShop(orderItems)

  let selectedSubtotal = 0
  for (const item of orderItems) {
    selectedSubtotal += (item.unitPrice ?? 0) * (item.quantity ?? 1)
  }

  // Phí ship và tổng tiền do server tính (mỗi shop 1 đơn), FE chỉ hiển thị.
  const checkoutPreview = useCheckoutPreview(
    wanted,
    cart.isLoggedIn && orderItems.length > 0,
    selectedVouchers,
    selectedAdminVouchers,
  )
  const preview = checkoutPreview.preview
  const shopQuotes = new Map<string, ShopCheckoutPreview>()
  if (preview !== null) {
    for (const shopQuote of preview.shops ?? []) {
      shopQuotes.set(shopQuote.shopId ?? '', shopQuote)
    }
  }
  let displaySubtotal = selectedSubtotal
  if (preview !== null) {
    displaySubtotal = preview.subtotal ?? 0
  }
  let displayTotal = displaySubtotal
  if (preview !== null) {
    displayTotal = preview.total ?? displaySubtotal
  }
  const codBlockReason = codUnavailableReason(displayTotal, codMinTotal, codMaxTotal)
  const codDisabled = codBlockReason !== null || codOption === null

  let paymentMethod: 'COD' | 'VIETQR' = selectedPaymentMethod
  if (paymentMethod === 'COD' && codDisabled && vietQrOption !== null) {
    paymentMethod = 'VIETQR'
  }

  const feeState: FeeState = {
    loading: checkoutPreview.isLoading,
    error: checkoutPreview.isError,
  }
  let totalLabel = '—'
  if (feeState.loading) {
    totalLabel = 'Đang tính…'
  }
  if (preview !== null) {
    totalLabel = formatVnd(preview.total ?? 0)
  }

  function handlePlaceOrder() {
    if (currentAddress === null) {
      notify.warning('Vui lòng thêm hoặc chọn địa chỉ nhận hàng')
      return
    }

    // Mã đang báo lỗi ở bản xem trước: chặn đặt hàng thay vì âm thầm bỏ mã,
    // để người mua không đặt đơn với tổng tiền khác điều họ nghĩ.
    const shopsWithInvalidVoucher: string[] = []
    for (const group of shopGroups) {
      const quote = shopQuotes.get(group.shopId)
      if (quote === undefined) {
        continue
      }
      const shopCode = (selectedVouchers[group.shopId] ?? '').trim()
      const adminCode = (selectedAdminVouchers[group.shopId] ?? '').trim()
      const hasShopVoucherError = shopCode !== '' && hasErrorText(quote.voucherError)
      const hasAdminVoucherError = adminCode !== '' && hasErrorText(quote.adminVoucherError)
      if (hasShopVoucherError || hasAdminVoucherError) {
        shopsWithInvalidVoucher.push(group.shopName || 'Shop')
      }
    }
    if (shopsWithInvalidVoucher.length > 0) {
      notify.warning(
        'Có mã giảm giá không áp dụng được',
        `Vui lòng đổi hoặc gỡ mã đang báo lỗi ở: ${shopsWithInvalidVoucher.join(', ')}.`,
      )
      return
    }

    const fullAddr = formatFullAddress(currentAddress)
    const nameToUse = currentAddress.recipientName || session?.user.email || 'Khách Hàng'
    const rawPhone = (currentAddress.phoneNumber ?? '').trim()
    let phoneToUse = rawPhone
    if (rawPhone === '') {
      notify.warning(
        'Địa chỉ nhận hàng chưa có số điện thoại',
        'Vui lòng cập nhật SĐT trong Sổ địa chỉ để shipper liên lạc thuận tiện hơn.',
      )
      phoneToUse = '0900000000'
    }

    const payload: CartCheckoutRequest = {
      shippingName: nameToUse,
      shippingPhone: phoneToUse,
      shippingAddress: resolveShippingAddress(fullAddr),
      paymentMethod,
    }
    if (wanted.length > 0) {
      payload.variantIds = wanted
    }

    const validShopVouchers: Record<string, string> = {}
    let hasValidVoucher = false
    for (const [shopId, code] of Object.entries(selectedVouchers)) {
      const trimmedCode = code.trim()
      const quote = shopQuotes.get(shopId)
      const hasVoucherError =
        quote !== undefined &&
        quote.voucherError !== null &&
        quote.voucherError !== undefined &&
        quote.voucherError !== ''
      if (shopId !== '' && trimmedCode !== '' && !hasVoucherError) {
        validShopVouchers[shopId] = trimmedCode
        hasValidVoucher = true
      }
    }
    if (hasValidVoucher) {
      payload.shopVouchers = validShopVouchers
    }

    const validAdminVouchers: Record<string, string> = {}
    let hasValidAdminVoucher = false
    for (const [shopId, code] of Object.entries(selectedAdminVouchers)) {
      const trimmedCode = code.trim()
      const quote = shopQuotes.get(shopId)
      const hasAdminError =
        quote !== undefined &&
        quote.adminVoucherError !== null &&
        quote.adminVoucherError !== undefined &&
        quote.adminVoucherError !== ''
      if (shopId !== '' && trimmedCode !== '' && !hasAdminError) {
        validAdminVouchers[shopId] = trimmedCode
        hasValidAdminVoucher = true
      }
    }
    if (hasValidAdminVoucher) {
      payload.adminVouchers = validAdminVouchers
    }

    cart.checkout.mutate(
      { data: payload },
      {
        onSuccess: function (res) {
          if (paymentMethod === 'VIETQR' && res !== undefined) {
            const createdOrders = takeData(res)
            const firstOrder = createdOrders[0]
            if (firstOrder?.paymentTxnRef) {
              notify.success('Đặt hàng thành công', 'Vui lòng quét mã VietQR để thanh toán.')
              void navigate('/payment/qr/' + firstOrder.paymentTxnRef)
              return
            }
          }
          notify.success('Đặt hàng thành công', 'Đơn hàng của bạn đã được tiếp nhận.')
          void navigate('/account/orders')
        },
        onError: function (err) {
          notify.fromError(err, 'checkout', 'Không thể hoàn tất đặt hàng. Vui lòng thử lại.')
        },
      },
    )
  }

  if (!cart.isLoggedIn) {
    return (
      <main className="mx-auto max-w-6xl px-4 pt-24 pb-16 text-center">
        <div className="glass mx-auto max-w-md rounded-3xl p-8">
          <ShoppingBag size={48} className="mx-auto text-blue-600 dark:text-sky-300" />
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">Thanh toán đơn hàng</h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
            Vui lòng đăng nhập để tiến hành đặt hàng.
          </p>
          <Link
            to="/login"
            className="btn-primary mt-6 inline-flex items-center gap-2 rounded-full px-8 py-3 text-sm font-bold"
          >
            <span>Đăng Nhập Ngay</span>
            <ArrowRight size={16} weight="bold" />
          </Link>
        </div>
      </main>
    )
  }

  if (orderItems.length === 0 && (cart.isLoading || cart.isFetching)) {
    return <PageSkeleton />
  }

  if (orderItems.length === 0) {
    return (
      <main className="mx-auto max-w-6xl px-4 pt-24 pb-16 text-center">
        <div className="glass mx-auto max-w-md rounded-3xl p-8">
          <h1 className="text-2xl font-extrabold tracking-tight">
            Không có sản phẩm để thanh toán
          </h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
            Giỏ hàng của bạn đang trống.
          </p>
          <Link
            to="/cart"
            className="btn-primary mt-6 inline-flex items-center gap-2 rounded-full px-8 py-3 text-sm font-bold"
          >
            <ArrowLeft size={16} weight="bold" />
            <span>Về Giỏ Hàng</span>
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-6xl px-4 pt-24 pb-28 lg:pb-16">
      <Breadcrumb
        items={[
          { label: 'Trang chủ', to: '/' },
          { label: 'Giỏ hàng', to: '/cart' },
          { label: 'Thanh toán' },
        ]}
        showHomeIcon={true}
        className="mb-4"
      />

      {/* Header trang thanh toán */}
      <div className="border-b border-zinc-200/70 pb-5 dark:border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Thanh Toán</h1>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
              Xác nhận thông tin giao hàng và đặt hàng
            </p>
          </div>
          <Link
            to="/cart"
            className="flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline dark:text-sky-300"
          >
            <ArrowLeft size={14} weight="bold" />
            <span>Quay lại giỏ hàng</span>
          </Link>
        </div>
        <CheckoutSteps hasAddress={currentAddress !== null} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Cột trái: Địa chỉ & Sản phẩm */}
        <div className="space-y-6 lg:col-span-8">
          {/* Khối Địa chỉ nhận hàng */}
          <div className="glass rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-2xl bg-gradient-to-br from-[#312e81] via-[#1d4ed8] to-[#38bdf8] text-white shadow-lg">
                  <MapPin size={16} weight="fill" />
                </span>
                <span className="text-sm font-extrabold text-[#17203a] dark:text-[#e2e8f0]">
                  Địa chỉ nhận hàng
                </span>
              </div>
              <button
                type="button"
                onClick={function () {
                  if (addresses.length > 0) {
                    setPickerOpen(true)
                  } else {
                    setFormOpen(true)
                  }
                }}
                className={cn(
                  'cursor-pointer rounded-full px-2 py-1 text-xs font-bold text-blue-700 hover:underline dark:text-sky-300',
                  FOCUS_RING_CLASS,
                )}
              >
                {addresses.length > 0 && 'Thay Đổi'}
                {addresses.length === 0 && 'Thêm mới'}
              </button>
            </div>

            {currentAddress !== null && (
              <div className="mt-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-[#17203a] dark:text-white">
                    {currentAddress.recipientName || session?.user.email}
                  </span>
                  <span className="text-zinc-300 dark:text-white/20">|</span>
                  <span className="text-xs font-semibold text-zinc-700 tabular-nums dark:text-zinc-300">
                    {currentAddress.phoneNumber || 'Chưa có SĐT'}
                  </span>

                  {currentAddress.label === 'HOME' && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-white/80 px-2.5 py-0.5 text-[10px] font-bold text-zinc-600 dark:border-white/15 dark:bg-white/10 dark:text-zinc-300">
                      <House size={11} weight="fill" />
                      Nhà riêng
                    </span>
                  )}
                  {currentAddress.label === 'OFFICE' && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-white/80 px-2.5 py-0.5 text-[10px] font-bold text-zinc-600 dark:border-white/15 dark:bg-white/10 dark:text-zinc-300">
                      <Buildings size={11} weight="fill" />
                      Công ty
                    </span>
                  )}
                  {currentAddress.label === 'OTHER' && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-white/80 px-2.5 py-0.5 text-[10px] font-bold text-zinc-600 dark:border-white/15 dark:bg-white/10 dark:text-zinc-300">
                      <MapPin size={11} weight="fill" />
                      Khác
                    </span>
                  )}

                  {currentAddress.defaultAddress === true && (
                    <span className="shrink-0 rounded-full bg-gradient-to-r from-[#312e81] via-[#1d4ed8] to-[#38bdf8] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                      Mặc định
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300">
                  {formatFullAddress(currentAddress)}
                </p>

                {missingPhone && (
                  <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
                    <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
                    <span>
                      Địa chỉ này chưa có số điện thoại liên hệ. Bạn nên cập nhật số điện thoại để
                      shipper dễ dàng liên lạc khi giao hàng.
                    </span>
                  </div>
                )}
              </div>
            )}

            {currentAddress === null && (
              <div className="mt-4 rounded-2xl border border-zinc-200/80 bg-white/60 p-4 text-center dark:border-white/10 dark:bg-white/5">
                <p className="text-xs text-zinc-600 dark:text-zinc-300">
                  Bạn chưa có địa chỉ nhận hàng nào trong sổ địa chỉ.
                </p>
                <button
                  type="button"
                  onClick={function () {
                    setFormOpen(true)
                  }}
                  className="btn-primary mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold"
                >
                  <Plus size={14} weight="bold" />
                  <span>Thêm địa chỉ mới</span>
                </button>
              </div>
            )}
          </div>

          {/* Danh sách sản phẩm đặt mua nhóm theo shop */}
          <div className="glass rounded-3xl p-6">
            <h2 className="text-sm font-extrabold text-[#17203a] dark:text-white">
              Sản Phẩm Đặt Mua ({orderItems.length})
            </h2>

            <div className="mt-4 space-y-5">
              {shopGroups.map(function (group, groupIdx) {
                const shopQuote = shopQuotes.get(group.shopId)
                return (
                  <div key={group.shopId || `shop-group-${groupIdx}`}>
                    {group.shopName !== '' && (
                      <div className="mb-2 flex items-center gap-1.5 border-b border-zinc-200/70 pb-2 text-xs font-extrabold text-[#17203a] dark:border-white/10 dark:text-white">
                        <Storefront
                          size={15}
                          weight="bold"
                          className="shrink-0 text-blue-700 dark:text-sky-300"
                        />
                        <span>{group.shopName}</span>
                      </div>
                    )}

                    <div className="divide-y divide-zinc-200/70 dark:divide-white/10">
                      {group.items.map(function (item) {
                        const lineTotal = (item.unitPrice ?? 0) * (item.quantity ?? 1)
                        return (
                          <div key={item.variantId} className="flex items-center gap-3.5 py-3">
                            <img
                              src={urlOrPlaceholder(item.imageUrl)}
                              alt={item.productName ?? 'Sản phẩm'}
                              loading="lazy"
                              onError={fallbackImageOnError}
                              className="h-14 w-14 shrink-0 rounded-2xl border border-zinc-200/80 bg-zinc-100 object-cover dark:border-white/10 dark:bg-white/5"
                            />
                            <div className="min-w-0 flex-1">
                              {item.productId !== undefined && (
                                <Link
                                  to={`/product/${item.productId}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block truncate text-sm font-bold text-[#17203a] transition hover:text-blue-700 hover:underline dark:text-white dark:hover:text-sky-300"
                                  title="Xem chi tiết sản phẩm (mở tab mới)"
                                >
                                  {item.productName}
                                </Link>
                              )}
                              {item.productId === undefined && (
                                <p className="truncate text-sm font-bold text-[#17203a] dark:text-white">
                                  {item.productName}
                                </p>
                              )}
                              <p className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                                {item.variantLabel} × {item.quantity}
                              </p>
                            </div>
                            <span className="shrink-0 text-sm font-extrabold text-[#17203a] tabular-nums dark:text-zinc-100">
                              {formatVnd(lineTotal)}
                            </span>
                          </div>
                        )
                      })}
                    </div>

                    {shopQuote !== undefined && <ShopShippingRow quote={shopQuote} />}

                    {group.shopId !== '' && (
                      <div className="mt-2 rounded-2xl border border-zinc-200/80 bg-white/60 px-3.5 py-2.5 text-xs dark:border-white/10 dark:bg-white/5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                            <Ticket
                              size={14}
                              weight="bold"
                              className="shrink-0 text-blue-700 dark:text-sky-300"
                            />
                            <span>Voucher của Shop</span>
                            {Boolean(selectedVouchers[group.shopId] || shopQuote?.voucherCode) && (
                              <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                                {selectedVouchers[group.shopId] || shopQuote?.voucherCode}
                              </span>
                            )}
                          </span>

                          <div className="flex items-center gap-2">
                            {(shopQuote?.discountAmount ?? 0) > 0 && (
                              <span className="font-extrabold text-emerald-600 tabular-nums dark:text-emerald-300">
                                -{formatVnd(shopQuote?.discountAmount ?? 0)}
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={function () {
                                setActiveVoucherShop({
                                  shopId: group.shopId,
                                  shopName: group.shopName,
                                })
                              }}
                              className={cn(
                                'cursor-pointer font-bold text-blue-700 hover:underline dark:text-sky-300',
                                FOCUS_RING_CLASS,
                              )}
                            >
                              {Boolean(selectedVouchers[group.shopId]) && 'Đổi mã'}
                              {!selectedVouchers[group.shopId] && 'Chọn hoặc nhập mã'}
                            </button>

                            {Boolean(selectedVouchers[group.shopId]) && (
                              <button
                                type="button"
                                aria-label={`Gỡ mã giảm giá của ${group.shopName || 'Shop'}`}
                                onClick={function () {
                                  setSelectedVouchers(function (prev) {
                                    const next = { ...prev }
                                    delete next[group.shopId]
                                    return next
                                  })
                                }}
                                className="inline-flex cursor-pointer items-center text-zinc-400 hover:text-rose-600 dark:hover:text-rose-300"
                              >
                                <X size={13} weight="bold" />
                              </button>
                            )}
                          </div>
                        </div>

                        {Boolean(shopQuote?.voucherError) && (
                          <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                            <WarningCircle size={13} weight="fill" className="shrink-0" />
                            <span>{shopQuote?.voucherError}</span>
                          </p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 pt-2 dark:border-white/10">
                          <span className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                            <Ticket
                              size={14}
                              weight="bold"
                              className="shrink-0 text-blue-700 dark:text-sky-300"
                            />
                            <span>Voucher sàn</span>
                            {Boolean(
                              selectedAdminVouchers[group.shopId] || shopQuote?.adminVoucherCode,
                            ) && (
                              <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                                {selectedAdminVouchers[group.shopId] || shopQuote?.adminVoucherCode}
                              </span>
                            )}
                          </span>

                          <div className="flex items-center gap-2">
                            {(shopQuote?.adminDiscountAmount ?? 0) > 0 && (
                              <span className="font-extrabold text-emerald-600 tabular-nums dark:text-emerald-300">
                                -{formatVnd(shopQuote?.adminDiscountAmount ?? 0)}
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={function () {
                                setActiveAdminVoucherShop({
                                  shopId: group.shopId,
                                  shopName: group.shopName,
                                })
                              }}
                              className={cn(
                                'cursor-pointer font-bold text-blue-700 hover:underline dark:text-sky-300',
                                FOCUS_RING_CLASS,
                              )}
                            >
                              {Boolean(selectedAdminVouchers[group.shopId]) && 'Đổi mã'}
                              {!selectedAdminVouchers[group.shopId] && 'Chọn hoặc nhập mã'}
                            </button>

                            {Boolean(selectedAdminVouchers[group.shopId]) && (
                              <button
                                type="button"
                                aria-label={`Gỡ voucher sàn của ${group.shopName || 'Shop'}`}
                                onClick={function () {
                                  setSelectedAdminVouchers(function (prev) {
                                    const next = { ...prev }
                                    delete next[group.shopId]
                                    return next
                                  })
                                }}
                                className="inline-flex cursor-pointer items-center text-zinc-400 hover:text-rose-600 dark:hover:text-rose-300"
                              >
                                <X size={13} weight="bold" />
                              </button>
                            )}
                          </div>
                        </div>

                        {Boolean(shopQuote?.adminVoucherError) && (
                          <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                            <WarningCircle size={13} weight="fill" className="shrink-0" />
                            <span>{shopQuote?.adminVoucherError}</span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Phương thức vận chuyển & thanh toán */}
          <div className="glass rounded-3xl p-6">
            <h2 className="text-sm font-extrabold text-[#17203a] dark:text-white">
              Phương thức vận chuyển &amp; thanh toán
            </h2>

            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-white/70 p-4 text-xs dark:border-white/10 dark:bg-white/5">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#312e81] via-[#1d4ed8] to-[#38bdf8] text-white shadow-lg">
                    <Truck size={20} weight="fill" />
                  </span>
                  <div>
                    <p className="font-extrabold text-[#17203a] dark:text-white">
                      Vận chuyển tiêu chuẩn (Toàn quốc)
                    </p>
                    <p className="text-zinc-600 dark:text-zinc-300">
                      Dự kiến nhận hàng trong 2-3 ngày · mỗi shop giao một kiện riêng
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-extrabold text-[#17203a] dark:text-white">
                  <ShippingFeeValue fee={preview?.shippingFee} state={feeState} />
                </span>
              </div>

              <fieldset className="space-y-3">
                <legend className="sr-only">Chọn phương thức thanh toán</legend>

                <label
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-2xl border p-4 text-xs transition',
                    paymentMethod === 'COD' &&
                      'border-blue-600 bg-blue-600/5 dark:border-sky-400 dark:bg-white/10',
                    paymentMethod !== 'COD' &&
                      'border-zinc-200/80 bg-white/70 dark:border-white/10 dark:bg-white/5',
                    !codDisabled &&
                      'cursor-pointer hover:border-blue-600 dark:hover:border-sky-400',
                    codDisabled && 'cursor-not-allowed opacity-60',
                  )}
                >
                  <input
                    type="radio"
                    name="checkout-payment-method"
                    value="COD"
                    checked={paymentMethod === 'COD'}
                    disabled={codDisabled}
                    onChange={function () {
                      setSelectedPaymentMethod('COD')
                    }}
                    className="sr-only"
                  />
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#312e81] via-[#1d4ed8] to-[#38bdf8] text-white shadow-lg">
                      <CreditCard size={20} weight="fill" />
                    </span>
                    <div>
                      <p className="font-extrabold text-[#17203a] dark:text-white">
                        Thanh toán khi nhận hàng (COD)
                      </p>
                      <p className="text-zinc-600 dark:text-zinc-300">
                        Kiểm tra hàng trước khi thanh toán cho shipper
                      </p>
                      {codBlockReason !== null && (
                        <p className="mt-1 font-semibold text-amber-700 dark:text-amber-300">
                          {codBlockReason}
                        </p>
                      )}
                    </div>
                  </div>
                  <span aria-hidden="true" className={radioIndicatorClass(paymentMethod === 'COD')}>
                    {paymentMethod === 'COD' && (
                      <span className="h-2 w-2 rounded-full bg-blue-600 dark:bg-sky-400" />
                    )}
                  </span>
                </label>

                {vietQrOption !== null && (
                  <label
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-xs transition hover:border-blue-600 dark:hover:border-sky-400',
                      paymentMethod === 'VIETQR' &&
                        'border-blue-600 bg-blue-600/5 dark:border-sky-400 dark:bg-white/10',
                      paymentMethod !== 'VIETQR' &&
                        'border-zinc-200/80 bg-white/70 dark:border-white/10 dark:bg-white/5',
                    )}
                  >
                    <input
                      type="radio"
                      name="checkout-payment-method"
                      value="VIETQR"
                      checked={paymentMethod === 'VIETQR'}
                      onChange={function () {
                        setSelectedPaymentMethod('VIETQR')
                      }}
                      className="sr-only"
                    />
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#312e81] via-[#1d4ed8] to-[#38bdf8] text-white shadow-lg">
                        <QrCode size={20} weight="fill" />
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-extrabold text-[#17203a] dark:text-white">
                            Chuyển khoản ngân hàng (VietQR)
                          </p>
                          {Boolean(vietQrOption.bankName || vietQrOption.bankCode) && (
                            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800 dark:bg-sky-500/15 dark:text-sky-200">
                              {vietQrOption.bankName || vietQrOption.bankCode}
                            </span>
                          )}
                        </div>
                        <p className="text-zinc-600 dark:text-zinc-300">
                          Quét mã QR bằng ứng dụng ngân hàng — Tự động xác nhận
                        </p>
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className={radioIndicatorClass(paymentMethod === 'VIETQR')}
                    >
                      {paymentMethod === 'VIETQR' && (
                        <span className="h-2 w-2 rounded-full bg-blue-600 dark:bg-sky-400" />
                      )}
                    </span>
                  </label>
                )}
              </fieldset>
            </div>
          </div>
        </div>

        {/* Cột phải: Bảng tổng kết thanh toán */}
        <div className="lg:col-span-4">
          <div className="glass sticky top-24 rounded-3xl p-6">
            <h2 className="text-base font-extrabold tracking-tight">Chi tiết thanh toán</h2>

            <div className="mt-5 space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-600 dark:text-zinc-300">Tổng tiền hàng:</span>
                <span className="font-bold text-[#17203a] tabular-nums dark:text-zinc-200">
                  {formatVnd(displaySubtotal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600 dark:text-zinc-300">Phí vận chuyển:</span>
                <span className="font-bold text-[#17203a] dark:text-zinc-200">
                  <ShippingFeeValue fee={preview?.shippingFee} state={feeState} />
                </span>
              </div>
              {(preview?.discountAmount ?? 0) > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                  <span>Voucher giảm giá từ Shop:</span>
                  <span className="font-bold tabular-nums">
                    -{formatVnd(preview?.discountAmount ?? 0)}
                  </span>
                </div>
              )}
              {(preview?.adminDiscountAmount ?? 0) > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                  <span>Voucher sàn:</span>
                  <span className="font-bold tabular-nums">
                    -{formatVnd(preview?.adminDiscountAmount ?? 0)}
                  </span>
                </div>
              )}
              <div className="border-t border-zinc-200/70 pt-3 dark:border-white/10">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-extrabold">Tổng thanh toán:</span>
                  <span className="text-xl font-extrabold text-blue-700 tabular-nums dark:text-sky-300">
                    {totalLabel}
                  </span>
                </div>
              </div>
              {feeState.error && (
                <p
                  role="alert"
                  className="flex items-start gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200"
                >
                  <WarningCircle size={14} weight="fill" className="mt-0.5 shrink-0" />
                  <span>Không tính được phí vận chuyển. Vui lòng tải lại trang.</span>
                </p>
              )}
            </div>

            <button
              type="button"
              id="btn-confirm-order"
              onClick={handlePlaceOrder}
              disabled={cart.checkout.isPending || currentAddress === null || preview === null}
              className={cn(
                'btn-primary mt-6 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full py-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50',
                FOCUS_RING_CLASS,
              )}
            >
              {cart.checkout.isPending && <span>Đang xử lý đặt hàng…</span>}
              {!cart.checkout.isPending && paymentMethod === 'COD' && <span>Đặt Hàng (COD)</span>}
              {!cart.checkout.isPending && paymentMethod === 'VIETQR' && (
                <span>Đặt Hàng &amp; Quét Mã QR</span>
              )}
            </button>

            <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
              <ShieldCheck size={14} className="text-emerald-500" />
              <span>Bảo vệ quyền lợi người mua 100%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Place Order Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200/90 bg-white/95 px-4 py-3 shadow-2xl backdrop-blur-md lg:hidden dark:border-white/10 dark:bg-[#11182a]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              Thanh toán COD
            </p>
            <p className="truncate text-base font-extrabold text-blue-700 tabular-nums dark:text-sky-300">
              Tổng: {totalLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={handlePlaceOrder}
            disabled={cart.checkout.isPending || currentAddress === null || preview === null}
            className={cn(
              'btn-primary shrink-0 cursor-pointer rounded-full px-5 py-2.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50',
              FOCUS_RING_CLASS,
            )}
          >
            {cart.checkout.isPending && <span>Đang xử lý…</span>}
            {!cart.checkout.isPending && <span>Đặt hàng ngay</span>}
          </button>
        </div>
      </div>

      {/* Modal Chọn Địa Chỉ Có Sẵn */}
      {pickerOpen && (
        <Modal
          title="Chọn Địa Chỉ Nhận Hàng"
          onClose={function () {
            setPickerOpen(false)
          }}
        >
          <fieldset className="mt-4 max-h-72 space-y-3 overflow-y-auto">
            <legend className="sr-only">Danh sách địa chỉ nhận hàng</legend>
            {addresses.map(function (a) {
              const isSelected = (selectedAddressId ?? currentAddress?.id) === a.id
              let itemClass =
                'flex w-full cursor-pointer items-start gap-3 rounded-2xl border border-zinc-300 bg-white/80 p-4 text-left text-xs transition hover:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/40 dark:border-white/15 dark:bg-white/5 dark:hover:border-sky-400 dark:focus-within:ring-sky-400/45'
              if (isSelected) {
                itemClass =
                  'flex w-full cursor-pointer items-start gap-3 rounded-2xl border border-blue-600 bg-blue-600/5 p-4 text-left text-xs transition focus-within:ring-2 focus-within:ring-blue-600/40 dark:border-sky-400 dark:bg-white/10 dark:focus-within:ring-sky-400/45'
              }
              return (
                <label key={a.id} className={itemClass}>
                  <input
                    type="radio"
                    name="checkout-shipping-address"
                    checked={isSelected}
                    onChange={function () {
                      if (a.id !== undefined) {
                        setSelectedAddressId(a.id)
                        setPickerOpen(false)
                      }
                    }}
                    onClick={function () {
                      if (isSelected) {
                        setPickerOpen(false)
                      }
                    }}
                    className="sr-only"
                  />
                  <span aria-hidden="true" className={radioIndicatorClass(isSelected)}>
                    {isSelected && (
                      <span className="h-2 w-2 rounded-full bg-blue-600 dark:bg-sky-400" />
                    )}
                  </span>
                  <span className="block min-w-0 flex-1 space-y-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#17203a] dark:text-white">
                        {a.recipientName || 'Khách hàng'}
                      </span>
                      <span className="text-zinc-500 tabular-nums dark:text-zinc-400">
                        ({a.phoneNumber || 'Chưa có SĐT'})
                      </span>
                      {a.defaultAddress === true && (
                        <span className="rounded-full bg-gradient-to-r from-[#312e81] via-[#1d4ed8] to-[#38bdf8] px-2 py-0.5 text-[10px] font-bold text-white">
                          Mặc định
                        </span>
                      )}
                    </span>
                    <span className="block text-zinc-600 dark:text-zinc-300">
                      {formatFullAddress(a)}
                    </span>
                  </span>
                </label>
              )
            })}
          </fieldset>

          <div className="mt-5 border-t border-zinc-200/70 pt-4 dark:border-white/10">
            <button
              type="button"
              onClick={function () {
                setPickerOpen(false)
                setFormOpen(true)
              }}
              className="btn-primary flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-bold"
            >
              <Plus size={14} weight="bold" />
              <span>Thêm địa chỉ mới</span>
            </button>
          </div>
        </Modal>
      )}

      {/* Form Thêm Địa Chỉ — dùng chung component với trang Account */}
      {formOpen && (
        <AddressFormModal
          mode="create"
          initial={null}
          onClose={function () {
            setFormOpen(false)
          }}
          onSaved={function (a) {
            if (a.id !== undefined) {
              setSelectedAddressId(a.id)
            }
          }}
        />
      )}

      {/* Modal Chọn hoặc Nhập Mã Giảm Giá Của Shop */}
      {activeVoucherShop !== null && (
        <ShopVoucherModal
          key={activeVoucherShop.shopId}
          open={true}
          shopId={activeVoucherShop.shopId}
          shopName={activeVoucherShop.shopName}
          shopItems={
            shopGroups.find(function (g) {
              return g.shopId === activeVoucherShop.shopId
            })?.items ?? []
          }
          currentCode={selectedVouchers[activeVoucherShop.shopId] ?? null}
          onApply={function (code) {
            const targetShopId = activeVoucherShop.shopId
            setSelectedVouchers(function (prev) {
              const next = { ...prev }
              if (code === null || code.trim() === '') {
                delete next[targetShopId]
              } else {
                next[targetShopId] = code.trim().toUpperCase()
              }
              return next
            })
          }}
          onClose={function () {
            setActiveVoucherShop(null)
          }}
        />
      )}
      {activeAdminVoucherShop !== null && (
        <PlatformVoucherModal
          key={activeAdminVoucherShop.shopId}
          open={true}
          shopName={activeAdminVoucherShop.shopName}
          orderBase={
            (shopQuotes.get(activeAdminVoucherShop.shopId)?.subtotal ?? 0) -
            (shopQuotes.get(activeAdminVoucherShop.shopId)?.discountAmount ?? 0)
          }
          cartSubtotal={preview?.subtotal ?? selectedSubtotal}
          currentCode={selectedAdminVouchers[activeAdminVoucherShop.shopId] ?? null}
          onApply={function (code) {
            const targetShopId = activeAdminVoucherShop.shopId
            setSelectedAdminVouchers(function (prev) {
              const next = { ...prev }
              if (code === null || code.trim() === '') {
                delete next[targetShopId]
              } else {
                next[targetShopId] = code.trim().toUpperCase()
              }
              return next
            })
          }}
          onClose={function () {
            setActiveAdminVoucherShop(null)
          }}
        />
      )}
    </main>
  )
}
