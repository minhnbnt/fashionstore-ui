import { describe, expect, it } from 'vite-plus/test'

import {
  formatAdminVoucherDiscount,
  formatAdminVoucherUsage,
  isCoreLocked,
  toAdminVoucherRequest,
  validateAdminVoucherForm,
} from './adminVoucher'

import type { AdminVoucherForm } from './adminVoucher'

const base: AdminVoucherForm = {
  code: 'SALE10',
  name: 'Giảm giá tháng 12',
  description: '',
  discountType: 'FIXED_AMOUNT',
  discountValue: '50000',
  maxDiscountAmount: '',
  minOrderSubtotal: '0',
  visibility: 'PUBLIC',
  usageLimit: '100',
  startsAt: '2026-12-10T08:00',
  endsAt: '2026-12-20T08:00',
  active: true,
}

describe('formatAdminVoucherUsage', () => {
  it('hiển thị Không giới hạn khi usageLimit null', () => {
    expect(formatAdminVoucherUsage(12, null)).toBe('12 / Không giới hạn')
    expect(formatAdminVoucherUsage(12, undefined)).toBe('12 / Không giới hạn')
  })

  it('hiển thị tiến độ khi có giới hạn', () => {
    expect(formatAdminVoucherUsage(12, 100)).toBe('12 / 100')
  })
})

describe('formatAdminVoucherDiscount', () => {
  it('định dạng số tiền cố định', () => {
    expect(formatAdminVoucherDiscount({ discountType: 'FIXED_AMOUNT', discountValue: 50000 })).toBe(
      '50.000 ₫',
    )
  })

  it('định dạng phần trăm kèm trần', () => {
    expect(
      formatAdminVoucherDiscount({
        discountType: 'PERCENTAGE',
        discountValue: 10,
        maxDiscountAmount: 30000,
      }),
    ).toBe('10% · Tối đa 30.000 ₫')
    expect(formatAdminVoucherDiscount({ discountType: 'PERCENTAGE', discountValue: 10 })).toBe(
      '10%',
    )
  })
})

describe('isCoreLocked', () => {
  it('khóa khi đã có lượt dùng', () => {
    expect(isCoreLocked(null)).toBe(false)
    expect(isCoreLocked({ usedCount: 0 })).toBe(false)
    expect(isCoreLocked({ usedCount: 1 })).toBe(true)
  })
})

describe('toAdminVoucherRequest', () => {
  it('usageLimit trống thành null', () => {
    expect(toAdminVoucherRequest({ ...base, usageLimit: '  ' }).usageLimit).toBeNull()
    expect(toAdminVoucherRequest(base).usageLimit).toBe(100)
  })

  it('FIXED_AMOUNT luôn bỏ trần giảm', () => {
    expect(
      toAdminVoucherRequest({ ...base, discountType: 'FIXED_AMOUNT', maxDiscountAmount: '5000' })
        .maxDiscountAmount,
    ).toBeNull()
  })

  it('PERCENTAGE giữ trần giảm khi có nhập', () => {
    const request = toAdminVoucherRequest({
      ...base,
      discountType: 'PERCENTAGE',
      discountValue: '10',
      maxDiscountAmount: '5000',
    })
    expect(request.maxDiscountAmount).toBe(5000)
  })

  it('chuẩn hóa mã thành chữ hoa không khoảng trắng', () => {
    expect(toAdminVoucherRequest({ ...base, code: ' sale10 ' }).code).toBe('SALE10')
  })

  it('chuyển thời gian local sang ISO', () => {
    const request = toAdminVoucherRequest(base)
    expect(request.startsAt).toBe(new Date('2026-12-10T08:00').toISOString())
    expect(request.endsAt).toBe(new Date('2026-12-20T08:00').toISOString())
  })
})

describe('validateAdminVoucherForm', () => {
  it('chấp nhận form hợp lệ', () => {
    expect(validateAdminVoucherForm(base)).toBeNull()
  })

  it('từ chối mã sai định dạng', () => {
    expect(validateAdminVoucherForm({ ...base, code: 'AB' })).toBe('Mã gồm 4–20 ký tự chữ hoặc số')
  })

  it('từ chối phần trăm ngoài 1-99', () => {
    expect(
      validateAdminVoucherForm({ ...base, discountType: 'PERCENTAGE', discountValue: '100' }),
    ).toBe('Phần trăm giảm phải từ 1 đến 99')
  })

  it('từ chối usageLimit không dương', () => {
    expect(validateAdminVoucherForm({ ...base, usageLimit: '0' })).toBe(
      'Số lượt dùng tối đa phải lớn hơn 0 hoặc để trống',
    )
    expect(validateAdminVoucherForm({ ...base, usageLimit: '' })).toBeNull()
  })

  it('từ chối số tiền giảm cố định có phần thập phân', () => {
    expect(validateAdminVoucherForm({ ...base, discountValue: '1.5' })).toBe(
      'Số tiền giảm phải là số nguyên',
    )
  })

  it('từ chối đơn tối thiểu có phần thập phân', () => {
    expect(validateAdminVoucherForm({ ...base, minOrderSubtotal: '1000.5' })).toBe(
      'Đơn tối thiểu phải là số nguyên',
    )
  })

  it('từ chối trần giảm tối đa có phần thập phân', () => {
    expect(
      validateAdminVoucherForm({
        ...base,
        discountType: 'PERCENTAGE',
        discountValue: '10',
        maxDiscountAmount: '500.5',
      }),
    ).toBe('Trần giảm tối đa phải là số nguyên')
  })

  it('từ chối thời gian kết thúc không sau bắt đầu', () => {
    expect(validateAdminVoucherForm({ ...base, endsAt: base.startsAt })).toBe(
      'Thời gian kết thúc phải sau thời gian bắt đầu',
    )
  })
})
