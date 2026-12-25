import { getAuthClient } from '@/lib/auth'

import { readAgentConfig } from './agent'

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
}

export interface DirectTryOnResult {
  objectUrl: string
  blob: Blob
}

const FAILED_MESSAGE = 'Tạo ảnh thử đồ thất bại, vui lòng thử lại sau.'
const RESULT_FETCH_FAILED_MESSAGE = 'Không tải được ảnh kết quả thử đồ, vui lòng thử lại sau.'

export function inferTryOnMode(name: string, description: string): TryOnMode {
  const combined = (name + ' ' + description).toLowerCase()
  if (
    combined.includes('đầm') ||
    combined.includes('váy liền') ||
    combined.includes('jumpsuit') ||
    combined.includes('set') ||
    combined.includes('bộ')
  ) {
    return 'full'
  }
  if (combined.includes('quần') || combined.includes('chân váy')) {
    return 'bottom'
  }
  return 'top'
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
