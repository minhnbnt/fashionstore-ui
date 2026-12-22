import { describe, expect, it } from 'vite-plus/test'

import {
  auditItem,
  chatConversationItem,
  decorationBlocks,
  decorationDraftJson,
  groupReviewsByProduct,
  memberItem,
  orderItem,
  productItem,
  returnItem,
  reviewItem,
  reviewProductOptionItem,
  reviewReplyTemplateItem,
  reviewTrendPoints,
  roleItem,
  settlementItem,
  shopProfile,
  stockMovementItem,
  withdrawalItem,
} from './sellerAdapters'

import type { DecorationBlock } from '@/types/seller'
import type { ChatConversationResponse } from '@generated/model/chatConversationResponse'
import type { OrderResponse } from '@generated/model/orderResponse'
import type { ReturnRequestResponse } from '@generated/model/returnRequestResponse'
import type { SellerProductResponse } from '@generated/model/sellerProductResponse'
import type { SellerReviewResponse } from '@generated/model/sellerReviewResponse'
import type { SettlementResponse } from '@generated/model/settlementResponse'
import type { ShopActivityResponse } from '@generated/model/shopActivityResponse'
import type { ShopMemberDetailResponse } from '@generated/model/shopMemberDetailResponse'
import type { ShopResponse } from '@generated/model/shopResponse'
import type { ShopRoleResponse } from '@generated/model/shopRoleResponse'
import type { StockMovementResponse } from '@generated/model/stockMovementResponse'
import type { WithdrawalResponse } from '@generated/model/withdrawalResponse'

describe('productItem', () => {
  it('map day du field tu SellerProductResponse', () => {
    const product: SellerProductResponse = {
      id: 'p1',
      name: 'Áo thun',
      slug: 'ao-thun',
      status: 'ACTIVE',
      totalStock: 20,
      minPrice: 391000,
      defaultImageUrl: 'demo/ao.jpg',
      variants: [
        {
          id: 'v1',
          sku: 'AO-M',
          size: 'M',
          color: 'Trắng',
          price: 391000,
          stockQuantity: 12,
        },
      ],
    }
    const item = productItem(product, 'Áo')
    expect(item.id).toBe('p1')
    expect(item.category).toBe('Áo')
    expect(item.price).toBe(391000)
    expect(item.stock).toBe(20)
    expect(item.sold).toBe(0)
    expect(item.status).toBe('ACTIVE')
    expect(item.variants[0]?.sku).toBe('AO-M')
    expect(item.variants[0]?.lowStockThreshold).toBe(5)
    expect(item.image).toContain('demo/ao.jpg')
  })

  it('HIDDEN thanh INACTIVE va mac dinh khi thieu du lieu', () => {
    const item = productItem({ status: 'HIDDEN' }, undefined)
    expect(item.status).toBe('INACTIVE')
    expect(item.name).toBe('')
    expect(item.category).toBe('')
    expect(item.sold).toBe(0)
  })

  it('PENDING giu nguyen PENDING', () => {
    const item = productItem({ status: 'PENDING' }, undefined)
    expect(item.status).toBe('PENDING')
  })

  it('DELETED giu nguyen DELETED', () => {
    const item = productItem({ status: 'DELETED' }, undefined)
    expect(item.status).toBe('DELETED')
  })

  it('BANNED giu nguyen BANNED kem statusReason va violationType', () => {
    const item = productItem(
      { status: 'BANNED', statusReason: 'Sản phẩm cấm bán', violationType: 'COUNTERFEIT' },
      undefined,
    )
    expect(item.status).toBe('BANNED')
    expect(item.statusReason).toBe('Sản phẩm cấm bán')
    expect(item.violationType).toBe('COUNTERFEIT')
  })
})

