import { describe, expect, it } from 'vite-plus/test'

import { normalizePersonName } from './personName'

describe('normalizePersonName', () => {
  it('chuẩn hóa bỏ dấu, đổi đ->d, gom khoảng trắng và viết hoa', () => {
    expect(normalizePersonName('  Nguyễn  Đức  Anh ')).toBe('NGUYEN DUC ANH')
    expect(normalizePersonName('đặng thị hồng')).toBe('DANG THI HONG')
  })

  it('trả chuỗi rỗng cho null hoặc undefined', () => {
    expect(normalizePersonName(null)).toBe('')
    expect(normalizePersonName(undefined)).toBe('')
    expect(normalizePersonName('   ')).toBe('')
  })
})
