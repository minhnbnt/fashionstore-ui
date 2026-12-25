import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { getCaptchaKey } from './captcha'

afterEach(function () {
  vi.unstubAllEnvs()
})

describe('getCaptchaKey', () => {
  it('tra ve undefined khi chua cau hinh sitekey', () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '')
    expect(getCaptchaKey()).toBe(undefined)
  })

  it('tra ve undefined khi bien rong o build production', () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '   ')
    expect(getCaptchaKey()).toBe(undefined)
  })

  it('tra ve sitekey khi da cau hinh', () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '1x00000000000000000000AA')
    expect(getCaptchaKey()).toBe('1x00000000000000000000AA')
  })
})