describe('orderItem', () => {
  it('tach variant label thanh size va mau', () => {
    const order: OrderResponse = {
      id: 'o1',
      code: 'ORD-1',
      shippingName: 'Linh, Hà Nội',
      shippingPhone: '0901',
      shippingAddress: 'Hà Nội',
      status: 'SHIPPING',
      subtotal: 391000,
      total: 391000,
      items: [
        {
          productId: 'p1',
          productName: 'Áo thun',
          variantLabel: 'M / Trắng',
          unitPrice: 391000,
          quantity: 1,
        },
      ],
      createdAt: '2026-10-18T09:30:00Z',
    }
    const item = orderItem(order)
    expect(item.code).toBe('ORD-1')
    expect(item.buyerName).toBe('Linh, Hà Nội')
    expect(item.items[0]?.size).toBe('M')
    expect(item.items[0]?.color).toBe('Trắng')
    expect(item.status).toBe('SHIPPING')
    expect(item.createdAt).toMatch(/\d{2}\/\d{2}\/\d{4}/)
  })

  it('truyen shippingCarrier, trackingCode, returnStatus va cancelReason da dich', () => {
    const order: OrderResponse = {
      id: 'o2',
      code: 'ORD-2',
      status: 'CANCELLED',
      paymentMethod: 'VIETQR',
      paymentStatus: 'REFUND_PENDING',
      shippingCarrier: 'GHN',
      trackingCode: 'VN-ORD-2',
      shippedAt: '2026-10-18T10:00:00Z',
      deliveredAt: '2026-10-19T12:00:00Z',
      receivedAt: '2026-10-20T09:00:00Z',
      returnStatus: 'REQUESTED',
      cancelReason: 'OTHER',
      cancelledBy: 'BUYER',
      cancelNote: 'Đặt nhầm size',
      items: [],
      createdAt: '2026-10-18T09:00:00Z',
    }
    const item = orderItem(order)
    expect(item.shippingCarrier).toBe('GHN')
    expect(item.trackingCode).toBe('VN-ORD-2')
    expect(item.returnStatus).toBe('REQUESTED')
    expect(item.paymentMethod).toBe('VIETQR')
    expect(item.paymentStatus).toBe('REFUND_PENDING')
    expect(item.cancelReason).toBe('Khác')
    expect(item.shippedAt).toBe('2026-10-18T10:00:00Z')
    expect(item.deliveredAt).toBe('2026-10-19T12:00:00Z')
    expect(item.receivedAt).toBe('2026-10-20T09:00:00Z')
  })

  it('status la khong thi ve PENDING', () => {
    const item = orderItem({ status: undefined })
    expect(item.status).toBe('PENDING')
  })
})

describe('returnItem', () => {
  it('resolve order code, orderStatus va toan bo evidence (anh + video)', () => {
    const orders = new Map([
      ['o1', { code: 'ORD-9', shippingName: 'An', status: 'DELIVERED' } as OrderResponse],
    ])
    const request: ReturnRequestResponse = {
      id: 'r1',
      orderId: 'o1',
      orderCode: 'ORD-9',
      orderStatus: 'DELIVERED',
      reason: 'DAMAGED',
      description: 'Rách may',
      evidence: [
        { url: 'https://s3.test/demo/e1.jpg' },
        { url: 'https://s3.test/returns/video-1.mp4' },
      ],
      status: 'REQUESTED',
    }
    const item = returnItem(request, orders)
    expect(item.orderCode).toBe('ORD-9')
    expect(item.orderStatus).toBe('DELIVERED')
    expect(item.buyerName).toBe('An')
    expect(item.evidenceImage).toContain('demo/e1.jpg')
    expect(item.evidenceImages).toHaveLength(2)
    expect(item.evidenceImages[0]).toContain('demo/e1.jpg')
    expect(item.evidenceImages[1]).toContain('returns/video-1.mp4')
  })

  it('khong co order trong map thi fallback sang request.orderCode va orderStatus', () => {
    const item = returnItem(
      { orderId: 'missing', orderCode: 'ORD-77', orderStatus: 'DELIVERED' },
      new Map(),
    )
    expect(item.orderCode).toBe('ORD-77')
    expect(item.orderStatus).toBe('DELIVERED')
    expect(item.buyerName).toBe('')
  })
})

