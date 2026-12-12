// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import UserAvatar from './UserAvatar'

afterEach(() => {
  cleanup()
})

describe('UserAvatar', () => {
  it('hiển thị ảnh đã upload khi có src', () => {
    const { container } = render(<UserAvatar name="a@t.local" src="https://cdn.test/a.png" />)

    const img = container.querySelector('img')
    expect(img?.getAttribute('src')).toBe('https://cdn.test/a.png')
  })

  it('chưa có ảnh thì hiện placeholder chữ cái trước, rồi avatar sinh từ tên khi boring-avatars tải xong', async () => {
    const { container } = render(<UserAvatar name="a@t.local" />)

    const placeholder = screen.getByTestId('user-avatar-fallback')
    expect(placeholder.textContent).toBe('A')

    await waitFor(() => {
      expect(container.querySelector('svg')).not.toBeNull()
    })
  })
})
