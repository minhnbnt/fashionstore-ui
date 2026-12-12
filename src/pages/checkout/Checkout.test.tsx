import { MemoryRouter, Route, Routes, useParams } from 'react-router'

// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import Checkout from './Checkout'

import type { AddressResponse } from '@generated/model/addressResponse'
import type { CartCheckoutRequest } from '@generated/model/cartCheckoutRequest'
import type { CartItemResponse } from '@generated/model/cartItemResponse'
import type { CheckoutPreviewResponse } from '@generated/model/checkoutPreviewResponse'
import type { OrderResponse } from '@generated/model/orderResponse'
import type { PaymentMethodsResponse } from '@generated/model/paymentMethodsResponse'
import type { PublicAdminVoucherResponse } from '@generated/model/publicAdminVoucherResponse'
import type { PublicShopVoucherResponse } from '@generated/model/publicShopVoucherResponse'
import type { ShopCheckoutPreview } from '@generated/model/shopCheckoutPreview'

const {
  checkoutMutate,
  mockUseList1,
  mockUseListPaymentMethods,
  mockUseListPublicShopVouchers,
  mockUseListPublicAdminVouchers,
  mockUseCheckoutPreview,
  mockNotifySuccess,
  mockNotifyWarning,
  mockNotifyFromError,
  state,
} = vi.hoisted(() => ({
  checkoutMutate: vi.fn<
    (
      variables: { data: CartCheckoutRequest },
      options?: {
        onSuccess: (res?: { status: 201; data: OrderResponse[]; headers: Headers }) => void
        onError: (err?: unknown) => void
      },
    ) => void
  >(),
  mockUseList1: vi.fn(),
  mockUseListPaymentMethods: vi.fn(),
  mockUseListPublicShopVouchers: vi.fn(),
  mockUseListPublicAdminVouchers: vi.fn(),
  mockUseCheckoutPreview: vi.fn(),
  mockNotifySuccess: vi.fn(),
  mockNotifyWarning: vi.fn(),
  mockNotifyFromError: vi.fn(),
  state: {
    isLoggedIn: true,
    items: [] as CartItemResponse[],
  },
}))

vi.mock('@/lib/notifications', () => ({
  notify: {
    success: mockNotifySuccess,
    warning: mockNotifyWarning,
    fromError: mockNotifyFromError,
    error: vi.fn(),
    info: vi.fn(),
  },
}))

vi.mock('@/hooks/useCart', () => ({
  useCart: () => ({
    isLoggedIn: state.isLoggedIn,
    items: state.items,
    totalQuantity: 0,
    checkout: { mutate: checkoutMutate, isPending: false },
  }),
}))

vi.mock('@/hooks/useCheckoutPreview', () => ({
  useCheckoutPreview: mockUseCheckoutPreview,
}))

vi.mock('@/hooks/useSession', () => ({
  useSessionQuery: () => ({
    data: { user: { email: 'buyer@test.vn' } },
  }),
}))

vi.mock('@generated/endpoints/addresses/addresses', () => ({
  useList: mockUseList1,
}))

vi.mock('@generated/endpoints/public-payments/public-payments', () => ({
  useListPaymentMethods: mockUseListPaymentMethods,
}))

vi.mock('@generated/endpoints/shop-vouchers/shop-vouchers', () => ({
  useListPublicShopVouchers: mockUseListPublicShopVouchers,
}))

vi.mock('@generated/endpoints/platform-vouchers/platform-vouchers', () => ({
  useListPublicAdminVouchers: mockUseListPublicAdminVouchers,
}))

function defaultPaymentMethods(
  overrides: Partial<PaymentMethodsResponse> = {},
): PaymentMethodsResponse {
  return {
    methods: [
      { code: 'COD', name: 'Thanh toán khi nhận hàng (COD)' },
      {
        code: 'VIETQR',
        name: 'Chuyển khoản ngân hàng (VietQR)',
        bankCode: 'MB',
        bankName: 'MB Bank',
        sandboxMode: true,
      },
    ],
    codMinTotal: 0,
    codMaxTotal: 10000000,
    paymentHoldMinutes: 15,
    ...overrides,
  }
}