describe('reviewItem va settlementItem', () => {
  it('map review seller', () => {
    const review: SellerReviewResponse = {
      id: 'rv1',
      buyerDisplayName: 'Linh, Hà Nội',
      stars: 1,
      comment: 'Màu khác ảnh',
      sellerReply: 'Cảm ơn bạn',
      isReported: true,
    }
    const item = reviewItem(review, 'Quần jeans')
    expect(item.productName).toBe('Quần jeans')
    expect(item.isReported).toBe(true)
    expect(item.images).toEqual([])
  })

  it('tách media: kind IMAGE vào images, kind VIDEO vào videoUrl', () => {
    const item = reviewItem({
      id: 'rv3',
      stars: 4,
      media: [
        { url: 'https://cdn.example.com/a.jpg', kind: 'IMAGE', uploadId: 'u1' },
        { url: 'https://cdn.example.com/b.mp4', kind: 'VIDEO', uploadId: 'u2' },
      ],
    })
    expect(item.images).toEqual(['https://cdn.example.com/a.jpg'])
    expect(item.videoUrl).toBe('https://cdn.example.com/b.mp4')
  })

  it('uu tien productName tu response va map product option, template, trend points', () => {
    const item = reviewItem({ id: 'rv2', productName: 'Áo sơ mi', stars: 5 }, 'Tên fallback')
    expect(item.productName).toBe('Áo sơ mi')

    const option = reviewProductOptionItem({ id: 'p1', name: 'Quần tây', reviewCount: 3 })
    expect(option).toEqual({ id: 'p1', name: 'Quần tây', reviewCount: 3 })

    const tpl = reviewReplyTemplateItem({
      id: 't1',
      title: 'Cảm ơn',
      content: 'Cảm ơn bạn!',
      updatedAt: '2026-10-20T10:00:00Z',
    })
    expect(tpl.title).toBe('Cảm ơn')
    expect(tpl.content).toBe('Cảm ơn bạn!')

    expect(
      reviewTrendPoints({
        period: 'day',
        points: [{ label: '2026-10-20', reviewCount: 4, averageRating: 4.5 }],
      }),
    ).toEqual([{ label: '2026-10-20', reviewCount: 4, averageRating: 4.5 }])
    expect(reviewTrendPoints(undefined)).toEqual([])
  })

  it('map settlement kem order code', () => {
    const orders = new Map([['o1', { code: 'ORD-1' } as OrderResponse]])
    const settlement: SettlementResponse = {
      id: 's1',
      orderId: 'o1',
      grossAmount: 391000,
      platformFee: 0,
      netAmount: 391000,
      status: 'RELEASED',
    }
    const item = settlementItem(settlement, orders)
    expect(item.orderCode).toBe('ORD-1')
    expect(item.status).toBe('RELEASED')
  })

  it('settlement khong co status thi HOLDING', () => {
    const item = settlementItem({}, new Map())
    expect(item.status).toBe('HOLDING')
  })
})

describe('withdrawalItem', () => {
  it('giu nguyen status hop le', () => {
    const withdrawal: WithdrawalResponse = {
      id: 'w1',
      amount: 100000,
      status: 'COMPLETED',
      bankName: 'Vietcombank',
    }
    expect(withdrawalItem(withdrawal).status).toBe('COMPLETED')
    expect(withdrawalItem({}).status).toBe('REQUESTED')
  })
})

describe('stockMovementItem', () => {
  it('chuan hoa reason ve union UI', () => {
    const movement: StockMovementResponse = {
      id: 'm1',
      variantId: 'v1',
      delta: -2,
      reason: 'ORDER_CANCEL',
    }
    const item = stockMovementItem(
      movement,
      new Map([['v1', 'AO-M']]),
      new Map([['v1', 'Áo thun']]),
    )
    expect(item.reason).toBe('SELLER_CANCEL')
    expect(item.variantSku).toBe('AO-M')
    expect(item.previousStock).toBeNull()
    expect(item.newStock).toBeNull()
  })

  it('reason la gi khac thi MANUAL', () => {
    const item = stockMovementItem({ reason: 'WHATEVER' }, new Map(), new Map())
    expect(item.reason).toBe('MANUAL')
  })
})

describe('roleItem va memberItem', () => {
  it('dem member theo roleId', () => {
    const role: ShopRoleResponse = {
      id: 'r2',
      name: 'CSKH',
      permissions: ['CHAT_ACCESS'],
      isSystem: false,
    }
    const members: ShopMemberDetailResponse[] = [
      { userId: 'u1', roleId: 'r2', role: 'STAFF' },
      { userId: 'u2', roleId: 'r2', role: 'STAFF' },
      { userId: 'u3', role: 'OWNER' },
    ]
    const item = roleItem(role, members)
    expect(item.memberCount).toBe(2)
  })

  it('member khong co roleName thi lay role', () => {
    const item = memberItem({ userId: 'u9', role: 'STAFF', status: 'ACTIVE' })
    expect(item.roleName).toBe('STAFF')
    expect(item.status).toBe('ACTIVE')
  })

  it('memberItem lay email tu response va status DEACTIVATED map dung', () => {
    const item = memberItem({
      userId: 'u10',
      email: 'staff@example.com',
      displayName: 'Nguyen Van A',
      role: 'STAFF',
      roleName: 'CSKH',
      status: 'DEACTIVATED',
    })
    expect(item.email).toBe('staff@example.com')
    expect(item.displayName).toBe('Nguyen Van A')
    expect(item.status).toBe('DEACTIVATED')
  })

  it('memberItem thieu email thi fallback ve userId', () => {
    const item = memberItem({
      userId: 'u11',
      role: 'STAFF',
      status: 'ACTIVE',
    })
    expect(item.email).toBe('u11')
    expect(item.displayName).toBe('u11')
  })
})

