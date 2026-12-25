// @vitest-environment happy-dom
import { MemoryRouter } from 'react-router'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import Header from './Header'

vi.mock('@/hooks/useSession', () => ({
  useSessionQuery: vi.fn(),
}))

vi.mock('@/hooks/useAuthMutations', () => ({
  useSignOut: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}))

vi.mock('@/hooks/useCart', () => ({
  useCart: vi.fn(() => ({ totalQuantity: 0 })),
}))

vi.mock('@/hooks/useWishlist', () => ({
  useWishlist: vi.fn(() => ({ count: 0 })),
}))

vi.mock('@generated/endpoints/categories/categories', () => ({
  useListCategories: vi.fn(() => ({ data: { status: 200, data: [] } })),
}))

vi.mock('@generated/endpoints/shops/shops', () => ({
  useMine: vi.fn(() => ({ data: { status: 200, data: [] } })),
}))

vi.mock('@generated/endpoints/chat/chat', () => ({
  useMyConversations: vi.fn(() => ({ data: undefined, isLoading: false })),
}))

vi.mock('@generated/endpoints/users/users', () => ({
  useMe: vi.fn(() => ({
    data: { status: 200, data: { displayName: 'Thy Nguyễn', avatarUrl: null } },
  })),
}))

vi.mock('./NotificationBell', () => ({
  default: () => <div data-testid="notification-bell" />,
}))

import { useSessionQuery } from '@/hooks/useSession'

function sessionGuest() {
  return { data: null, isLoading: false } as unknown as ReturnType<typeof useSessionQuery>
}

function renderHeader() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/']}>
        <Header />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Header — logo nét', function () {
  afterEach(function () {
    cleanup()
  })

  it('logo là link về trang chủ', function () {
    vi.mocked(useSessionQuery).mockReturnValue(sessionGuest())
    renderHeader()
    const brandLink = screen.getByRole('link', { name: /nét/i })
    expect(brandLink.getAttribute('href')).toBe('/')
  })

  it('wordmark viết thường "nét"', function () {
    vi.mocked(useSessionQuery).mockReturnValue(sessionGuest())
    renderHeader()
    expect(screen.getByText('nét')).not.toBeNull()
  })
})
