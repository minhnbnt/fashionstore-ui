// @vitest-environment happy-dom
import { MemoryRouter } from 'react-router'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import AdminShell from './AdminShell'

vi.mock('@/components/NotificationBell', () => ({
  default: () => <div data-testid="notification-bell" />,
}))

vi.mock('@/components/ThemeToggle', () => ({
  default: () => <div data-testid="theme-toggle" />,
}))

vi.mock('@/components/UserAvatar', () => ({
  default: () => <div data-testid="user-avatar" />,
}))

vi.mock('@/hooks/useAuthMutations', () => ({
  useSignOut: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}))

vi.mock('@/hooks/useSession', () => ({
  useSessionQuery: vi.fn(() => ({ data: null, isLoading: false })),
}))

vi.mock('@generated/endpoints/admin-stats/admin-stats', () => ({
  useGetAdminStats: vi.fn(() => ({
    data: {
      status: 200,
      data: { pendingShops: 0, openProductReports: 0, pendingOrders: 0 },
    },
  })),
}))

function renderShell() {
  return render(
    <MemoryRouter initialEntries={['/admin/users']}>
      <AdminShell title="Người dùng" description="Quản lý người dùng">
        <div> Nội dung trang </div>
      </AdminShell>
    </MemoryRouter>,
  )
}

describe('AdminShell — logo nét', function () {
  afterEach(function () {
    cleanup()
  })

  it('logo là link về trang chủ sàn ("/")', function () {
    renderShell()
    const brandLink = screen.getByRole('link', { name: /nét/i })
    expect(brandLink.getAttribute('href')).toBe('/')
  })

  it('wordmark viết thường "nét"', function () {
    renderShell()
    expect(screen.getByText('nét')).not.toBeNull()
  })
})
