import { describe, expect, it } from 'vite-plus/test'

import { etaProgressPercent, etaRemainingSeconds } from './tryOnProgress'

describe('etaProgressPercent', function () {
  it('chưa chờ giây nào thì 0%', function () {
    expect(etaProgressPercent(0, 75)).toBe(0)
  })

  it('chờ hết đúng một eta thì khoảng 78% — cong ease-out, đầu nhanh cuối chậm', function () {
    expect(etaProgressPercent(75, 75)).toBe(78)
  })

  it('nửa eta thì hơn một nửa đường đi', function () {
    expect(etaProgressPercent(37.5, 75)).toBe(53)
  })

  it('chờ quá eta thì kẹp trần 95% chờ kết quả thật về', function () {
    expect(etaProgressPercent(150, 75)).toBe(95)
    expect(etaProgressPercent(1000, 75)).toBe(95)
  })

  it('eta vô nghĩa (0 hoặc âm) hoặc elapsed âm thì trả 0', function () {
    expect(etaProgressPercent(10, 0)).toBe(0)
    expect(etaProgressPercent(10, -5)).toBe(0)
    expect(etaProgressPercent(-3, 75)).toBe(0)
  })
})

describe('etaRemainingSeconds', function () {
  it('đếm ngược còn lại theo elapsed, làm tròn lên', function () {
    expect(etaRemainingSeconds(0, 20)).toBe(20)
    expect(etaRemainingSeconds(10, 20)).toBe(10)
    expect(etaRemainingSeconds(10.4, 20)).toBe(10)
  })

  it('chờ quá eta thì về 0, không âm', function () {
    expect(etaRemainingSeconds(25, 20)).toBe(0)
    expect(etaRemainingSeconds(1000, 20)).toBe(0)
  })
})