describe('auditItem', () => {
  it('map cac truong co ban', () => {
    const audit: ShopActivityResponse = {
      id: 'a1',
      actorEmail: 'owner@demo.local',
      actorName: 'Chủ shop',
      action: 'INVITE_STAFF',
      targetType: 'INVITATION',
      detail: 'Mời hanh@demo.local',
      createdAt: '2026-10-18T09:30:00Z',
    }
    const item = auditItem(audit)
    expect(item.id).toBe('a1')
    expect(item.actorEmail).toBe('owner@demo.local')
    expect(item.actorName).toBe('Chủ shop')
    expect(item.action).toBe('INVITE_STAFF')
    expect(item.detail).toBe('Mời hanh@demo.local')
    expect(item.targetType).toBe('INVITATION')
    expect(item.createdAt).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/)
  })
})

describe('chatConversationItem', () => {
  it('resolve ten buyer tu map, khong co thi mac dinh', () => {
    const names = new Map([['b1', 'Trâm, Sài Gòn']])
    const conversation: ChatConversationResponse = {
      id: 'c1',
      buyerId: 'b1',
      lastMessageText: 'Hello',
      unreadCount: 2,
    }
    const item = chatConversationItem(conversation, names)
    expect(item.buyerName).toBe('Trâm, Sài Gòn')
    expect(item.unreadCount).toBe(2)
    expect(item.messages).toEqual([])
    expect(chatConversationItem({ buyerId: 'ghost' }, names).buyerName).toBe('Khách hàng')
  })
})

describe('decoration adapter', () => {
  const blocks: DecorationBlock[] = [
    { id: 'b-1', type: 'BANNER', title: 'Banner', enabled: true },
    { id: 'b-2', type: 'VIDEO', title: 'Video', enabled: false },
    {
      id: 'b-3',
      type: 'BANNER_SLIDER',
      title: 'Slider Chính',
      enabled: true,
      banners: [
        {
          id: 'slide-1',
          imageUrl: 'https://s3.test/banners/slide1.jpg',
          title: 'Khuyến mãi hè',
          linkUrl: '/search?category=he',
        },
      ],
    },
    {
      id: 'b-4',
      type: 'PRODUCT_COLLECTION',
      title: 'Hàng Mới Về',
      enabled: true,
      collectionType: 'NEW_ARRIVALS',
      itemLimit: 8,
      displayStyle: 'GRID',
    },
  ]

  it('vong tron stringify -> parse', () => {
    const parsed = decorationBlocks({ draft: decorationDraftJson(blocks) })
    expect(parsed).toEqual(blocks)
  })

  it('parse giu videoUrl cua block VIDEO qua vong tron', () => {
    const withVideo: DecorationBlock[] = [
      {
        id: 'b-v',
        type: 'VIDEO',
        title: 'Video giới thiệu',
        enabled: true,
        videoUrl: 'https://s3.test/decoration/shop-intro.mp4',
      },
    ]
    const parsed = decorationBlocks({ draft: decorationDraftJson(withVideo) })
    expect(parsed[0]?.videoUrl).toBe('https://s3.test/decoration/shop-intro.mp4')
  })

  it('giu uploadId cua slide, videoUploadId va categoryId qua vong tron', () => {
    const full: DecorationBlock[] = [
      {
        id: 'b-s',
        type: 'BANNER_SLIDER',
        title: 'Slider',
        enabled: true,
        banners: [{ id: 's1', uploadId: 'up-1', imageUrl: 'https://s3.test/a.jpg' }],
      },
      { id: 'b-v', type: 'VIDEO', title: 'V', enabled: true, videoUploadId: 'up-v' },
      {
        id: 'b-c',
        type: 'PRODUCT_COLLECTION',
        title: 'Áo',
        enabled: true,
        collectionType: 'CUSTOM',
        categoryId: 'cat-1',
      },
    ]
    const parsed = decorationBlocks({ draft: decorationDraftJson(full) })
    expect(parsed[0]?.banners?.[0]?.uploadId).toBe('up-1')
    expect(parsed[1]?.videoUploadId).toBe('up-v')
    expect(parsed[2]?.categoryId).toBe('cat-1')
  })

  it('ban nhap rong thi dung layout da xuat ban', () => {
    const layout = decorationDraftJson([
      { id: 'b-1', type: 'CATEGORY_GRID', title: 'Danh mục', enabled: true },
    ])
    expect(decorationBlocks({ layout, draft: '' })[0]?.id).toBe('b-1')
  })

  it('JSON loi thi tra mang rong', () => {
    expect(decorationBlocks({ draft: '{khong phai json' })).toEqual([])
    expect(decorationBlocks(undefined)).toEqual([])
    expect(decorationBlocks({ draft: '{"type":"BANNER"}' })).toEqual([])
  })
})

