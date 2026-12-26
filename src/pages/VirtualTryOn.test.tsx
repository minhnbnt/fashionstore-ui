import { MemoryRouter, Route, Routes } from 'react-router'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import VirtualTryOn from './VirtualTryOn'

import type { DirectTryOnInput, DirectTryOnResult, TryOnStatus } from '@/lib/ai/vtonClient'
import type { ProductResponse } from '@generated/model/productResponse'

const { uploadWithUrlMock, useDetail1Mock, useListCategoriesMock } = vi.hoisted(function () {
  return {
    uploadWithUrlMock: vi.fn(),
    useDetail1Mock: vi.fn(),
    useListCategoriesMock: vi.fn(),
  }
})

vi.mock('@/lib/api/uploadImage', function () {
  return { uploadImageWithUrl: uploadWithUrlMock, MAX_IMAGE_BYTES: 5 * 1024 * 1024 }
})

vi.mock('@generated/endpoints/products/products', function () {
  return {
    useDetail1: useDetail1Mock,
  }
})

vi.mock('@generated/endpoints/categories/categories', function () {
  return {
    useListCategories: useListCategoriesMock,
  }
})

function makeProduct(overrides?: Partial<ProductResponse>): ProductResponse {
  return {
    id: 'p-1',
    name: 'Áo Sơ Mi Lụa',
    slug: 'ao-so-mi-lua',
    description: 'Áo sơ mi lụa tơ tằm cao cấp',
    tryOnEnabled: true,
    garmentUrl: 'https://assets.test/garment-p1.png',
    images: [{ id: 'img-1', url: 'https://assets.test/cover-p1.png', sortOrder: 0 }],
    variants: [{ id: 'v-1', color: 'Trắng', size: 'M', price: 299000, stockQuantity: 5 }],
    ...overrides,
  }
}

