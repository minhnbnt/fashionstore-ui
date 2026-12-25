// @vitest-environment happy-dom
import { MemoryRouter } from 'react-router'

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import ChatDockGate from './ChatDockGate'

vi.mock('@/hooks/useSession', () => ({
  useSessionQuery: vi.fn(),
}))

vi.mock('./ChatDock', () => ({
  default: () => <div data-testid="chat-dock" />,
}))

import { useSessionQuery } from '@/hooks/useSession'

const useSessionQueryMock = vi.mocked(useSessionQuery)

function sessionFor(role?: string) {
  const appMetadata: Record<string, string> = {}
  if (role !== undefined) {
    appMetadata.role = role
  }
  return {
    data: {
      user: {
        id: 'user-1',
        email: 'user@example.com',
        app_metadata: appMetadata,
      },
    },
    isLoading: false,
  } as unknown as ReturnType<typeof useSessionQuery>
}

function renderGate(pathname: string) {
  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <ChatDockGate />
    </MemoryRouter>,
  )
}

describe('ChatDockGate — điều kiện ẩn/hiện nút chat', function () {
  afterEach(function () {
    cleanup()
  })

  it('khách chưa đăng nhập vẫn thấy dock ở storefront', async function () {
    useSessionQueryMock.mockReturnValue({
      data: null,
      isLoading: false,
    } as unknown as ReturnType<typeof useSessionQuery>)
    renderGate('/')
    await waitFor(function () {
      expect(screen.getByTestId('chat-dock')).not.toBeNull()
    })
  })

  it('admin vẫn thấy dock ở trang thường ("/")', async function () {
    useSessionQueryMock.mockReturnValue(sessionFor('admin'))
    renderGate('/')
    await waitFor(function () {
      expect(screen.getByTestId('chat-dock')).not.toBeNull()
    })
  })

  it('customer thấy dock ở trang thường', async function () {
    useSessionQueryMock.mockReturnValue(sessionFor('customer'))
    renderGate('/')
    await waitFor(function () {
      expect(screen.getByTestId('chat-dock')).not.toBeNull()
    })
  })

  it('ẩn dock ở vùng admin ("/admin/users")', function () {
    useSessionQueryMock.mockReturnValue(sessionFor('admin'))
    renderGate('/admin/users')
    expect(screen.queryByTestId('chat-dock')).toBeNull()
  })

  it('ẩn dock ở vùng seller dashboard ("/shop")', function () {
    useSessionQueryMock.mockReturnValue(sessionFor('customer'))
    renderGate('/shop')
    expect(screen.queryByTestId('chat-dock')).toBeNull()
  })

  it('ẩn dock ở trang "/messages"', function () {
    useSessionQueryMock.mockReturnValue(sessionFor('customer'))
    renderGate('/messages')
    expect(screen.queryByTestId('chat-dock')).toBeNull()
  })
})
