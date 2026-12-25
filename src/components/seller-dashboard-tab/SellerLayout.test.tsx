// @vitest-environment happy-dom
import { MemoryRouter } from 'react-router'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { SellerLayout } from './SellerLayout'

vi.mock('@/components/NotificationBell', () => ({
  default: () => <div data-testid="notification-bell" />,
}))

vi.mock('@/components/ui/ThemeToggle', () => ({
  default: () => <div data-testid="theme-toggle" />,
}))

vi.mock('@/components/UserAvatar', () => ({
  default: () => <div data-testid="user-avatar" />,
}))

vi.mock('@/components/seller/ShopSwitcher', () => ({
  default: () => <div data-testid="shop-switcher" />,
}))

vi.mock('@/hooks/useAuthMutations', () => ({
  useSignOut: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}))

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={['/shop']}>
      <SellerLayout
        activeTab="OVERVIEW"
        onSelectTab={vi.fn()}
        shopName="Shop Thử"
        pendingOrdersCount={0}
        returnRequestsCount={0}
        lowStockCount={0}
        unreadChatCount={0}
      >
        <div>Nội dung trang</div>
      </SellerLayout>
    </MemoryRouter>,
  )
}

describe('SellerLayout — logo nét', function () {
  afterEach(function () {
    cleanup()
  })

  it('logo là link về trang chủ sàn ("/")', function () {
    renderLayout()
    const brandLink = screen.getByRole('link', { name: /nét/i })
    expect(brandLink.getAttribute('href')).toBe('/')
  })

  it('wordmark viết thường "nét"', function () {
    renderLayout()
    expect(screen.getByText('nét')).not.toBeNull()
  })
})
