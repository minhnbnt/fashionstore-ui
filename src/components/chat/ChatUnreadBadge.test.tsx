// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import ChatUnreadBadge from './ChatUnreadBadge'

vi.mock('@/hooks/useSession', () => ({
  useSessionQuery: vi.fn(),
}))

vi.mock('@generated/endpoints/chat/chat', () => ({
  useMyConversations: vi.fn(),
}))

import { useMyConversations } from '@generated/endpoints/chat/chat'

import { useSessionQuery } from '@/hooks/useSession'

function mockSession(loggedIn: boolean) {
  const data = loggedIn ? { user: { id: 'user-1', email: 'test@example.com' } } : null
  vi.mocked(useSessionQuery).mockReturnValue({
    data,
    isLoading: false,
  } as unknown as ReturnType<typeof useSessionQuery>)
}

function mockConversations(unreadCounts: number[]) {
  const data = unreadCounts.map(function (unreadCount, idx) {
    return { id: 'conv-' + idx, unreadCount }
  })
  vi.mocked(useMyConversations).mockReturnValue({
    data: { status: 200, data },
    isLoading: false,
  } as unknown as ReturnType<typeof useMyConversations>)
}

describe('ChatUnreadBadge', function () {
  beforeEach(function () {
    vi.clearAllMocks()
  })

  afterEach(function () {
    cleanup()
  })

  it('cộng unreadCount các hội thoại và hiện tổng', function () {
    mockSession(true)
    mockConversations([3, 5])

    render(<ChatUnreadBadge />)

    expect(screen.getByTestId('header-messages-badge').textContent).toBe('8')
  })

  it('hiện 99+ khi tổng vượt 99', function () {
    mockSession(true)
    mockConversations([80, 40])

    render(<ChatUnreadBadge />)

    expect(screen.getByTestId('header-messages-badge').textContent).toBe('99+')
  })

  it('không hiện badge khi tổng chưa đọc bằng 0', function () {
    mockSession(true)
    mockConversations([0, 0])

    render(<ChatUnreadBadge />)

    expect(screen.queryByTestId('header-messages-badge')).toBeNull()
  })

  it('không hiện badge khi chưa đăng nhập', function () {
    mockSession(false)
    mockConversations([7])

    render(<ChatUnreadBadge />)

    expect(screen.queryByTestId('header-messages-badge')).toBeNull()
  })

  it('placement inline hiện pill trần không id/testid overlay', function () {
    mockSession(true)
    mockConversations([4])

    const { container } = render(<ChatUnreadBadge placement="inline" />)

    expect(screen.queryByTestId('header-messages-badge')).toBeNull()
    expect(container.textContent).toBe('4')
  })
})