function QrRouteProbe() {
  const { txnRef } = useParams()
  return <p>qr-page:{txnRef}</p>
}

function addresses(): AddressResponse[] {
  return [
    {
      id: 'addr-1',
      recipientName: 'Nguyễn Văn A',
      phoneNumber: '0901112222',
      fullAddress: '123 Lê Lợi, P. Bến Nghé, Q.1, TP.HCM',
      label: 'HOME',
      defaultAddress: true,
    },
    {
      id: 'addr-2',
      recipientName: 'Trần Thị B',
      phoneNumber: '0903334444',
      fullAddress: '456 Nguyễn Huệ, P.1, Q.1, TP.HCM',
      label: 'OFFICE',
      defaultAddress: false,
    },
  ]
}

function cartItems(): CartItemResponse[] {
  return [
    {
      variantId: 'v-1',
      productId: 'p-1',
      shopId: 'shop-a',
      shopName: 'Shop A',
      productName: 'Áo Sơ Mi Lụa',
      variantLabel: 'M / Đen',
      unitPrice: 199000,
      quantity: 2,
    },
    {
      variantId: 'v-2',
      productId: 'p-2',
      shopId: 'shop-a',
      shopName: 'Shop A',
      productName: 'Quần Jeans',
      variantLabel: 'L / Xanh',
      unitPrice: 350000,
      quantity: 1,
    },
  ]
}

function shopQuote(
  shopId: string,
  subtotal: number,
  shippingFee: number,
  amountToFreeShip: number,
): ShopCheckoutPreview {
  return {
    shopId,
    itemCount: 1,
    subtotal,
    shippingFee,
    originalShippingFee: 30000,
    freeShipApplied: shippingFee === 0,
    amountToFreeShip,
    total: subtotal + shippingFee,
  }
}

function previewOf(shops: ShopCheckoutPreview[]): CheckoutPreviewResponse {
  let subtotal = 0
  let shippingFee = 0
  for (const shop of shops) {
    subtotal += shop.subtotal ?? 0
    shippingFee += shop.shippingFee ?? 0
  }
  return { shops, subtotal, shippingFee, total: subtotal + shippingFee }
}

function mockPreview(preview: CheckoutPreviewResponse) {
  mockUseCheckoutPreview.mockReturnValue({ preview, isLoading: false, isError: false })
}

function renderCheckout(initialEntry = '/checkout') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/account/orders" element={<p>orders-page</p>} />
        <Route path="/payment/qr/:txnRef" element={<QrRouteProbe />} />
      </Routes>
    </MemoryRouter>,
  )
}

afterEach(cleanup)

beforeEach(() => {
  checkoutMutate.mockReset()
  mockUseList1.mockReset()
  mockUseListPaymentMethods.mockReset()
  mockNotifySuccess.mockReset()
  mockNotifyWarning.mockReset()
  mockNotifyFromError.mockReset()
  mockUseList1.mockReturnValue({ data: { status: 200, data: addresses() } })
  mockUseListPaymentMethods.mockReturnValue({
    data: { status: 200, data: defaultPaymentMethods() },
    isLoading: false,
    isError: false,
  })
  mockUseListPublicShopVouchers.mockReset()
  mockUseListPublicShopVouchers.mockReturnValue({
    data: {
      status: 200,
      data: [
        {
          id: 'vch-1',
          shopId: 'shop-a',
          code: 'SUMMER50K',
          name: 'Giảm 50k mùa hè',
          discountType: 'FIXED_AMOUNT',
          discountValue: 50000,
          minOrderSubtotal: 200000,
          productScope: 'ALL_PRODUCTS',
          usageLimit: 100,
          usedCount: 5,
          perBuyerLimit: 1,
          status: 'ONGOING',
          applicableProductIds: [],
          exhaustedByBuyer: false,
        } satisfies PublicShopVoucherResponse,
      ],
    },
    isLoading: false,
    isError: false,
  })
  mockUseListPublicAdminVouchers.mockReset()
  mockUseListPublicAdminVouchers.mockReturnValue({
    data: {
      status: 200,
      data: [
        {
          id: 'adm-1',
          code: 'SALE10',
          name: 'Sàn giảm 10%',
          discountType: 'PERCENTAGE',
          discountValue: 10,
          maxDiscountAmount: 100000,
          minOrderSubtotal: 100000,
          usageLimit: null,
          usedCount: 0,
          status: 'ONGOING',
        } satisfies PublicAdminVoucherResponse,
      ],
    },
    isLoading: false,
    isError: false,
  })
  mockUseCheckoutPreview.mockReset()
  mockPreview(previewOf([shopQuote('shop-a', 748000, 0, 0)]))
  state.isLoggedIn = true
  state.items = cartItems()
})