function renderTryOnPage(
  props: {
    runTryOn?: (input: DirectTryOnInput) => Promise<DirectTryOnResult>
    productId?: string
  } = {},
) {
  let pid = 'p-1'
  if (props.productId !== undefined) {
    pid = props.productId
  }
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/try-on/' + pid]}>
        <Routes>
          <Route path="/try-on/:id" element={<VirtualTryOn runTryOn={props.runTryOn} />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function makeImageFile(name = 'person.png', type = 'image/png'): File {
  return new File(['fake-person-image'], name, { type })
}

function dropPersonFile(file: File) {
  fireEvent.drop(screen.getByTestId('tryon-dropzone'), {
    dataTransfer: { files: [file] },
  })
}

const CTA_NAME = /Xem thử trên ảnh của tôi/i

const CATEGORIES = [
  { id: 'cat-ao', slug: 'ao', name: 'Áo' },
  { id: 'cat-ao-khoac', slug: 'ao-khoác', name: 'Áo khoác' },
  { id: 'cat-quan', slug: 'quan', name: 'Quần' },
  { id: 'cat-vay-dam', slug: 'vay-dam', name: 'Váy & Đầm' },
]

beforeEach(function () {
  uploadWithUrlMock.mockReset()
  useDetail1Mock.mockReset()
  useListCategoriesMock.mockReset()
  useDetail1Mock.mockReturnValue({
    isPending: false,
    isError: false,
    data: { status: 200, data: makeProduct() },
  })
  useListCategoriesMock.mockReturnValue({
    isPending: false,
    isError: false,
    data: { status: 200, data: CATEGORIES },
  })
})

afterEach(function () {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('VirtualTryOn — Trang Thử đồ ảo (/try-on/:id)', function () {
  it('hiển thị bố cục 3 cột: trang phục kèm tên/giá, vùng kéo-thả và khung kết quả — không còn chữ AI, badge, số thứ tự hay nút ảnh mẫu', function () {
    renderTryOnPage()

    expect(screen.getByRole('heading', { level: 1, name: 'Thử đồ ảo' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Trang phục' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Ảnh của bạn' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Kết quả' })).toBeTruthy()
    expect(screen.getByText('Áo Sơ Mi Lụa')).toBeTruthy()
    expect(screen.getByText('299.000 ₫')).toBeTruthy()
    expect(screen.getByTestId('tryon-dropzone')).toBeTruthy()
    expect(screen.queryByText('Dùng ảnh người mẫu')).toBeNull()
    expect(screen.queryByText('Phòng Thử Đồ Ảo AI')).toBeNull()
    expect(screen.queryByText('Ảnh Garment chuẩn AI')).toBeNull()
    expect(screen.queryByText('1. Trang phục đang thử')).toBeNull()
    expect(screen.queryByText(/AI/)).toBeNull()
    const backLink = screen.getByRole('link', { name: /Quay lại trang sản phẩm/i })
    expect(backLink.getAttribute('href')).toBe('/product/p-1')
    const startBtn = screen.getByRole('button', { name: CTA_NAME }) as HTMLButtonElement
    expect(startBtn.disabled).toBe(true)
    const mainEl = screen.getByRole('main')
    expect(mainEl.className).toContain('max-w-7xl')
    const productImg = screen.getByAltText('Áo Sơ Mi Lụa')
    expect(productImg.getAttribute('src')).toBe('https://assets.test/garment-p1.png')
  })

  it('hiển thị lưu ý mô hình chỉ ghép ảnh 2D và không đo được số đo để tư vấn size', function () {
    renderTryOnPage()

    const noteEl = screen.getByRole('note')
    expect(noteEl.textContent).toContain(
      'Mô hình chỉ ghép ảnh 2D để hỗ trợ hình dung kiểu dáng chứ không đo đạc được kích thước/số đo vóc dáng thực tế của người mua để tư vấn size vừa vặn.',
    )
  })

  it('sản phẩm chưa bật tryOnEnabled thì hiển thị thông báo và nút quay lại trang sản phẩm', function () {
    useDetail1Mock.mockReturnValue({
      isPending: false,
      isError: false,
      data: { status: 200, data: makeProduct({ tryOnEnabled: false }) },
    })
    renderTryOnPage()

    expect(screen.getByText('Sản phẩm này chưa hỗ trợ thử đồ ảo')).toBeTruthy()
    const backLink = screen.getByRole('link', { name: /Quay lại trang sản phẩm/i })
    expect(backLink.getAttribute('href')).toBe('/product/p-1')
  })

  it('kéo-thả một file ảnh hợp lệ vào vùng dropzone → hiện preview kèm tên file và bật nút Xem thử trên ảnh của tôi mà không gọi uploadImageWithUrl lên S3', async function () {
    renderTryOnPage()

    dropPersonFile(makeImageFile())

    expect(await screen.findByAltText('Ảnh toàn thân bạn đã chọn')).toBeTruthy()
    expect(screen.getByText('person.png · 0,0 MB')).toBeTruthy()
    expect(uploadWithUrlMock).not.toHaveBeenCalled()
    const startBtn = screen.getByRole('button', { name: CTA_NAME }) as HTMLButtonElement
    expect(startBtn.disabled).toBe(false)
  })

  it('kéo-thả file không phải ảnh hoặc ảnh > 5MB → hiển thị thông báo lỗi và giữ nút bắt đầu disabled', async function () {
    renderTryOnPage()
    const dropzone = screen.getByTestId('tryon-dropzone')

    fireEvent.drop(dropzone, {
      dataTransfer: { files: [makeImageFile('note.txt', 'text/plain')] },
    })
    expect(await screen.findByText('Chỉ nhận file ảnh.')).toBeTruthy()
    const startBtn = screen.getByRole('button', { name: CTA_NAME }) as HTMLButtonElement
    expect(startBtn.disabled).toBe(true)

    const bigImage = makeImageFile('big.png', 'image/png')
    Object.defineProperty(bigImage, 'size', { value: 6 * 1024 * 1024 })
    fireEvent.drop(dropzone, {
      dataTransfer: { files: [bigImage] },
    })
    expect(await screen.findByText('Ảnh tối đa 5 MB.')).toBeTruthy()
    expect(startBtn.disabled).toBe(true)
  })

  it('bấm Xem thử trên ảnh của tôi → khi máy chủ xếp hàng (status pending) hiện vị trí hàng đợi và ETA, không có progressbar giả', async function () {
    const runTryOnMock = vi.fn(function (input: DirectTryOnInput) {
      const status: TryOnStatus = {
        stage: 'pending',
        position: 2,
        size: 5,
        eta: 31,
        progress: null,
        stepDesc: null,
      }
      if (input.onStatus !== undefined) {
        input.onStatus(status)
      }
      return new Promise<DirectTryOnResult>(function () {
        // giữ pending để kiểm tra UI chờ
      })
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))

    expect(await screen.findByText('Đang xếp hàng chờ xử lý…')).toBeTruthy()
    expect(screen.getByText(/vị trí 2\/5/)).toBeTruthy()
    expect(screen.getByText('khoảng 31 giây')).toBeTruthy()
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.getByText('Đang xử lý — không cần bấm lại nút này.')).toBeTruthy()
    const ctaDuringLoading = screen.getByRole('button', { name: CTA_NAME }) as HTMLButtonElement
    expect(ctaDuringLoading.disabled).toBe(true)
  })

  it('khi máy chủ xử lý (status generating) hiện progressbar thật kèm nhãn bước và ETA, không có progress_data thì ẩn progressbar', async function () {
    const statuses: TryOnStatus[] = [
      { stage: 'pending', position: 1, size: 3, eta: 8, progress: null, stepDesc: null },
      {
        stage: 'generating',
        position: null,
        size: null,
        eta: 12,
        progress: 0.42,
        stepDesc: 'Ghép trang phục',
      },
    ]
    const runTryOnMock = vi.fn(function (input: DirectTryOnInput) {
      for (const status of statuses) {
        if (input.onStatus !== undefined) {
          input.onStatus(status)
        }
      }
      return new Promise<DirectTryOnResult>(function () {})
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))

    expect(await screen.findByText('Đang tạo ảnh thử đồ…')).toBeTruthy()
    const progressBar = screen.getByRole('progressbar', {
      name: 'Tiến trình tạo ảnh thử đồ',
    }) as HTMLProgressElement
    expect(Number(progressBar.getAttribute('value'))).toBe(42)
    expect(Number(progressBar.getAttribute('max'))).toBe(100)
    expect(screen.getByText('Ghép trang phục — 42%')).toBeTruthy()
    expect(screen.getByText('còn khoảng 12 giây')).toBeTruthy()
  })

  it('status generating không mang progress_data → chỉ spinner với ETA, không render progressbar rỗng', async function () {
    const runTryOnMock = vi.fn(function (input: DirectTryOnInput) {
      const status: TryOnStatus = {
        stage: 'generating',
        position: null,
        size: null,
        eta: 20,
        progress: null,
        stepDesc: null,
      }
      if (input.onStatus !== undefined) {
        input.onStatus(status)
      }
      return new Promise<DirectTryOnResult>(function () {})
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))

    expect(await screen.findByText('Đang tạo ảnh thử đồ…')).toBeTruthy()
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.getByText('còn khoảng 20 giây')).toBeTruthy()
  })

  it('khi runTryOn trả về kết quả → truyền đúng tham số, hiện ảnh kết quả, chuyển Kết quả/Ảnh gốc bằng segmented, Tải ảnh xuống và Thử với ảnh khác', async function () {
    const runTryOnMock = vi.fn().mockResolvedValue({
      objectUrl: 'blob:https://assets.test/tryon-res',
      blob: new Blob(['fake-png-bytes'], { type: 'image/png' }),
    })
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function () {})

    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    const personFile = makeImageFile()
    dropPersonFile(personFile)

    await user.click(screen.getByRole('button', { name: CTA_NAME }))

    expect(runTryOnMock).toHaveBeenCalledTimes(1)
    const callArg = runTryOnMock.mock.calls[0]?.[0] as DirectTryOnInput
    expect(callArg.personFile).toBe(personFile)
    expect(callArg.garmentImageUrl).toBe('https://assets.test/garment-p1.png')
    expect(callArg.mode).toBe('top')
    expect(callArg.extraRequest).toBeUndefined()
    expect(typeof callArg.onStatus).toBe('function')

    const resultImg = (await screen.findByAltText('Ảnh kết quả mặc thử')) as HTMLImageElement
    expect(resultImg.getAttribute('src')).toBe('blob:https://assets.test/tryon-res')

    // Segmented Kết quả / Ảnh gốc
    const segResult = screen.getByRole('button', { name: 'Kết quả' })
    const segOriginal = screen.getByRole('button', { name: 'Ảnh gốc' })
    expect(segResult.getAttribute('aria-pressed')).toBe('true')
    expect(segOriginal.getAttribute('aria-pressed')).toBe('false')
    await user.click(segOriginal)
    const originalImg = (await screen.findByAltText('Ảnh gốc bạn đã tải lên')) as HTMLImageElement
    expect(originalImg.getAttribute('src')).toMatch(/^blob:/)
    expect(segOriginal.getAttribute('aria-pressed')).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Kết quả' }))
    expect(screen.getByAltText('Ảnh kết quả mặc thử')).toBeTruthy()

    // Tải ảnh xuống
    await user.click(screen.getByRole('button', { name: /Tải ảnh xuống/i }))
    await waitFor(function () {
      expect(clickSpy).toHaveBeenCalledTimes(1)
    })

    // Thử với ảnh khác → quay về dropzone, mất kết quả
    await user.click(screen.getByRole('button', { name: /Thử với ảnh khác/i }))
    expect(screen.getByTestId('tryon-dropzone')).toBeTruthy()
    expect(screen.queryByAltText('Ảnh kết quả mặc thử')).toBeNull()
    const ctaAfterReset = screen.getByRole('button', { name: CTA_NAME }) as HTMLButtonElement
    expect(ctaAfterReset.disabled).toBe(true)
  })

  it('nhập chỉ dẫn thêm vào ô tuỳ chọn → gửi kèm extraRequest cho runTryOn', async function () {
    const runTryOnMock = vi.fn().mockResolvedValue({
      objectUrl: 'blob:https://assets.test/tryon-res',
      blob: new Blob(['fake-png-bytes'], { type: 'image/png' }),
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    expect(screen.getByText('Chỉ dẫn thêm (không bắt buộc)')).toBeTruthy()
    await user.type(screen.getByLabelText('Chỉ dẫn thêm (không bắt buộc)'), 'giữ nguyên quần jean')
    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))

    expect(runTryOnMock).toHaveBeenCalledTimes(1)
    const callArg = runTryOnMock.mock.calls[0]?.[0] as DirectTryOnInput
    expect(callArg.extraRequest).toBe('giữ nguyên quần jean')
    expect(callArg.mode).toBe('top')
  })

  it('chọn mode theo category của sản phẩm — mô tả có từ gây nhiễu ("quần") cũng không làm sai mode', async function () {
    useDetail1Mock.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        status: 200,
        data: makeProduct({
          name: 'Áo Sơ Mi Nam Vải Cotton Twill',
          description: 'phù hợp khi mặc buông ngoài quần chinos hoặc quần jeans',
          categoryId: 'cat-ao',
        }),
      },
    })
    const runTryOnMock = vi.fn().mockResolvedValue({
      objectUrl: 'blob:https://assets.test/tryon-cat',
      blob: new Blob(['fake-png-bytes'], { type: 'image/png' }),
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))

    expect(runTryOnMock).toHaveBeenCalledTimes(1)
    const callArg = runTryOnMock.mock.calls[0]?.[0] as DirectTryOnInput
    expect(callArg.mode).toBe('top')
  })

  it('sản phẩm váy/đầm thuộc category vay-dam nhưng tên không có từ khóa → mode full', async function () {
    useDetail1Mock.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        status: 200,
        data: makeProduct({
          name: 'Váy Hai Dây Lụa',
          description: 'chất lụa mềm mại, thoáng mát',
          categoryId: 'cat-vay-dam',
        }),
      },
    })
    const runTryOnMock = vi.fn().mockResolvedValue({
      objectUrl: 'blob:https://assets.test/tryon-vay',
      blob: new Blob(['fake-png-bytes'], { type: 'image/png' }),
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))

    const callArg = runTryOnMock.mock.calls[0]?.[0] as DirectTryOnInput
    expect(callArg.mode).toBe('full')
  })

  it('chân váy thuộc category vay-dam → vẫn là mode bottom', async function () {
    useDetail1Mock.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        status: 200,
        data: makeProduct({
          name: 'Chân Váy Nữ Xếp Ly Vải Nylon',
          description: 'dáng chữ A thanh lịch',
          categoryId: 'cat-vay-dam',
        }),
      },
    })
    const runTryOnMock = vi.fn().mockResolvedValue({
      objectUrl: 'blob:https://assets.test/tryon-chanvay',
      blob: new Blob(['fake-png-bytes'], { type: 'image/png' }),
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))

    const callArg = runTryOnMock.mock.calls[0]?.[0] as DirectTryOnInput
    expect(callArg.mode).toBe('bottom')
  })

  it('không tải được danh mục category → suy luận mode theo tên sản phẩm', async function () {
    useListCategoriesMock.mockReturnValue({ isPending: true, isError: false, data: undefined })
    useDetail1Mock.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        status: 200,
        data: makeProduct({
          name: 'Bộ Đồ Ngủ Flannel',
          description: 'mặc nhà thoáng mát',
          categoryId: 'cat-ao',
        }),
      },
    })
    const runTryOnMock = vi.fn().mockResolvedValue({
      objectUrl: 'blob:https://assets.test/tryon-bo',
      blob: new Blob(['fake-png-bytes'], { type: 'image/png' }),
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))

    const callArg = runTryOnMock.mock.calls[0]?.[0] as DirectTryOnInput
    expect(callArg.mode).toBe('full')
  })

  it('khi sản phẩm có nhiều ảnh Garment → hiển thị danh sách mẫu trang phục và gửi đúng garmentImageUrl của mẫu đã chọn cho runTryOn', async function () {
    useDetail1Mock.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        status: 200,
        data: makeProduct({
          garmentUrl: 'https://assets.test/garment-white.png',
          garments: [
            {
              id: 'g-1',
              uploadId: 'u-1',
              url: 'https://assets.test/garment-white.png',
              sortOrder: 0,
            },
            {
              id: 'g-2',
              uploadId: 'u-2',
              url: 'https://assets.test/garment-black.png',
              sortOrder: 1,
            },
          ],
        }),
      },
    })
    const runTryOnMock = vi.fn().mockResolvedValue({
      objectUrl: 'blob:https://assets.test/tryon-black',
      blob: new Blob(['fake-png-bytes'], { type: 'image/png' }),
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    const productImg = screen.getByAltText('Áo Sơ Mi Lụa')
    expect(productImg.getAttribute('src')).toBe('https://assets.test/garment-white.png')
    expect(screen.getByText('2 ảnh')).toBeTruthy()

    const thumb1 = screen.getByRole('button', { name: 'Chọn mẫu trang phục 1' })
    const thumb2 = screen.getByRole('button', { name: 'Chọn mẫu trang phục 2' })
    expect(thumb1.getAttribute('aria-pressed')).toBe('true')
    expect(thumb2.getAttribute('aria-pressed')).toBe('false')

    await user.click(thumb2)

    expect(productImg.getAttribute('src')).toBe('https://assets.test/garment-black.png')
    expect(thumb2.getAttribute('aria-pressed')).toBe('true')
    expect(thumb1.getAttribute('aria-pressed')).toBe('false')

    const personFile = makeImageFile()
    dropPersonFile(personFile)
    await user.click(screen.getByRole('button', { name: CTA_NAME }))

    expect(runTryOnMock).toHaveBeenCalledTimes(1)
    const callArgBlack = runTryOnMock.mock.calls[0]?.[0] as DirectTryOnInput
    expect(callArgBlack.personFile).toBe(personFile)
    expect(callArgBlack.garmentImageUrl).toBe('https://assets.test/garment-black.png')
    expect(callArgBlack.mode).toBe('top')
    expect(typeof callArgBlack.onStatus).toBe('function')
  })

  it('khi runTryOn reject lỗi → hiển thị panel lỗi role="alert" kèm nút Thử lại chạy lại được', async function () {
    const runTryOnMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.'))
      .mockResolvedValueOnce({
        objectUrl: 'blob:https://assets.test/tryon-retry',
        blob: new Blob(['fake-png-bytes'], { type: 'image/png' }),
      })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))

    const alertEl = await screen.findByRole('alert')
    expect(alertEl.textContent).toContain('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.')
    expect(screen.queryByText('Đang tạo ảnh thử đồ…')).toBeNull()

    await user.click(screen.getByRole('button', { name: /Thử lại/i }))
    expect(await screen.findByAltText('Ảnh kết quả mặc thử')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('thu hồi cả blob URL ảnh cá nhân lẫn blob URL ảnh kết quả khi unmount trang', async function () {
    const revokeSpy = vi.spyOn(window.URL, 'revokeObjectURL')
    const runTryOnMock = vi.fn().mockResolvedValue({
      objectUrl: 'blob:https://assets.test/tryon-unmount',
      blob: new Blob(['fake-png-bytes'], { type: 'image/png' }),
    })
    const user = userEvent.setup()
    const rendered = renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    const previewImg = (await screen.findByAltText('Ảnh toàn thân bạn đã chọn')) as HTMLImageElement
    const previewBlobUrl = previewImg.getAttribute('src') ?? ''
    expect(previewBlobUrl.startsWith('blob:')).toBe(true)

    await user.click(screen.getByRole('button', { name: CTA_NAME }))
    await screen.findByAltText('Ảnh kết quả mặc thử')

    revokeSpy.mockClear()
    rendered.unmount()

    expect(revokeSpy).toHaveBeenCalledWith(previewBlobUrl)
    expect(revokeSpy).toHaveBeenCalledWith('blob:https://assets.test/tryon-unmount')
  })

  it('đổi ảnh mới sau khi đã có kết quả → xoá kết quả cũ, hiện preview ảnh mới và khung kết quả về trống', async function () {
    const runTryOnMock = vi.fn().mockResolvedValue({
      objectUrl: 'blob:https://assets.test/tryon-stale',
      blob: new Blob(['fake-png-bytes'], { type: 'image/png' }),
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))
    expect(await screen.findByAltText('Ảnh kết quả mặc thử')).toBeTruthy()

    dropPersonFile(makeImageFile('person-2.png'))

    expect(await screen.findByText('person-2.png · 0,0 MB')).toBeTruthy()
    expect(screen.queryByAltText('Ảnh kết quả mặc thử')).toBeNull()
    expect(screen.getByText('Chưa có ảnh kết quả')).toBeTruthy()
  })

  it('xoá ảnh khi đang xem tab Ảnh gốc → khung kết quả không bị trống trơn mà về trạng thái trống', async function () {
    const runTryOnMock = vi.fn().mockResolvedValue({
      objectUrl: 'blob:https://assets.test/tryon-del',
      blob: new Blob(['fake-png-bytes'], { type: 'image/png' }),
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))
    expect(await screen.findByAltText('Ảnh kết quả mặc thử')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Ảnh gốc' }))
    expect(await screen.findByAltText('Ảnh gốc bạn đã tải lên')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Xoá ảnh cá nhân' }))

    expect(screen.getByText('Chưa có ảnh kết quả')).toBeTruthy()
    expect(screen.queryByAltText('Ảnh gốc bạn đã tải lên')).toBeNull()
    expect(screen.queryByAltText('Ảnh kết quả mặc thử')).toBeNull()
  })

  it('status generating có progress vượt 100% và ETA thập phân → kẹp progress về 100 và làm tròn ETA', async function () {
    const runTryOnMock = vi.fn(function (input: DirectTryOnInput) {
      const status: TryOnStatus = {
        stage: 'generating',
        position: null,
        size: null,
        eta: 12.6,
        progress: 1.42,
        stepDesc: 'Ghép trang phục',
      }
      if (input.onStatus !== undefined) {
        input.onStatus(status)
      }
      return new Promise<DirectTryOnResult>(function () {})
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))

    expect(await screen.findByText('Đang tạo ảnh thử đồ…')).toBeTruthy()
    const progressBar = screen.getByRole('progressbar', {
      name: 'Tiến trình tạo ảnh thử đồ',
    }) as HTMLProgressElement
    expect(Number(progressBar.getAttribute('value'))).toBe(100)
    expect(screen.getByText('Ghép trang phục — 100%')).toBeTruthy()
    expect(screen.getByText('còn khoảng 13 giây')).toBeTruthy()
  })

  it('status pending có ETA thập phân → làm tròn ETA trong badge chờ', async function () {
    const runTryOnMock = vi.fn(function (input: DirectTryOnInput) {
      const status: TryOnStatus = {
        stage: 'pending',
        position: 2,
        size: 5,
        eta: 30.6,
        progress: null,
        stepDesc: null,
      }
      if (input.onStatus !== undefined) {
        input.onStatus(status)
      }
      return new Promise<DirectTryOnResult>(function () {})
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))

    expect(await screen.findByText('Đang xếp hàng chờ xử lý…')).toBeTruthy()
    expect(screen.getByText('khoảng 31 giây')).toBeTruthy()
  })

  it('nhận eta từ onEtaSeconds → thanh progress chạy theo thời gian chờ kèm đếm ngược, chặn trần 95% rồi đổi câu chờ', async function () {
    vi.useFakeTimers()
    try {
      const runTryOnMock = vi.fn(function (input: DirectTryOnInput) {
        if (input.onStatus !== undefined) {
          input.onStatus({
            stage: 'generating',
            position: null,
            size: null,
            eta: null,
            progress: null,
            stepDesc: null,
          })
        }
        if (input.onEtaSeconds !== undefined) {
          input.onEtaSeconds(20)
        }
        return new Promise<DirectTryOnResult>(function () {})
      })
      renderTryOnPage({ runTryOn: runTryOnMock })

      dropPersonFile(makeImageFile())
      fireEvent.click(screen.getByRole('button', { name: CTA_NAME }))

      expect(screen.getByText('Đang tạo ảnh thử đồ…')).toBeTruthy()
      const progressBar = screen.getByRole('progressbar', {
        name: 'Tiến trình tạo ảnh thử đồ',
      }) as HTMLProgressElement
      expect(Number(progressBar.getAttribute('value'))).toBe(0)
      expect(screen.getByText('còn khoảng 20 giây')).toBeTruthy()

      // Sau 10 giây: bar bò đúng nhịp ease-out và pill đếm ngược giảm dần.
      await act(async function () {
        await vi.advanceTimersByTimeAsync(10_000)
      })
      expect(Number(progressBar.getAttribute('value'))).toBe(53)
      expect(screen.getByText('còn khoảng 10 giây')).toBeTruthy()

      // Chờ quá xa eta: kẹp trần 95%, đếm ngược về 0 → đổi câu chờ, pill biến mất.
      await act(async function () {
        await vi.advanceTimersByTimeAsync(120_000)
      })
      expect(Number(progressBar.getAttribute('value'))).toBe(95)
      expect(screen.queryByText(/còn khoảng/)).toBeNull()
      expect(screen.getByText('Sắp xong rồi, giữ nguyên trang này nhé.')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('eta từ onEtaSeconds của lượt cũ không đọng lại khi chạy lượt mới', async function () {
    vi.useFakeTimers()
    try {
      let resolveSecondRun: (result: DirectTryOnResult) => void = function () {}
      const runTryOnMock = vi
        .fn()
        .mockImplementationOnce(function (input: DirectTryOnInput) {
          if (input.onStatus !== undefined) {
            input.onStatus({
              stage: 'generating',
              position: null,
              size: null,
              eta: null,
              progress: null,
              stepDesc: null,
            })
          }
          if (input.onEtaSeconds !== undefined) {
            input.onEtaSeconds(20)
          }
          return new Promise<DirectTryOnResult>(function () {})
        })
        .mockImplementationOnce(function (input: DirectTryOnInput) {
          if (input.onStatus !== undefined) {
            input.onStatus({
              stage: 'generating',
              position: null,
              size: null,
              eta: null,
              progress: null,
              stepDesc: null,
            })
          }
          if (input.onEtaSeconds !== undefined) {
            input.onEtaSeconds(40)
          }
          return new Promise<DirectTryOnResult>(function (resolve) {
            resolveSecondRun = resolve
          })
        })
      renderTryOnPage({ runTryOn: runTryOnMock })

      dropPersonFile(makeImageFile())
      fireEvent.click(screen.getByRole('button', { name: CTA_NAME }))
      expect(screen.getByText('còn khoảng 20 giây')).toBeTruthy()

      // Đổi ảnh → huỷ lượt cũ; chạy lượt mới với eta khác → đếm ngược theo eta mới.
      dropPersonFile(makeImageFile('person-2.png'))
      expect(screen.queryByText(/còn khoảng/)).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: CTA_NAME }))
      expect(screen.getByText('còn khoảng 40 giây')).toBeTruthy()

      resolveSecondRun({
        objectUrl: 'blob:https://assets.test/tryon-second',
        blob: new Blob(['fake-png-bytes'], { type: 'image/png' }),
      })
      await act(async function () {
        await vi.advanceTimersByTimeAsync(0)
      })
      expect(screen.getByAltText('Ảnh kết quả mặc thử')).toBeTruthy()
      expect(screen.queryByRole('progressbar')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('đổi ảnh mới khi đang tạo ảnh → hủy lượt chạy cũ, kết quả về muộn của lượt cũ không hiện ra', async function () {
    const revokeSpy = vi.spyOn(window.URL, 'revokeObjectURL')
    let resolveRun: (result: DirectTryOnResult) => void = function () {}
    const runPromise = new Promise<DirectTryOnResult>(function (resolve) {
      resolveRun = resolve
    })
    const runTryOnMock = vi.fn(function (input: DirectTryOnInput) {
      if (input.onStatus !== undefined) {
        input.onStatus({
          stage: 'generating',
          position: null,
          size: null,
          eta: 9,
          progress: 0.3,
          stepDesc: 'Ghép trang phục',
        })
      }
      return runPromise
    })
    const user = userEvent.setup()
    renderTryOnPage({ runTryOn: runTryOnMock })

    dropPersonFile(makeImageFile())
    await user.click(screen.getByRole('button', { name: CTA_NAME }))
    expect(await screen.findByText('Đang tạo ảnh thử đồ…')).toBeTruthy()

    // Đổi ảnh mới ngay khi đang chạy
    dropPersonFile(makeImageFile('person-2.png'))
    expect(await screen.findByText('person-2.png · 0,0 MB')).toBeTruthy()
    expect(screen.queryByText('Đang tạo ảnh thử đồ…')).toBeNull()
    expect(screen.getByText('Chưa có ảnh kết quả')).toBeTruthy()
    const ctaAfterCancel = screen.getByRole('button', { name: CTA_NAME }) as HTMLButtonElement
    expect(ctaAfterCancel.disabled).toBe(false)

    // Lượt cũ về đích muộn → kết quả của nó bị bỏ qua và blob bị thu hồi
    resolveRun({
      objectUrl: 'blob:https://assets.test/tryon-stale-run',
      blob: new Blob(['fake-png-bytes'], { type: 'image/png' }),
    })
    await waitFor(function () {
      expect(revokeSpy).toHaveBeenCalledWith('blob:https://assets.test/tryon-stale-run')
    })
    expect(screen.queryByAltText('Ảnh kết quả mặc thử')).toBeNull()
  })
})