describe('shopProfile', () => {
  it('map day du ho so shop', () => {
    const shop: ShopResponse = {
      id: 's1',
      name: 'nét lab',
      slug: 'net-lab',
      description: 'Bio',
      status: 'APPROVED',
      phone: '0901',
      address: 'Hà Nội',
      returnPolicy: 'Đổi trả miễn phí trong 7 ngày',
      processingDays: 2,
      sellerType: 'BUSINESS',
      kycStatus: 'VERIFIED',
      bankName: 'Vietcombank',
      bankAccount: '0011',
      bankHolder: 'DEMO OWNER',
      autoReplyText: 'Chào bạn',
      workingHours: '08:00-21:00',
    }
    const profile = shopProfile(shop)
    expect(profile.shopName).toBe('nét lab')
    expect(profile.businessType).toBe('BUSINESS')
    expect(profile.isVerified).toBe(true)
    expect(profile.city).toBe('')
    expect(profile.returnPolicy).toBe('Đổi trả miễn phí trong 7 ngày')
  })

  it('giữ logoUploadId/bannerUploadId, URL rỗng thành chuỗi rỗng, map CORPORATE và clamp daysToShip', () => {
    const shop: ShopResponse = {
      id: 's2',
      name: 'Corp Shop',
      slug: 'corp-shop',
      description: 'Desc',
      logoUrl: undefined,
      logoUploadId: 'logo-uuid-1',
      bannerUrl: 'https://cdn.example.com/banner.webp',
      bannerUploadId: 'banner-uuid-2',
      status: 'APPROVED',
      processingDays: 7,
      sellerType: 'CORPORATE',
      kycStatus: 'PENDING_REVIEW',
    }
    const profile = shopProfile(shop)
    expect(profile.logoUrl).toBe('')
    expect(profile.logoUploadId).toBe('logo-uuid-1')
    expect(profile.bannerUrl).toBe('https://cdn.example.com/banner.webp')
    expect(profile.bannerUploadId).toBe('banner-uuid-2')
    expect(profile.businessType).toBe('BUSINESS')
    expect(profile.daysToShip).toBe(2)
  })
})

import type { ReviewItem } from '@/types/seller/reviews'

describe('groupReviewsByProduct', () => {
  function makeRev(productId: string, productName: string, id: string): ReviewItem {
    return {
      id,
      productId,
      productName,
      buyerName: 'X',
      rating: 5,
      comment: '',
      images: [],
      tags: [],
      helpfulCount: 0,
      anonymous: false,
      isReported: false,
      createdAt: '2026-01-01',
    }
  }

  it('gom đúng nhóm, sắp xếp theo reviewCount giảm dần, tie-break productId alpha', () => {
    const revs = [
      makeRev('p1', 'Áo Thun', 'r1'),
      makeRev('p2', 'Quần Jeans', 'r2'),
      makeRev('p1', 'Áo Thun', 'r3'),
      makeRev('p3', 'Giày', 'r4'),
      makeRev('p2', 'Quần Jeans', 'r5'),
      makeRev('p2', 'Quần Jeans', 'r6'),
    ]
    const result = groupReviewsByProduct(revs)
    expect(result).toHaveLength(3)
    expect(result[0].productId).toBe('p2')
    expect(result[0].reviews).toHaveLength(3)
    expect(result[0].reviews.map((r) => r.id)).toEqual(expect.arrayContaining(['r2', 'r5', 'r6']))
    expect(result[1].productId).toBe('p1')
    expect(result[1].reviews).toHaveLength(2)
    expect(result[2].productId).toBe('p3')
    expect(result[2].reviews).toHaveLength(1)
  })

  it('productName rỗng → fallback "Sản phẩm không xác định"', () => {
    const rev = makeRev('p1', '', 'r1')
    const result = groupReviewsByProduct([rev])
    expect(result[0].productName).toBe('Sản phẩm không xác định')
  })

  it('mảng rỗng → trả []', () => {
    expect(groupReviewsByProduct([])).toEqual([])
  })

  it('tie-break: 2 nhóm cùng số lượng → sắp xếp productId alphabetical', () => {
    const revs = [makeRev('p2', 'B', 'r1'), makeRev('p1', 'A', 'r2')]
    const result = groupReviewsByProduct(revs)
    expect(result[0].productId).toBe('p1')
    expect(result[1].productId).toBe('p2')
  })
})