describe('Checkout — đặt hàng COD (DOM)', () => {
  it('chưa đăng nhập → chặn bằng màn hình yêu cầu đăng nhập', () => {
    state.isLoggedIn = false
    renderCheckout()

    expect(screen.getByText('Vui lòng đăng nhập để tiến hành đặt hàng.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Đăng Nhập Ngay' }).getAttribute('href')).toBe('/login')
  })

  it('không có món nào để thanh toán → màn hình rỗng kèm link về giỏ', () => {
    state.items = []
    renderCheckout()

    expect(screen.getByText('Không có sản phẩm để thanh toán')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Về Giỏ Hàng' }).getAttribute('href')).toBe('/cart')
  })

  it('render đầy đủ: món hàng, địa chỉ mặc định, phí ship lấy từ server (miễn phí)', () => {
    renderCheckout()

    expect(screen.getByText('Thanh Toán')).toBeTruthy()
    expect(screen.getByText('Sản Phẩm Đặt Mua (2)')).toBeTruthy()
    expect(screen.getByText('Áo Sơ Mi Lụa')).toBeTruthy()
    expect(screen.getByText('M / Đen × 2')).toBeTruthy()
    // Địa chỉ mặc định được chọn sẵn
    expect(screen.getByText('Nguyễn Văn A')).toBeTruthy()
    expect(screen.getByText('0901112222')).toBeTruthy()
    expect(screen.getByText('Nhà riêng')).toBeTruthy()
    expect(screen.getByText('Mặc định')).toBeTruthy()
    expect(screen.getByText('123 Lê Lợi, P. Bến Nghé, Q.1, TP.HCM')).toBeTruthy()
    expect(mockUseCheckoutPreview).toHaveBeenCalledWith([], true, {}, {})
    // Server báo đơn shop A được freeship: dòng phí của shop, thẻ vận chuyển, bảng tổng
    expect(screen.getAllByText('Miễn phí')).toHaveLength(3)
    expect(screen.getAllByText('748.000 ₫')).toHaveLength(2)
  })

  it('?variantIds= lọc đúng món, xin server xem trước đúng phần được chọn', () => {
    mockPreview(previewOf([shopQuote('shop-a', 350000, 30000, 150000)]))
    renderCheckout('/checkout?variantIds=v-2')

    expect(screen.getByText('Sản Phẩm Đặt Mua (1)')).toBeTruthy()
    expect(screen.getByText('Quần Jeans')).toBeTruthy()
    expect(screen.queryByText('Áo Sơ Mi Lụa')).toBeNull()
    expect(mockUseCheckoutPreview).toHaveBeenCalledWith(['v-2'], true, {}, {})
    // Phí 30.000 ở dòng shop, thẻ vận chuyển, bảng tổng; tổng 380.000 theo server
    expect(screen.getAllByText('30.000 ₫')).toHaveLength(3)
    expect(screen.getByText('380.000 ₫')).toBeTruthy()
    expect(screen.getByText('150.000 ₫')).toBeTruthy()
  })

  it('giỏ nhiều shop → mỗi shop một phí ship, tổng phí cộng dồn theo server', () => {
    const [first, second] = cartItems()
    state.items = [
      { ...first, shopId: 'shop-a', shopName: 'Shop A' },
      { ...second, shopId: 'shop-b', shopName: 'Shop B' },
    ]
    mockPreview(
      previewOf([
        shopQuote('shop-a', 398000, 30000, 102000),
        shopQuote('shop-b', 350000, 30000, 150000),
      ]),
    )
    renderCheckout()

    expect(screen.getByText('Shop A')).toBeTruthy()
    expect(screen.getByText('Shop B')).toBeTruthy()
    // 30.000 ở 2 dòng shop; tổng phí 60.000 ở thẻ vận chuyển và bảng tổng
    expect(screen.getAllByText('30.000 ₫')).toHaveLength(2)
    expect(screen.getAllByText('60.000 ₫')).toHaveLength(2)
    expect(screen.getByText('808.000 ₫')).toBeTruthy()
  })

  it('đang tính phí ship → khoá nút đặt hàng', () => {
    mockUseCheckoutPreview.mockReturnValue({ preview: null, isLoading: true, isError: false })
    renderCheckout()

    expect(screen.getAllByText('Đang tính…').length).toBeGreaterThan(0)
    const placeOrder = screen.getByRole('button', { name: 'Đặt Hàng (COD)' }) as HTMLButtonElement
    expect(placeOrder.disabled).toBe(true)
  })

  it('không tính được phí ship → báo lỗi và khoá nút đặt hàng', () => {
    mockUseCheckoutPreview.mockReturnValue({ preview: null, isLoading: false, isError: true })
    renderCheckout()

    expect(screen.getByText('Không tính được phí vận chuyển. Vui lòng tải lại trang.')).toBeTruthy()
    const placeOrder = screen.getByRole('button', { name: 'Đặt Hàng (COD)' }) as HTMLButtonElement
    expect(placeOrder.disabled).toBe(true)
  })

  it('đặt hàng thành công → payload đúng thông tin giao hàng, điều hướng sang đơn hàng', async () => {
    checkoutMutate.mockImplementation((_variables, options) => {
      options?.onSuccess()
    })
    const user = userEvent.setup()
    renderCheckout()

    await user.click(screen.getByRole('button', { name: 'Đặt Hàng (COD)' }))

    expect(checkoutMutate).toHaveBeenCalledTimes(1)
    const payload = checkoutMutate.mock.calls[0]?.[0]?.data
    expect(payload).toEqual({
      shippingName: 'Nguyễn Văn A',
      shippingPhone: '0901112222',
      shippingAddress: '123 Lê Lợi, P. Bến Nghé, Q.1, TP.HCM',
      paymentMethod: 'COD',
    })
    expect(mockNotifySuccess).toHaveBeenCalledWith(
      'Đặt hàng thành công',
      'Đơn hàng của bạn đã được tiếp nhận.',
    )
    expect(screen.getByText('orders-page')).toBeTruthy()
  })

  it('đặt hàng lỗi → gọi notify.fromError xin thử lại', async () => {
    const err = new Error('order-failed')
    checkoutMutate.mockImplementation((_variables, options) => {
      options?.onError(err)
    })
    const user = userEvent.setup()
    renderCheckout()

    await user.click(screen.getByRole('button', { name: 'Đặt Hàng (COD)' }))

    expect(mockNotifyFromError).toHaveBeenCalledWith(
      err,
      'checkout',
      'Không thể hoàn tất đặt hàng. Vui lòng thử lại.',
    )
  })

  it('chưa có địa chỉ nào → nút đặt hàng khoá, hiện khối nhắc thêm địa chỉ', () => {
    mockUseList1.mockReturnValue({ data: { status: 200, data: [] } })
    renderCheckout()

    expect(screen.getByText('Bạn chưa có địa chỉ nhận hàng nào trong sổ địa chỉ.')).toBeTruthy()
    const placeOrder = screen.getByRole('button', { name: 'Đặt Hàng (COD)' }) as HTMLButtonElement
    expect(placeOrder.disabled).toBe(true)
  })

  it('Thay Đổi → picker địa chỉ → chọn địa chỉ khác thì khối hiển thị đổi theo', async () => {
    const user = userEvent.setup()
    renderCheckout()

    await user.click(screen.getByRole('button', { name: 'Thay Đổi' }))
    expect(screen.getByText('Chọn Địa Chỉ Nhận Hàng')).toBeTruthy()

    await user.click(screen.getByText('Trần Thị B'))

    expect(screen.queryByText('Chọn Địa Chỉ Nhận Hàng')).toBeNull()
    expect(screen.getByText('Trần Thị B')).toBeTruthy()
    expect(screen.getByText('Công ty')).toBeTruthy()
    // Địa chỉ mới chọn không phải mặc định → badge biến mất
    expect(screen.queryByText('Mặc định')).toBeNull()
  })

  it('địa chỉ thiếu tên/SĐT/địa chỉ → dùng email tài khoản, SĐT và địa chỉ mặc định dự phòng', async () => {
    mockUseList1.mockReturnValue({
      data: { status: 200, data: [{ id: 'addr-3', defaultAddress: true }] },
    })
    checkoutMutate.mockImplementation((_variables, options) => {
      options?.onSuccess()
    })
    const user = userEvent.setup()
    renderCheckout()

    expect(screen.getByText('buyer@test.vn')).toBeTruthy()
    expect(screen.getByText('Chưa có SĐT')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Đặt Hàng (COD)' }))

    const payload = checkoutMutate.mock.calls[0]?.[0]?.data
    expect(payload).toEqual({
      shippingName: 'buyer@test.vn',
      shippingPhone: '0900000000',
      shippingAddress: 'Địa chỉ giao hàng mặc định',
      paymentMethod: 'COD',
    })
  })

  it('hiển thị 2 lựa chọn radio COD và VietQR kèm thông tin ngân hàng', () => {
    renderCheckout()

    const codRadio = screen.getByRole('radio', {
      name: /Thanh toán khi nhận hàng \(COD\)/i,
    }) as HTMLInputElement
    const vietQrRadio = screen.getByRole('radio', {
      name: /Chuyển khoản ngân hàng \(VietQR\)/i,
    }) as HTMLInputElement

    expect(codRadio.checked).toBe(true)
    expect(vietQrRadio.checked).toBe(false)
    expect(screen.getByText(/Quét mã QR bằng ứng dụng ngân hàng — Tự động xác nhận/i)).toBeTruthy()
  })

  it('chọn VIETQR và bấm Đặt Hàng & Quét Mã QR → gửi paymentMethod VIETQR và điều hướng sang /payment/qr/:txnRef', async () => {
    checkoutMutate.mockImplementation((_variables, options) => {
      options?.onSuccess({
        status: 201,
        data: [
          {
            id: 'ord-qr-1',
            code: 'ORD-QR-1',
            status: 'AWAITING_PAYMENT',
            paymentMethod: 'VIETQR',
            paymentTxnRef: 'DHMQ1234567890',
          },
        ],
        headers: new Headers(),
      })
    })
    const user = userEvent.setup()
    renderCheckout()

    await user.click(screen.getByRole('radio', { name: /Chuyển khoản ngân hàng \(VietQR\)/i }))

    const placeOrderBtn = screen.getByRole('button', { name: 'Đặt Hàng & Quét Mã QR' })
    expect(placeOrderBtn).toBeTruthy()

    await user.click(placeOrderBtn)

    expect(checkoutMutate).toHaveBeenCalledTimes(1)
    const payload = checkoutMutate.mock.calls[0]?.[0]?.data
    expect(payload).toEqual({
      shippingName: 'Nguyễn Văn A',
      shippingPhone: '0901112222',
      shippingAddress: '123 Lê Lợi, P. Bến Nghé, Q.1, TP.HCM',
      paymentMethod: 'VIETQR',
    })
    expect(screen.getByText('qr-page:DHMQ1234567890')).toBeTruthy()
  })

  it('tổng đơn vượt codMaxTotal → radio COD bị disabled kèm lý do từ codUnavailableReason và tự chọn VIETQR', () => {
    mockPreview(previewOf([shopQuote('shop-a', 15000000, 0, 0)]))
    renderCheckout()

    const codRadio = screen.getByRole('radio', {
      name: /Thanh toán khi nhận hàng \(COD\)/i,
    }) as HTMLInputElement
    const vietQrRadio = screen.getByRole('radio', {
      name: /Chuyển khoản ngân hàng \(VietQR\)/i,
    }) as HTMLInputElement

    expect(codRadio.disabled).toBe(true)
    expect(screen.getByText('Đơn hàng trên 10.000.000 ₫ không hỗ trợ thanh toán COD')).toBeTruthy()
    expect(vietQrRadio.checked).toBe(true)
    expect(screen.getByRole('button', { name: 'Đặt Hàng & Quét Mã QR' })).toBeTruthy()
  })

  it('hiển thị dòng Voucher của Shop dưới mỗi khối Shop; khi mở modal nhập mã giảm giá thì gọi useCheckoutPreview với shopVouchers', async () => {
    const user = userEvent.setup()
    renderCheckout()

    expect(screen.getByText('Voucher của Shop')).toBeTruthy()
    await user.click(
      screen.getAllByRole('button', { name: /Chọn hoặc nhập mã/i })[0] as HTMLElement,
    )

    const input = screen.getByPlaceholderText(/Nhập mã giảm giá của Shop/i)
    await user.type(input, 'summer50k')
    await user.click(screen.getByRole('button', { name: 'Áp dụng' }))

    expect(mockUseCheckoutPreview).toHaveBeenLastCalledWith([], true, { 'shop-a': 'SUMMER50K' }, {})
  })

  it('khi preview trả về discountAmount = 50000 thì hiển thị -50.000 ₫ ở dòng Shop và bảng Chi tiết thanh toán, bấm Đặt hàng gửi kèm shopVouchers', async () => {
    mockUseCheckoutPreview.mockImplementation(
      (_variantIds: string[], _enabled: boolean, shopVouchers?: Record<string, string>) => {
        if (shopVouchers?.['shop-a'] === 'SUMMER50K') {
          return {
            preview: {
              shops: [
                {
                  ...shopQuote('shop-a', 748000, 0, 0),
                  voucherCode: 'SUMMER50K',
                  discountAmount: 50000,
                  total: 698000,
                },
              ],
              subtotal: 748000,
              shippingFee: 0,
              discountAmount: 50000,
              total: 698000,
            },
            isLoading: false,
            isError: false,
          }
        }
        return {
          preview: previewOf([shopQuote('shop-a', 748000, 0, 0)]),
          isLoading: false,
          isError: false,
        }
      },
    )
    checkoutMutate.mockImplementation((_variables, options) => {
      options?.onSuccess()
    })

    const user = userEvent.setup()
    renderCheckout()

    await user.click(
      screen.getAllByRole('button', { name: /Chọn hoặc nhập mã/i })[0] as HTMLElement,
    )
    await user.click(screen.getByRole('button', { name: /Dùng mã SUMMER50K/i }))

    expect(screen.getByText('Voucher giảm giá từ Shop:')).toBeTruthy()
    expect(screen.getAllByText('-50.000 ₫').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('698.000 ₫')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Đặt Hàng (COD)' }))

    expect(checkoutMutate).toHaveBeenCalledTimes(1)
    const payload = checkoutMutate.mock.calls[0]?.[0]?.data
    expect(payload).toEqual({
      shippingName: 'Nguyễn Văn A',
      shippingPhone: '0901112222',
      shippingAddress: '123 Lê Lợi, P. Bến Nghé, Q.1, TP.HCM',
      paymentMethod: 'COD',
      shopVouchers: {
        'shop-a': 'SUMMER50K',
      },
    })
  })

  it('chọn voucher sàn ở một shop gửi adminVouchers vào preview', async () => {
    const user = userEvent.setup()
    renderCheckout()

    expect(screen.getByText('Voucher sàn')).toBeTruthy()
    const buttons = screen.getAllByRole('button', { name: /Chọn hoặc nhập mã/i })
    await user.click(buttons[1] as HTMLElement)
    await user.click(screen.getByRole('button', { name: /Dùng mã SALE10/i }))

    expect(mockUseCheckoutPreview).toHaveBeenLastCalledWith([], true, {}, { 'shop-a': 'SALE10' })
  })

  it('hiển thị dòng "Voucher sàn" và tổng giảm sàn', () => {
    mockPreview({
      shops: [
        {
          ...shopQuote('shop-a', 748000, 0, 0),
          adminVoucherCode: 'SALE10',
          adminDiscountAmount: 45000,
          total: 703000,
        },
      ],
      subtotal: 748000,
      shippingFee: 0,
      adminDiscountAmount: 45000,
      total: 703000,
    })
    renderCheckout()

    expect(screen.getByText('Voucher sàn:')).toBeTruthy()
    expect(screen.getAllByText('-45.000 ₫')).toHaveLength(2)
  })

  it('voucher sàn đang lỗi: chặn đặt hàng và nhắc đổi hoặc gỡ mã; gỡ mã xong thì đặt được', async () => {
    mockUseCheckoutPreview.mockImplementation(
      (
        _variantIds: string[],
        _enabled: boolean,
        _shopVouchers?: Record<string, string>,
        adminVouchers?: Record<string, string>,
      ) => {
        if (adminVouchers?.['shop-a'] === 'SALE10') {
          return {
            preview: previewOf([
              {
                ...shopQuote('shop-a', 748000, 0, 0),
                adminVoucherError: 'Mã đã được dùng cho đơn khác',
              },
            ]),
            isLoading: false,
            isError: false,
          }
        }
        return {
          preview: previewOf([shopQuote('shop-a', 748000, 0, 0)]),
          isLoading: false,
          isError: false,
        }
      },
    )
    checkoutMutate.mockImplementation((_variables, options) => {
      options?.onSuccess()
    })
    const user = userEvent.setup()
    renderCheckout()

    const buttons = screen.getAllByRole('button', { name: /Chọn hoặc nhập mã/i })
    await user.click(buttons[1] as HTMLElement)
    await user.click(screen.getByRole('button', { name: /Dùng mã SALE10/i }))

    expect(screen.getByText('Mã đã được dùng cho đơn khác')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Đặt Hàng (COD)' }))

    expect(checkoutMutate).not.toHaveBeenCalled()
    expect(mockNotifyWarning).toHaveBeenCalledWith(
      'Có mã giảm giá không áp dụng được',
      expect.stringContaining('Vui lòng đổi hoặc gỡ mã đang báo lỗi'),
    )

    await user.click(screen.getByRole('button', { name: /Gỡ voucher sàn của/i }))
    await user.click(screen.getByRole('button', { name: 'Đặt Hàng (COD)' }))

    expect(checkoutMutate).toHaveBeenCalledTimes(1)
    const payload = checkoutMutate.mock.calls[0]?.[0]?.data
    expect(payload?.adminVouchers).toBeUndefined()
  })

  it('mã giảm giá của shop đang lỗi: chặn đặt hàng thay vì âm thầm bỏ mã', async () => {
    mockUseCheckoutPreview.mockImplementation(
      (_variantIds: string[], _enabled: boolean, shopVouchers?: Record<string, string>) => {
        if (shopVouchers?.['shop-a'] === 'SUMMER50K') {
          return {
            preview: previewOf([
              {
                ...shopQuote('shop-a', 748000, 0, 0),
                voucherError: 'Mã giảm giá đã hết lượt sử dụng',
              },
            ]),
            isLoading: false,
            isError: false,
          }
        }
        return {
          preview: previewOf([shopQuote('shop-a', 748000, 0, 0)]),
          isLoading: false,
          isError: false,
        }
      },
    )
    const user = userEvent.setup()
    renderCheckout()

    await user.click(
      screen.getAllByRole('button', { name: /Chọn hoặc nhập mã/i })[0] as HTMLElement,
    )
    await user.click(screen.getByRole('button', { name: /Dùng mã SUMMER50K/i }))
    await user.click(screen.getByRole('button', { name: 'Đặt Hàng (COD)' }))

    expect(checkoutMutate).not.toHaveBeenCalled()
    expect(mockNotifyWarning).toHaveBeenCalledWith(
      'Có mã giảm giá không áp dụng được',
      expect.stringContaining('Vui lòng đổi hoặc gỡ mã đang báo lỗi'),
    )
  })

  it('không gửi adminVouchers khi không chọn mã', async () => {
    checkoutMutate.mockImplementation((_variables, options) => {
      options?.onSuccess()
    })
    const user = userEvent.setup()
    renderCheckout()

    await user.click(screen.getByRole('button', { name: 'Đặt Hàng (COD)' }))

    const payload = checkoutMutate.mock.calls[0]?.[0]?.data
    expect(payload?.adminVouchers).toBeUndefined()
  })
})
