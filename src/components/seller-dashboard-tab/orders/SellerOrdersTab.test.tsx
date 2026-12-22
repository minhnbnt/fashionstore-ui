import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vite-plus/test'

import SellerOrdersTab from './SellerOrdersTab'

const { sellerOrdersState } = vi.hoisted(() => ({
  sellerOrdersState: { fixture: 'default' as 'default' | 'shipping' | 'prepaid' },
}))

import type { OrderResponse } from '@generated/model/orderResponse'

const mockOrders: OrderResponse[] = [
  {
    id: 'order-1',
    code: 'ORD-AAA111',
    shopId: 'shop-1',
    buyerId: 'buyer-1',
    status: 'PENDING',
    paymentStatus: 'UNPAID',
    paymentMethod: 'COD',
    subtotal: 100000,
    shippingFee: 20000,
    total: 120000,
    shippingName: 'Nguyen Van A',
    shippingPhone: '0901234567',
    shippingAddress: '123 Le Loi, TP.HCM',
    createdAt: '2026-10-26T10:00:00Z',
    items: [
      {
        id: 'item-1',
        productId: 'prod-1',
        variantId: 'var-1',
        productName: 'Ao Polo Nam Phong Cach',
        variantLabel: 'Trang / L',
        sku: 'POLO-WHT-L',
        unitPrice: 100000,
        quantity: 1,
        lineTotal: 100000,
      },
    ],
  },
  {
    id: 'order-2',
    code: 'ORD-BBB222',
    shopId: 'shop-1',
    buyerId: 'buyer-2',
    status: 'CONFIRMED',
    paymentStatus: 'UNPAID',
    paymentMethod: 'COD',
    subtotal: 250000,
    shippingFee: 30000,
    total: 280000,
    shippingName: 'Tran Thi B',
    shippingPhone: '0907654321',
    shippingAddress: '456 Tran Phu, Da Nang',
    createdAt: '2026-10-26T11:00:00Z',
    items: [
      {
        id: 'item-2',
        productId: 'prod-2',
        variantId: 'var-2',
        productName: 'Quan Jean Nu Slimfit',
        variantLabel: 'Xanh / M',
        sku: 'JEAN-BLU-M',
        unitPrice: 250000,
        quantity: 1,
        lineTotal: 250000,
      },
    ],
  },
]

const shippingOrder: OrderResponse = {
  id: 'order-3',
  code: 'ORD-SHIP3',
  shopId: 'shop-1',
  buyerId: 'buyer-3',
  status: 'SHIPPING',
  paymentStatus: 'UNPAID',
  paymentMethod: 'COD',
  shippingCarrier: 'GHN',
  trackingCode: 'VN-SHIP3',
  subtotal: 200000,
  shippingFee: 20000,
  total: 220000,
  shippingName: 'Le Van C',
  shippingPhone: '0909888777',
  shippingAddress: '789 Nguyen Hue, Hue',
  createdAt: '2026-10-26T12:00:00Z',
  items: [],
}

const prepaidOrders: OrderResponse[] = [
  {
    id: 'order-4',
    code: 'ORD-VQR-SHIP',
    shopId: 'shop-1',
    buyerId: 'buyer-4',
    status: 'SHIPPING',
    paymentStatus: 'PAID',
    paymentMethod: 'VIETQR',
    shippingCarrier: 'GHN',
    trackingCode: 'VN-VQR4',
    subtotal: 300000,
    shippingFee: 30000,
    total: 330000,
    shippingName: 'Pham Van D',
    shippingPhone: '0911222333',
    shippingAddress: '12 Nguyen Trai, Ha Noi',
    createdAt: '2026-10-26T13:00:00Z',
    items: [],
  },
  {
    id: 'order-5',
    code: 'ORD-VQR-DEL',
    shopId: 'shop-1',
    buyerId: 'buyer-5',
    status: 'DELIVERED',
    paymentStatus: 'PAID',
    paymentMethod: 'VIETQR',
    subtotal: 150000,
    shippingFee: 20000,
    total: 170000,
    shippingName: 'Do Thi E',
    shippingPhone: '0922333444',
    shippingAddress: '34 Cau Giay, Ha Noi',
    createdAt: '2026-10-26T14:00:00Z',
    items: [],
  },
]

function activeOrderList(): OrderResponse[] {
  if (sellerOrdersState.fixture === 'shipping') {
    return [shippingOrder]
  }
  if (sellerOrdersState.fixture === 'prepaid') {
    return prepaidOrders
  }
  return mockOrders
}

vi.mock('@generated/endpoints/seller-orders/seller-orders', () => ({
  getList5QueryKey: vi.fn(() => ['list5']),
  useList5: vi.fn(() => ({
    data: {
      status: 200,
      data: activeOrderList(),
    },
    isLoading: false,
  })),
  useConfirm: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  useBulkConfirm: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  useShip: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  useAddTracking: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  useTracking: vi.fn(() => ({ data: { status: 200, data: [] }, isLoading: false })),
  getTrackingQueryKey: vi.fn((id: string) => [`/api/seller/orders/${id}/tracking`]),
  useDeliver: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  useCancel: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  useTimeline: vi.fn(() => ({ data: { status: 200, data: [] }, isLoading: false })),
}))

