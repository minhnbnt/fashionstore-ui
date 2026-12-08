import { formatVnd } from '@/lib/format'

import type { AdminVoucherResponse } from '@generated/model/adminVoucherResponse'
import type { CreateAdminVoucherRequest } from '@generated/model/createAdminVoucherRequest'

export interface AdminVoucherForm {
  code: string
  name: string
  description: string
  discountType: 'FIXED_AMOUNT' | 'PERCENTAGE'
  discountValue: string
  maxDiscountAmount: string
  minOrderSubtotal: string
  visibility: 'PUBLIC' | 'PRIVATE'
  usageLimit: string
  startsAt: string
  endsAt: string
  active: boolean
}

const CODE_PATTERN = /^[A-Z0-9]{4,20}$/

function normalizeCode(code: string): string {
  return code.trim().toUpperCase()
}

function parseNumber(raw: string): number {
  const trimmed = raw.trim()
  if (trimmed === '') {
    return Number.NaN
  }
  return Number(trimmed)
}

function localInputToIso(value: string): string {
  const date = new Date(value.trim())
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return date.toISOString()
}

export function validateAdminVoucherForm(form: AdminVoucherForm): string | null {
  if (CODE_PATTERN.test(normalizeCode(form.code)) === false) {
    return 'Mã gồm 4–20 ký tự chữ hoặc số'
  }
  if (form.name.trim() === '') {
    return 'Vui lòng nhập tên chương trình'
  }
  const value = parseNumber(form.discountValue)
  if (form.discountType === 'PERCENTAGE') {
    if (Number.isInteger(value) === false || value < 1 || value > 99) {
      return 'Phần trăm giảm phải từ 1 đến 99'
    }
    if (form.maxDiscountAmount.trim() !== '') {
      const cap = parseNumber(form.maxDiscountAmount)
      if (Number.isFinite(cap) === false || cap <= 0) {
        return 'Trần giảm tối đa phải lớn hơn 0 hoặc để trống'
      }
      if (Number.isInteger(cap) === false) {
        return 'Trần giảm tối đa phải là số nguyên'
      }
    }
  }
  if (form.discountType === 'FIXED_AMOUNT') {
    if (Number.isFinite(value) === false || value < 1) {
      return 'Số tiền giảm phải lớn hơn 0'
    }
    if (Number.isInteger(value) === false) {
      return 'Số tiền giảm phải là số nguyên'
    }
  }
  const minOrder = parseNumber(form.minOrderSubtotal)
  if (
    form.minOrderSubtotal.trim() !== '' &&
    (Number.isFinite(minOrder) === false || minOrder < 0)
  ) {
    return 'Đơn tối thiểu không được âm'
  }
  if (form.minOrderSubtotal.trim() !== '' && Number.isInteger(minOrder) === false) {
    return 'Đơn tối thiểu phải là số nguyên'
  }
  if (form.usageLimit.trim() !== '') {
    const limit = parseNumber(form.usageLimit)
    if (Number.isInteger(limit) === false || limit < 1) {
      return 'Số lượt dùng tối đa phải lớn hơn 0 hoặc để trống'
    }
  }
  const startsAt = localInputToIso(form.startsAt)
  const endsAt = localInputToIso(form.endsAt)
  if (startsAt === '' || endsAt === '') {
    return 'Vui lòng chọn thời gian bắt đầu và kết thúc'
  }
  if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
    return 'Thời gian kết thúc phải sau thời gian bắt đầu'
  }
  return null
}

export function toAdminVoucherRequest(form: AdminVoucherForm): CreateAdminVoucherRequest {
  let maxDiscountAmount: number | null = null
  if (form.discountType === 'PERCENTAGE' && form.maxDiscountAmount.trim() !== '') {
    maxDiscountAmount = parseNumber(form.maxDiscountAmount)
  }
  let usageLimit: number | null = null
  if (form.usageLimit.trim() !== '') {
    usageLimit = parseNumber(form.usageLimit)
  }
  let minOrderSubtotal = 0
  if (form.minOrderSubtotal.trim() !== '') {
    minOrderSubtotal = parseNumber(form.minOrderSubtotal)
  }
  return {
    code: normalizeCode(form.code),
    name: form.name.trim(),
    description: form.description.trim(),
    discountType: form.discountType,
    discountValue: parseNumber(form.discountValue),
    maxDiscountAmount,
    minOrderSubtotal,
    visibility: form.visibility,
    usageLimit,
    startsAt: localInputToIso(form.startsAt),
    endsAt: localInputToIso(form.endsAt),
    active: form.active,
  }
}

export function formatAdminVoucherUsage(
  usedCount: number,
  usageLimit: number | null | undefined,
): string {
  if (usageLimit === null || usageLimit === undefined) {
    return `${usedCount} / Không giới hạn`
  }
  return `${usedCount} / ${usageLimit}`
}

export function formatAdminVoucherDiscount(v: {
  discountType?: string
  discountValue?: number
  maxDiscountAmount?: number | null
}): string {
  const value = v.discountValue ?? 0
  if (v.discountType === 'PERCENTAGE') {
    const cap = v.maxDiscountAmount
    if (cap !== null && cap !== undefined && cap > 0) {
      return `${value}% · Tối đa ${formatVnd(cap)}`
    }
    return `${value}%`
  }
  return formatVnd(value)
}

export function isCoreLocked(v: Pick<AdminVoucherResponse, 'usedCount'> | null): boolean {
  if (v === null) {
    return false
  }
  return (v.usedCount ?? 0) > 0
}
