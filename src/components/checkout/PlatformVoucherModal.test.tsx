// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import PlatformVoucherModal from './PlatformVoucherModal'

import type { PublicAdminVoucherResponse } from '@generated/model/publicAdminVoucherResponse'

const { mockUseListPublicAdminVouchers } = vi.hoisted(() => ({
  mockUseListPublicAdminVouchers: vi.fn(),
}))

vi.mock('@generated/endpoints/platform-vouchers/platform-vouchers', () => ({
  useListPublicAdminVouchers: mockUseListPublicAdminVouchers,
}))

function vouchers(): PublicAdminVoucherResponse[] {
  return [
    {
      id: 'a-1',
      code: 'SALE10',
      name: 'Giảm 10%',
      discountType: 'PERCENTAGE',
      discountValue: 10,
      maxDiscountAmount: 50000,
      minOrderSubtotal: 100000,
      usageLimit: null,
      usedCount: 3,
      status: 'ONGOING',
    },
    {
      id: 'a-2',
      code: 'BIGSALE',
      name: 'Giảm 100k',
      discountType: 'FIXED_AMOUNT',
      discountValue: 100000,
      minOrderSubtotal: 1000000,
      usageLimit: 10,
      usedCount: 2,
      status: 'ONGOING',
    },
  ]
}

function renderModal(onApply = vi.fn(), currentCode: string | null = null) {
  render(
    <PlatformVoucherModal
      open={true}
      shopName="Shop A"
      orderBase={500000}
      cartSubtotal={500000}
      currentCode={currentCode}
      onApply={onApply}
      onClose={vi.fn()}
    />,
  )
  return onApply
}

afterEach(cleanup)

beforeEach(() => {
  mockUseListPublicAdminVouchers.mockReset()
  mockUseListPublicAdminVouchers.mockReturnValue({
    data: { status: 200, data: vouchers() },
    isLoading: false,
  })
})

describe('PlatformVoucherModal', () => {
  it('làm mờ mã chưa đạt đơn tối thiểu theo tổng giỏ', () => {
    renderModal()

    const ok = screen.getByRole('button', { name: 'Dùng mã SALE10' }) as HTMLButtonElement
    const blocked = screen.getByRole('button', { name: 'Dùng mã BIGSALE' }) as HTMLButtonElement
    expect(ok.disabled).toBe(false)
    expect(blocked.disabled).toBe(true)
    expect(screen.getByText(/Mua thêm 500\.000 ₫ để dùng mã này/)).toBeTruthy()
  })

  it('nhập tay mã chữ thường và áp dụng thì gọi onApply với mã đã trim', async () => {
    const user = userEvent.setup()
    const onApply = renderModal()

    await user.type(screen.getByPlaceholderText(/Nhập mã giảm giá của sàn/i), '  sale10 ')
    await user.click(screen.getByRole('button', { name: 'Áp dụng' }))

    expect(onApply).toHaveBeenCalledWith('SALE10')
  })
})
