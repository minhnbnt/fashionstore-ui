// @vitest-environment happy-dom
import { MemoryRouter } from 'react-router'

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import PageEditor from './PageEditor'

import type { SitePageResponse } from '@generated/model/sitePageResponse'

const { mockUnpublish } = vi.hoisted(() => ({ mockUnpublish: vi.fn() }))

function idleMutation() {
  return { mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false, error: null }
}

vi.mock('@generated/endpoints/admin-pages/admin-pages', () => ({
  useCreatePage: vi.fn(() => idleMutation()),
  useUpdatePage: vi.fn(() => idleMutation()),
  usePublishPage: vi.fn(() => idleMutation()),
  useDeletePage: vi.fn(() => idleMutation()),
  useUnpublishPage: vi.fn(() => ({ ...idleMutation(), mutate: mockUnpublish })),
}))

const PUBLISHED_PAGE: SitePageResponse = {
  id: 'page-7',
  slug: 'chinh-sach-doi-tra',
  title: 'Chính sách đổi trả',
  content: '# Đổi trả\n\nTrong 7 ngày.',
  metaDescription: '',
  footerGroup: 'POLICY',
  sortOrder: 0,
  status: 'PUBLISHED',
}

function renderEditor(page: SitePageResponse) {
  return render(
    <MemoryRouter>
      <PageEditor page={page} onBack={vi.fn()} onSaved={vi.fn()} onDeleted={vi.fn()} />
    </MemoryRouter>,
  )
}

describe('PageEditor', () => {
  beforeEach(() => {
    mockUnpublish.mockReset()
  })

  afterEach(() => {
    cleanup()
  })

  it('asks for confirmation before unpublishing a live page', () => {
    renderEditor(PUBLISHED_PAGE)

    fireEvent.click(screen.getByRole('button', { name: 'Gỡ xuất bản' }))

    expect(mockUnpublish).not.toHaveBeenCalled()
    expect(screen.getByText('Gỡ xuất bản trang?')).toBeTruthy()

    const buttons = screen.getAllByRole('button', { name: 'Gỡ xuất bản' })
    fireEvent.click(buttons[buttons.length - 1])

    expect(mockUnpublish).toHaveBeenCalledTimes(1)
    expect(mockUnpublish.mock.calls[0][0]).toEqual({ id: 'page-7' })
  })

  it('cancelling the unpublish dialog leaves the page published', () => {
    renderEditor(PUBLISHED_PAGE)

    fireEvent.click(screen.getByRole('button', { name: 'Gỡ xuất bản' }))
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))

    expect(mockUnpublish).not.toHaveBeenCalled()
    expect(screen.queryByText('Gỡ xuất bản trang?')).toBeNull()
  })

  it('warns before the tab closes while there are unsaved edits', () => {
    renderEditor(PUBLISHED_PAGE)

    const clean = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(clean)
    expect(clean.defaultPrevented).toBe(false)

    fireEvent.change(screen.getByDisplayValue('Chính sách đổi trả'), {
      target: { value: 'Chính sách đổi trả mới' },
    })

    const dirty = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(dirty)
    expect(dirty.defaultPrevented).toBe(true)
  })
})
