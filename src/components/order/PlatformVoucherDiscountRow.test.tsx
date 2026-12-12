// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { PlatformVoucherDiscountRow } from './PlatformVoucherDiscountRow'

describe('PlatformVoucherDiscountRow', () => {
  afterEach(cleanup)

  it('không render khi amount 0', () => {
    const { container } = render(<PlatformVoucherDiscountRow code="SALE10" amount={0} />)
    expect(container.innerHTML).toBe('')
  })

  it('render nhãn, mã và số tiền', () => {
    render(<PlatformVoucherDiscountRow code="SALE10" amount={45000} />)
    expect(screen.getByText('Voucher sàn')).toBeTruthy()
    expect(screen.getByText('SALE10')).toBeTruthy()
    expect(screen.getByText(/^-45\.000\s₫$/)).toBeTruthy()
  })
})
