import { getAuthClient } from '@/lib/auth'

import { readAgentConfig } from './agent'

import type { CategoryResponse } from '@generated/model/categoryResponse'

export type TryOnMode = 'top' | 'bottom' | 'full'

export interface TryOnStatus {
  stage: 'pending' | 'generating'
  position: number | null
  size: number | null
  eta: number | null
  progress: number | null
  stepDesc: string | null
}

export interface DirectTryOnInput {
  personFile: File
  garmentImageUrl: string
  mode: TryOnMode
  extraRequest?: string
  onStatus?: (status: TryOnStatus) => void
  /** Nhận số giây dự kiến từ GET /api/try-on/eta để trang hiển thị thanh progress
   *  chạy theo thời gian chờ. Không nhận được eta thì callback không được gọi. */
  onEtaSeconds?: (seconds: number) => void
}

export interface DirectTryOnResult {
  objectUrl: string
  blob: Blob
}

const FAILED_MESSAGE = 'Tạo ảnh thử đồ thất bại, vui lòng thử lại sau.'
const RESULT_FETCH_FAILED_MESSAGE = 'Không tải được ảnh kết quả thử đồ, vui lòng thử lại sau.'

const FULL_KEYWORDS = ['đầm', 'váy liền', 'jumpsuit', 'set', 'bộ']
const BOTTOM_KEYWORDS = ['quần', 'chân váy']

/** Suy luận chế độ thử đồ theo category (tag) của sản phẩm — category là tín hiệu
 *  quyết định. Chỉ khi chưa biết category (slug lạ/rỗng) mới đoán theo TÊN sản
 *  phẩm; tuyệt đối không quét mô tả vì chữ marketing dễ gây nhiễu ("bộ sưu tập",
 *  "mặc buông ngoài quần jeans"...). Riêng vay-dam: tên có "chân váy" vẫn là
 *  bottom chứ không phải đầm 1 mảnh. */
export function inferTryOnMode(name: string, categorySlug?: string | null): TryOnMode {
  const loweredName = name.toLowerCase()
  if (categorySlug === 'quan') {
    return 'bottom'
  }
  if (categorySlug === 'vay-dam') {
    if (loweredName.includes('chân váy')) {
      return 'bottom'
    }
    return 'full'
  }
  if (categorySlug === 'ao' || categorySlug === 'ao-khoác') {
    return 'top'
  }
  for (const keyword of FULL_KEYWORDS) {
    if (loweredName.includes(keyword)) {
      return 'full'
    }
  }
  for (const keyword of BOTTOM_KEYWORDS) {
    if (loweredName.includes(keyword)) {
      return 'bottom'
    }
  }
  return 'top'
}

/** Tìm slug của category khớp categoryId trong danh mục đã tải; không thấy → null. */
export function categorySlugById(
  categories: CategoryResponse[],
  categoryId?: string | null,
): string | null {
  if (categoryId === undefined || categoryId === null) {
    return null
  }
  for (const category of categories) {
    if (category.id === categoryId && category.slug !== undefined && category.slug !== '') {
      return category.slug
    }
  }
  return null
}

function generatingStatus(): TryOnStatus {
  return {
    stage: 'generating',
    position: null,
    size: null,
    eta: null,
    progress: null,
    stepDesc: null,
  }
}

/** Đọc message tiếng Việt từ body lỗi của ai-backend; body lạ thì dùng message mặc định. */
async function errorMessageFrom(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { message?: unknown }
    if (typeof payload.message === 'string' && payload.message.trim() !== '') {
      return payload.message
    }
  } catch {
    // body không phải JSON — rơi xuống message mặc định
  }
  return FAILED_MESSAGE
}

function resultUrlFrom(payload: unknown): string | null {
  if (payload === null || typeof payload !== 'object') {
    return null
  }
  const image = (payload as Record<string, unknown>).image
  if (image === null || typeof image !== 'object') {
    return null
  }
  const url = (image as Record<string, unknown>).url
  if (typeof url === 'string' && url !== '') {
    return url
  }
  return null
}

/** Lấy số giây dự kiến từ GET /api/try-on/eta để trang hiển thị tiến trình theo
 *  thời gian chờ. Điểm phụ nên mọi lỗi (mạng, 5xx, body lạ) đều nuốt — không bao
 *  giờ được ảnh hưởng tới luồng try-on chính; timeout 3s để không chặn lần chạy. */
async function fetchEtaSeconds(
  backendUrl: string,
  token: string,
  onEtaSeconds: (seconds: number) => void,
): Promise<void> {
  try {
    const response = await fetch(backendUrl.replace(/\/+$/, '') + '/api/try-on/eta', {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(3000),
    })
    if (response.ok === false) {
      return
    }
    const payload = (await response.json()) as { estimatedSeconds?: unknown }
    const seconds = payload.estimatedSeconds
    if (typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0) {
      onEtaSeconds(seconds)
    }
  } catch {
    // Không lấy được eta — bỏ qua, trang vẫn hiện spinner như cũ.
  }
}

/** Tạo ảnh thử đồ qua route POST /api/try-on của ai-backend (JWT ở middleware /api).
 *  Frontend chỉ gửi File ảnh người + link garment + mode (+ chỉ dẫn thêm tuỳ chọn);
 *  prompt do backend ghép từ mode và chỉ dẫn. */
export async function runDirectTryOn(input: DirectTryOnInput): Promise<DirectTryOnResult> {
  const { data } = await getAuthClient().getSession()
  const token = data.session?.access_token
  if (token === undefined || token.trim() === '') {
    throw new Error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.')
  }

  const config = readAgentConfig()
  if (config === null) {
    throw new Error('Chưa cấu hình máy chủ AI, thêm VITE_AI_BACKEND_URL vào .env nhé.')
  }

  const form = new FormData()
  form.append('person', input.personFile)
  form.append('garmentUrl', input.garmentImageUrl)
  form.append('mode', input.mode)
  const extraRequest = input.extraRequest?.trim() ?? ''
  if (extraRequest !== '') {
    form.append('extraRequest', extraRequest)
  }

  input.onStatus?.(generatingStatus())

  if (input.onEtaSeconds !== undefined) {
    await fetchEtaSeconds(config.backendUrl, token, input.onEtaSeconds)
  }

  let routeResponse: Response
  try {
    routeResponse = await fetch(config.backendUrl.replace(/\/+$/, '') + '/api/try-on', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      body: form,
    })
  } catch {
    throw new Error(FAILED_MESSAGE)
  }

  if (routeResponse.ok === false) {
    throw new Error(await errorMessageFrom(routeResponse))
  }

  let payload: unknown
  try {
    payload = await routeResponse.json()
  } catch {
    throw new Error(FAILED_MESSAGE)
  }
  const imageUrl = resultUrlFrom(payload)
  if (imageUrl === null) {
    throw new Error(FAILED_MESSAGE)
  }

  let resultResponse: Response
  try {
    resultResponse = await fetch(imageUrl)
  } catch {
    throw new Error(RESULT_FETCH_FAILED_MESSAGE)
  }
  if (resultResponse.ok === false) {
    throw new Error(RESULT_FETCH_FAILED_MESSAGE)
  }

  let resultBlob: Blob
  try {
    resultBlob = await resultResponse.blob()
  } catch {
    throw new Error(RESULT_FETCH_FAILED_MESSAGE)
  }

  return {
    blob: resultBlob,
    objectUrl: window.URL.createObjectURL(resultBlob),
  }
}
