import { describe, expect, it } from 'vite-plus/test'

import {
  PLACEHOLDER_IMAGE,
  apiErrorMessage,
  apiErrorText,
  hookErrorMessage,
  imageHitToSummary,
  imageSearchErrorText,
  priceInfo,
  takeData,
  urlOrPlaceholder,
} from './apiAdapters'
import { ApiError } from './apiFetch'

import type { ProductResponse } from '@generated/model/productResponse'
import type { VariantResponse } from '@generated/model/variantResponse'

function variant(over: Partial<VariantResponse>): VariantResponse {
  return {
    id: 'v1',
    size: 'M',
    color: 'Trắng',
    price: 391000,
    compareAtPrice: null,
    stockQuantity: 5,
    ...over,
  }
}

function product(variants: VariantResponse[]): ProductResponse {
  return { id: 'p1', name: 'Áo demo', variants }
}

describe('urlOrPlaceholder', () => {
  it('url null hoac rong thi tra placeholder SVG noi bo (khong goi mang ngoai)', () => {
    expect(PLACEHOLDER_IMAGE.startsWith('data:image/svg+xml')).toBe(true)
    expect(PLACEHOLDER_IMAGE).not.toContain('picsum.photos')
    expect(urlOrPlaceholder(null)).toBe(PLACEHOLDER_IMAGE)
    expect(urlOrPlaceholder(undefined)).toBe(PLACEHOLDER_IMAGE)
    expect(urlOrPlaceholder('')).toBe(PLACEHOLDER_IMAGE)
  })

  it('url tu response thi tra nguyen ven, khong ghep base', () => {
    expect(urlOrPlaceholder('https://s3.test/bucket/img.jpg')).toBe(
      'https://s3.test/bucket/img.jpg',
    )
  })
})

describe('priceInfo', () => {
  it('lay gia thap nhat va tong ton kho', () => {
    const info = priceInfo(
      product([
        variant({ id: 'v1', price: 500000, stockQuantity: 3 }),
        variant({ id: 'v2', price: 391000, stockQuantity: 7 }),
      ]),
    )
    expect(info.minPrice).toBe(391000)
    expect(info.totalStock).toBe(10)
  })

  it('gom size va mau khong trung', () => {
    const info = priceInfo(
      product([
        variant({ id: 'v1', size: 'M', color: 'Trắng' }),
        variant({ id: 'v2', size: 'M', color: 'Đen' }),
        variant({ id: 'v3', size: 'L', color: 'Trắng' }),
      ]),
    )
    expect(info.sizes).toEqual(['M', 'L'])
    expect(info.colors).toEqual(['Trắng', 'Đen'])
  })

  it('khong co variant thi gia null, ton 0', () => {
    const info = priceInfo(product([]))
    expect(info.minPrice).toBe(null)
    expect(info.totalStock).toBe(0)
  })
})

describe('takeData', () => {
  it('rut data tu response success', () => {
    const p = product([])
    expect(takeData({ data: p, status: 200 })).toBe(p)
  })

  it('chap nhan 201 cho checkout', () => {
    const p = product([])
    expect(takeData({ data: p, status: 201 })).toBe(p)
  })

  it('status loi thi nem loi', () => {
    expect(function () {
      takeData({ data: { title: 'Not found' }, status: 404 })
    }).toThrow()
  })
})

describe('apiErrorMessage', () => {
  it('404 PDP thi bao khong tim thay', () => {
    expect(apiErrorMessage('productDetail', 404)).toBe('Sản phẩm không tồn tại hoặc đã gỡ.')
  })

  it('401 thi bao het phien dang nhap', () => {
    expect(apiErrorMessage('productDetail', 401)).toBe(
      'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.',
    )
  })

  it('ma la thi bao chung', () => {
    expect(apiErrorMessage('search', 500)).toBe('Đã xảy ra lỗi. Vui lòng thử lại sau.')
  })
})

describe('checkout error messages', () => {
  it('409 hiện thông báo tiếng Việt thay vì text tiếng Anh của backend', () => {
    expect(
      hookErrorMessage(
        'checkout',
        new ApiError(409, 'Platform voucher usage limit has been reached'),
      ),
    ).toBe(
      'Không thể đặt hàng do mã giảm giá, tồn kho hoặc phương thức thanh toán vừa thay đổi. Vui lòng tải lại trang để kiểm tra lại đơn hàng.',
    )
  })

  it('404 báo mã giảm giá không tồn tại', () => {
    expect(hookErrorMessage('checkout', new ApiError(404, 'Platform voucher not found'))).toBe(
      'Mã giảm giá không tồn tại hoặc đã bị gỡ. Vui lòng tải lại trang.',
    )
  })
})

describe('hookErrorMessage', () => {
  it('ApiError thi map theo status', () => {
    expect(hookErrorMessage('productDetail', new ApiError(404, 'x'))).toBe(
      'Sản phẩm không tồn tại hoặc đã gỡ.',
    )
  })

  it('loi khac thi bao chung', () => {
    expect(hookErrorMessage('search', new Error('down'))).toBe(
      'Đã xảy ra lỗi. Vui lòng thử lại sau.',
    )
  })
})

describe('apiErrorText', () => {
  it('ApiError thi tra ve message BE (detail/message da duoc map trong apiFetch)', () => {
    expect(apiErrorText(new ApiError(409, 'Vai trò đang có thành viên, không thể xóa'), 'F')).toBe(
      'Vai trò đang có thành viên, không thể xóa',
    )
  })

  it('khong phai ApiError thi tra ve fallback', () => {
    expect(apiErrorText(new Error('network down'), 'Fallback')).toBe('Fallback')
    expect(apiErrorText(undefined, 'Fallback')).toBe('Fallback')
  })

  it('ApiError message rong thi tra ve fallback', () => {
    expect(apiErrorText(new ApiError(500, ''), 'Fallback')).toBe('Fallback')
  })
})

describe('imageSearchErrorText', () => {
  it('map dung thong diep theo status cua endpoint anh', () => {
    expect(imageSearchErrorText(new ApiError(400, ''))).toBe(
      'Ảnh không hợp lệ. Vui lòng chọn ảnh khác.',
    )
    expect(imageSearchErrorText(new ApiError(413, ''))).toBe(
      'Ảnh quá lớn. Dung lượng tối đa là 8 MB.',
    )
    expect(imageSearchErrorText(new ApiError(415, ''))).toBe(
      'Định dạng không được hỗ trợ. Hãy dùng JPG, PNG hoặc WebP.',
    )
    expect(imageSearchErrorText(new ApiError(503, ''))).toBe(
      'Dịch vụ tìm kiếm đang bận. Vui lòng thử lại sau.',
    )
  })

  it('fallback khi loi khong co status', () => {
    expect(imageSearchErrorText(new Error('boom'))).toBe('Đã xảy ra lỗi. Vui lòng thử lại sau.')
  })
})

describe('imageHitToSummary', () => {
  it('chuyen hit anh sang shape summary, khong bi rank', () => {
    expect(
      imageHitToSummary({
        id: 'p1',
        name: 'Áo',
        slug: 'ao',
        minPrice: 250000,
        defaultImageUrl: 'https://cdn/a.png',
        similarity: 0.9,
      }),
    ).toEqual({
      id: 'p1',
      name: 'Áo',
      slug: 'ao',
      minPrice: 250000,
      defaultImageUrl: 'https://cdn/a.png',
    })
  })
})
