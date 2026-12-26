// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { inferTryOnMode, runDirectTryOn } from './vtonClient'

import type { DirectTryOnInput } from './vtonClient'

const { mockGetSession } = vi.hoisted(function () {
  return {
    mockGetSession: vi.fn(),
  }
})

vi.mock('@/lib/auth', function () {
  return {
    getAuthClient: function () {
      return {
        getSession: mockGetSession,
      }
    },
  }
})

function makePersonFile(): File {
  return new File(['person-bytes'], 'person.png', { type: 'image/png' })
}

function makeInput(overrides?: Partial<DirectTryOnInput>): DirectTryOnInput {
  return {
    personFile: makePersonFile(),
    garmentImageUrl: 'https://assets.test/garment.jpg',
    mode: 'top',
    ...overrides,
  }
}

function stubSession(token: string | null) {
  mockGetSession.mockResolvedValue({
    data: { session: token === null ? null : { access_token: token } },
    error: null,
  })
}

beforeEach(function () {
  mockGetSession.mockReset()
  vi.stubEnv('VITE_AI_BACKEND_URL', 'http://ai.test')
})

afterEach(function () {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('inferTryOnMode', function () {
  it('phân loại top cho áo thông thường', function () {
    expect(inferTryOnMode('Áo sơ mi lụa', 'Áo tay dài cổ đức')).toBe('top')
  })

  it('phân loại bottom cho quần và chân váy', function () {
    expect(inferTryOnMode('Quần jean ống rộng', 'Vải denim co giãn')).toBe('bottom')
    expect(inferTryOnMode('Chân váy xếp ly', 'Dáng chữ A thanh lịch')).toBe('bottom')
  })

  it('ưu tiên phân loại full cho đầm, bộ, set kể cả khi tên hoặc mô tả có chữ quần', function () {
    expect(inferTryOnMode('Đầm maxi đi biển', 'Váy liền thân họa tiết hoa')).toBe('full')
    expect(inferTryOnMode('Bộ pijama áo quần lụa', 'Mặc nhà thoáng mát')).toBe('full')
    expect(inferTryOnMode('Set vest nữ kèm quần âu', 'Thiết kế công sở')).toBe('full')
    expect(inferTryOnMode('Jumpsuit linen', 'Thiết kế ống suông')).toBe('full')
  })
})

describe('runDirectTryOn', function () {
  it('ném lỗi khi chưa đăng nhập hoặc thiếu access_token mà không gọi fetch', async function () {
    stubSession(null)
    const mockFetch = vi.fn()
    vi.stubGlobal('fetch', mockFetch)

    await expect(runDirectTryOn(makeInput())).rejects.toThrow(
      'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.',
    )

    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('ném lỗi khi thiếu VITE_AI_BACKEND_URL', async function () {
    stubSession('test-jwt')
    vi.stubEnv('VITE_AI_BACKEND_URL', '')
    const mockFetch = vi.fn()
    vi.stubGlobal('fetch', mockFetch)

    await expect(runDirectTryOn(makeInput())).rejects.toThrow('Chưa cấu hình máy chủ AI')

    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('gửi FormData kèm Bearer tới /api/try-on, bắn status generating rồi tải ảnh kết quả về blob', async function () {
    stubSession('test-jwt')
    const resultBlob = new Blob(['result-png-data'], { type: 'image/png' })
    const mockFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async function (
      url: string,
    ) {
      if (url === 'http://ai.test/api/try-on/eta') {
        return new Response(
          JSON.stringify({ estimatedSeconds: 75, source: 'fallback', updatedAt: null }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      if (url === 'http://ai.test/api/try-on') {
        return new Response(
          JSON.stringify({
            image: { key: 'tryon/abc.png', url: 'https://assets.test/tryon/abc.png' },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      if (url === 'https://assets.test/tryon/abc.png') {
        return new Response(resultBlob, {
          status: 200,
          headers: { 'content-type': 'image/png' },
        })
      }
      return new Response(null, { status: 404 })
    })
    vi.stubGlobal('fetch', mockFetch)

    const onStatus = vi.fn()
    const personFile = makePersonFile()
    const output = await runDirectTryOn({
      personFile,
      garmentImageUrl: 'https://assets.test/garment.jpg',
      mode: 'top',
      onStatus,
      onEtaSeconds: vi.fn(),
    })

    expect(mockFetch).toHaveBeenCalledTimes(3)
    const postArgs = mockFetch.mock.calls[1]
    expect(postArgs?.[0]).toBe('http://ai.test/api/try-on')
    const postInit = postArgs?.[1] as RequestInit
    expect(postInit.method).toBe('POST')
    expect((postInit.headers as Record<string, string>).Authorization).toBe('Bearer test-jwt')
    const form = postInit.body as FormData
    expect(form.get('mode')).toBe('top')
    expect(form.get('garmentUrl')).toBe('https://assets.test/garment.jpg')
    expect(form.get('person')).toBe(personFile)

    expect(onStatus).toHaveBeenCalledTimes(1)
    expect(onStatus).toHaveBeenCalledWith({
      stage: 'generating',
      position: null,
      size: null,
      eta: null,
      progress: null,
      stepDesc: null,
    })

    expect(mockFetch.mock.calls[2]?.[0]).toBe('https://assets.test/tryon/abc.png')
    expect(output.blob).toBeInstanceOf(Blob)
    expect(output.objectUrl).toMatch(/^blob:/)
  })

  it('lấy eta từ GET /api/try-on/eta (Bearer) trước khi POST rồi đẩy số giây về onEtaSeconds', async function () {
    stubSession('test-jwt')
    const mockFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async function (
      url: string,
    ) {
      if (url === 'http://ai.test/api/try-on/eta') {
        return new Response(
          JSON.stringify({ estimatedSeconds: 75, source: 'fallback', updatedAt: null }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      if (url === 'http://ai.test/api/try-on') {
        return new Response(
          JSON.stringify({
            image: { key: 'tryon/abc.png', url: 'https://assets.test/tryon/abc.png' },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      return new Response(new Blob(['result'], { type: 'image/png' }), { status: 200 })
    })
    vi.stubGlobal('fetch', mockFetch)

    const onEtaSeconds = vi.fn()
    await runDirectTryOn(makeInput({ onEtaSeconds }))

    expect(mockFetch).toHaveBeenCalledTimes(3)
    const etaArgs = mockFetch.mock.calls[0]
    expect(etaArgs?.[0]).toBe('http://ai.test/api/try-on/eta')
    const etaInit = etaArgs?.[1] as RequestInit
    expect(etaInit.method).toBeUndefined()
    expect((etaInit.headers as Record<string, string>).Authorization).toBe('Bearer test-jwt')
    expect(mockFetch.mock.calls[1]?.[0]).toBe('http://ai.test/api/try-on')
    expect(onEtaSeconds).toHaveBeenCalledTimes(1)
    expect(onEtaSeconds).toHaveBeenCalledWith(75)
  })

  it('eta endpoint lỗi hoặc trả số vô nghĩa thì bỏ qua không bắn callback, try-on vẫn chạy trọn vẹn', async function () {
    stubSession('test-jwt')
    const mockFetch = vi.fn(async function (url: string) {
      if (url === 'http://ai.test/api/try-on/eta') {
        return new Response('boom', { status: 500 })
      }
      if (url === 'http://ai.test/api/try-on') {
        return new Response(
          JSON.stringify({
            image: { key: 'tryon/abc.png', url: 'https://assets.test/tryon/abc.png' },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      return new Response(new Blob(['result'], { type: 'image/png' }), { status: 200 })
    })
    vi.stubGlobal('fetch', mockFetch)

    const onEtaSeconds = vi.fn()
    const output = await runDirectTryOn(makeInput({ onEtaSeconds }))
    expect(onEtaSeconds).not.toHaveBeenCalled()
    expect(output.objectUrl).toMatch(/^blob:/)

    const badPayloadFetch = vi.fn(async function (url: string) {
      if (url === 'http://ai.test/api/try-on/eta') {
        return new Response(JSON.stringify({ estimatedSeconds: -5 }), { status: 200 })
      }
      if (url === 'http://ai.test/api/try-on') {
        return new Response(
          JSON.stringify({
            image: { key: 'tryon/abc.png', url: 'https://assets.test/tryon/abc.png' },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      return new Response(new Blob(['result'], { type: 'image/png' }), { status: 200 })
    })
    vi.stubGlobal('fetch', badPayloadFetch)

    const onEtaSeconds2 = vi.fn()
    await runDirectTryOn(makeInput({ onEtaSeconds: onEtaSeconds2 }))
    expect(onEtaSeconds2).not.toHaveBeenCalled()
  })

  it('có extraRequest thì đưa vào FormData (đã trim); rỗng/toàn khoảng trắng hoặc không gửi thì FormData không có field', async function () {
    stubSession('test-jwt')
    const mockFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async function (
      url: string,
    ) {
      if (url === 'http://ai.test/api/try-on') {
        return new Response(
          JSON.stringify({
            image: { key: 'tryon/abc.png', url: 'https://assets.test/tryon/abc.png' },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      return new Response(new Blob(['result'], { type: 'image/png' }), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      })
    })
    vi.stubGlobal('fetch', mockFetch)

    await runDirectTryOn(makeInput({ extraRequest: '  giữ nguyên quần jean  ' }))
    const formWithValue = mockFetch.mock.calls[0]?.[1]?.body as FormData
    expect(formWithValue.get('extraRequest')).toBe('giữ nguyên quần jean')

    await runDirectTryOn(makeInput({ extraRequest: '   ' }))
    const formWithWhitespace = mockFetch.mock.calls[2]?.[1]?.body as FormData
    expect(formWithWhitespace.get('extraRequest')).toBeNull()

    await runDirectTryOn(makeInput())
    const formWithoutField = mockFetch.mock.calls[4]?.[1]?.body as FormData
    expect(formWithoutField.get('extraRequest')).toBeNull()
  })

  it('không có onStatus thì vẫn chạy trọn vẹn luồng mà không lỗi', async function () {
    stubSession('test-jwt')
    const mockFetch = vi.fn(async function (url: string) {
      if (url === 'http://ai.test/api/try-on') {
        return new Response(
          JSON.stringify({
            image: { key: 'tryon/abc.png', url: 'https://assets.test/tryon/abc.png' },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      return new Response(new Blob(['result'], { type: 'image/png' }), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      })
    })
    vi.stubGlobal('fetch', mockFetch)

    const output = await runDirectTryOn(makeInput())
    expect(output.objectUrl).toMatch(/^blob:/)
  })

  it('backend trả lỗi kèm message tiếng Việt thì chuyển tiếp nguyên văn', async function () {
    stubSession('test-jwt')
    const mockFetch = vi.fn(async function () {
      return new Response(
        JSON.stringify({ message: 'Tạo ảnh thử đồ thất bại, vui lòng thử lại sau.' }),
        { status: 502, headers: { 'content-type': 'application/json' } },
      )
    })
    vi.stubGlobal('fetch', mockFetch)

    await expect(runDirectTryOn(makeInput())).rejects.toThrow(
      'Tạo ảnh thử đồ thất bại, vui lòng thử lại sau.',
    )
  })

  it('backend trả lỗi không đọc được message thì dùng message mặc định', async function () {
    stubSession('test-jwt')
    const mockFetch = vi.fn(async function () {
      return new Response('gateway exploded', { status: 502 })
    })
    vi.stubGlobal('fetch', mockFetch)

    await expect(runDirectTryOn(makeInput())).rejects.toThrow(
      'Tạo ảnh thử đồ thất bại, vui lòng thử lại sau.',
    )
  })

  it('lỗi mạng khi gọi route hoặc tải ảnh kết quả thất bại thì ném lỗi tiếng Việt', async function () {
    stubSession('test-jwt')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))

    await expect(runDirectTryOn(makeInput())).rejects.toThrow(
      'Tạo ảnh thử đồ thất bại, vui lòng thử lại sau.',
    )

    stubSession('test-jwt')
    const mockFetch = vi.fn(async function (url: string) {
      if (url === 'http://ai.test/api/try-on') {
        return new Response(
          JSON.stringify({
            image: { key: 'tryon/abc.png', url: 'https://assets.test/tryon/missing.png' },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      return new Response(null, { status: 404 })
    })
    vi.stubGlobal('fetch', mockFetch)

    await expect(runDirectTryOn(makeInput())).rejects.toThrow(
      'Không tải được ảnh kết quả thử đồ, vui lòng thử lại sau.',
    )
  })
})