vi.mock('@generated/endpoints/seller-returns/seller-returns', () => ({
  useList4: vi.fn(() => ({
    data: { status: 200, data: [] },
    isLoading: false,
  })),
}))

vi.mock('@generated/endpoints/seller-products-inventory/seller-products-inventory', () => ({
  getInventoryQueryKey: vi.fn(() => ['inventory']),
}))

vi.mock('@/lib/seller/sellerPermissions', () => ({
  useSellerPermissions: vi.fn(() => ({
    can: () => true,
    isOwner: true,
  })),
}))

describe('SellerOrdersTab', () => {
  it('rendersAllOrdersAndStatusTabsWhenNoOrderId', () => {
    const queryClient = new QueryClient()

    const html = renderToString(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(
          MemoryRouter,
          { initialEntries: ['/shop?tab=orders'] },
          createElement(SellerOrdersTab, { shopId: 'shop-1' }),
        ),
      ),
    )

    expect(html).toContain('Quản lý Đơn hàng')
    expect(html).toContain('Tất cả')
    expect(html).toContain('Chờ xác nhận')
    expect(html).toContain('Đang chuẩn bị')
    expect(html).toContain('Đã giao cho ĐVVC')
    expect(html).toContain('Hoàn thành')
    expect(html).toContain('Đã hủy')
    expect(html).toContain('Đổi trả')
    expect(html).toContain('ORD-AAA111')
    expect(html).toContain('Ao Polo Nam Phong Cach')
    expect(html).toContain('ORD-BBB222')
    expect(html).toContain('Quan Jean Nu Slimfit')
  })

  it('rendersOnlySingleOrderAndNoOtherOrdersWhenOrderIdProvided', () => {
    const queryClient = new QueryClient()

    const html = renderToString(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(
          MemoryRouter,
          { initialEntries: ['/shop?tab=orders&orderId=order-1'] },
          createElement(SellerOrdersTab, { shopId: 'shop-1' }),
        ),
      ),
    )

    expect(html).toContain('Chi tiết đơn hàng')
    expect(html).toContain('Tất cả đơn hàng')
    expect(html).toContain('ORD-AAA111')
    expect(html).toContain('Ao Polo Nam Phong Cach')
    expect(html).not.toContain('ORD-BBB222')
    expect(html).not.toContain('Quan Jean Nu Slimfit')
    expect(html).not.toContain('Đang chuẩn bị')
  })

  it('rendersSlaCountdownBadgeForPendingOrder', () => {
    const queryClient = new QueryClient()

    const html = renderToString(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(
          MemoryRouter,
          { initialEntries: ['/shop?tab=orders&status=PENDING'] },
          createElement(SellerOrdersTab, { shopId: 'shop-1' }),
        ),
      ),
    )

    expect(html).toContain('ORD-AAA111')
    // Sla countdown badge is rendered (either "Còn..." or "Đã quá hạn")
    expect(html).toMatch(/(Còn|Đã quá hạn)/)
  })

  it('rendersShippingTrackingCodeAndAddTrackingActionForShippingOrder', () => {
    sellerOrdersState.fixture = 'shipping'
    const queryClient = new QueryClient()

    const html = renderToString(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(
          MemoryRouter,
          { initialEntries: ['/shop?tab=orders&orderId=order-3'] },
          createElement(SellerOrdersTab, { shopId: 'shop-1' }),
        ),
      ),
    )

    sellerOrdersState.fixture = 'default'
    expect(html).toContain('Cập nhật hành trình')
    expect(html).toContain('GHN')
    expect(html).toContain('VN-SHIP3')
    expect(html).toContain('Hoàn tất thu COD')
    expect(html).toContain('Tổng thu COD: ')
  })

  it('rendersPrepaidVietQrLabelsWithoutCodCollectionText', () => {
    sellerOrdersState.fixture = 'prepaid'
    const queryClient = new QueryClient()

    const html = renderToString(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(
          MemoryRouter,
          { initialEntries: ['/shop?tab=orders'] },
          createElement(SellerOrdersTab, { shopId: 'shop-1' }),
        ),
      ),
    )

    sellerOrdersState.fixture = 'default'
    expect(html).toContain('ORD-VQR-SHIP')
    expect(html).toContain('ORD-VQR-DEL')
    expect(html).toContain('Chuyển khoản VietQR')
    expect(html).toContain('Đã thanh toán')
    expect(html).toContain('Xác nhận đã giao hàng')
    expect(html).toContain('Tổng thanh toán: ')
    expect(html).toContain('Đã giao hàng')
    expect(html).not.toContain('Hoàn tất thu COD')
    expect(html).not.toContain('Tổng thu COD')
    expect(html).not.toContain('Đã thu COD')
  })
})
