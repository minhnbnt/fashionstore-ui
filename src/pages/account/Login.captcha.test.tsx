import { MemoryRouter } from 'react-router'

// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import Login from './Login'

const { getCaptchaKeyMock, signInMutateMock, signUpMutateMock, resetMutateMock } = vi.hoisted(
  () => ({
    getCaptchaKeyMock: vi.fn<() => string | undefined>(() => undefined),
    signInMutateMock: vi.fn(),
    signUpMutateMock: vi.fn(),
    resetMutateMock: vi.fn(),
  }),
)

vi.mock('@/lib/captcha', () => ({
  getCaptchaKey: function () {
    return getCaptchaKeyMock()
  },
}))

vi.mock('../../hooks/useSession', () => ({
  useSessionQuery: function () {
    return { data: null, isPending: false }
  },
}))

vi.mock('../../hooks/useAuthMutations', () => ({
  useSignIn: function () {
    return { mutate: signInMutateMock, isPending: false, reset: vi.fn() }
  },
  useSignUp: function () {
    return { mutate: signUpMutateMock, isPending: false, reset: vi.fn() }
  },
  usePasswordReset: function () {
    return { mutate: resetMutateMock, isPending: false, reset: vi.fn() }
  },
  useSignInWithGoogle: function () {
    return { mutate: vi.fn(), isPending: false }
  },
}))

// Widget giả: bấm nút là coi như đã hoàn thành captcha
vi.mock('@marsidev/react-turnstile', () => ({
  Turnstile: function FakeTurnstile(props: { onSuccess: (token: string) => void }) {
    return (
      <button
        type="button"
        onClick={function () {
          props.onSuccess('fake-captcha-token')
        }}
      >
        Xác minh captcha
      </button>
    )
  },
}))

afterEach(function () {
  cleanup()
  vi.clearAllMocks()
  getCaptchaKeyMock.mockReturnValue(undefined)
})

function renderLogin() {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <Login />
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

async function fillLoginForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Email', { selector: 'input' }), 'ban@dhmq.vn')
  await user.type(screen.getByLabelText('Mật khẩu', { selector: 'input' }), 'password123')
  await user.click(screen.getByRole('button', { name: 'Đăng nhập' }))
}

describe('Login flow captcha', () => {
  it('khong cau hinh captcha: submit di thang, khong hien widget', async () => {
    getCaptchaKeyMock.mockReturnValue(undefined)
    const user = userEvent.setup()
    renderLogin()

    await fillLoginForm(user)

    expect(signInMutateMock).toHaveBeenCalledTimes(1)
    expect(signInMutateMock.mock.calls[0][0]).toEqual({
      email: 'ban@dhmq.vn',
      password: 'password123',
    })
    expect(screen.queryByRole('button', { name: 'Xác minh captcha' })).toBeNull()
  })

  it('bat captcha: bam submit thi hien widget va chua goi API', async () => {
    getCaptchaKeyMock.mockReturnValue('site-key')
    const user = userEvent.setup()
    renderLogin()

    await fillLoginForm(user)

    expect(await screen.findByRole('button', { name: 'Xác minh captcha' })).toBeTruthy()
    expect(signInMutateMock).not.toHaveBeenCalled()
    expect(signUpMutateMock).not.toHaveBeenCalled()
  })

  it('bat captcha: nut submit bien mat khi widget dang hien', async () => {
    getCaptchaKeyMock.mockReturnValue('site-key')
    const user = userEvent.setup()
    renderLogin()

    await fillLoginForm(user)

    expect(await screen.findByRole('button', { name: 'Xác minh captcha' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Đăng nhập' })).toBeNull()
    expect(signInMutateMock).not.toHaveBeenCalled()
  })

  it('hoan thanh captcha thi tu submit luon kem token', async () => {
    getCaptchaKeyMock.mockReturnValue('site-key')
    const user = userEvent.setup()
    renderLogin()

    await fillLoginForm(user)
    await user.click(screen.getByRole('button', { name: 'Xác minh captcha' }))

    expect(signInMutateMock).toHaveBeenCalledTimes(1)
    const creds = signInMutateMock.mock.calls[0][0] as Record<string, unknown>
    expect(creds.email).toBe('ban@dhmq.vn')
    expect(creds.captchaToken).toBe('fake-captcha-token')
  })

  it('token dung mot lan: sau khi loi phai xac minh captcha lai', async () => {
    getCaptchaKeyMock.mockReturnValue('site-key')
    signInMutateMock.mockImplementation(function (
      _creds: unknown,
      opts?: { onError?: (err: unknown) => void },
    ) {
      if (opts?.onError !== undefined) {
        opts.onError(new Error('Invalid login credentials'))
      }
    })
    const user = userEvent.setup()
    renderLogin()

    await fillLoginForm(user)
    await user.click(screen.getByRole('button', { name: 'Xác minh captcha' }))
    expect(screen.getByText('Email hoặc mật khẩu chưa đúng.')).toBeTruthy()

    // Submit lại sau lỗi: token cũ đã tiêu, phải hiện captcha lần nữa
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }))
    expect(await screen.findByRole('button', { name: 'Xác minh captcha' })).toBeTruthy()
    expect(signInMutateMock).toHaveBeenCalledTimes(1)
  })

  it('forgot password cung qua captcha va truyen token', async () => {
    getCaptchaKeyMock.mockReturnValue('site-key')
    const user = userEvent.setup()
    renderLogin()

    await user.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }))
    await user.type(screen.getByLabelText('Email', { selector: 'input' }), 'ban@dhmq.vn')
    await user.click(screen.getByRole('button', { name: 'Gửi liên kết khôi phục' }))

    expect(await screen.findByRole('button', { name: 'Xác minh captcha' })).toBeTruthy()
    expect(resetMutateMock).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Xác minh captcha' }))
    expect(resetMutateMock).toHaveBeenCalledTimes(1)
    const payload = resetMutateMock.mock.calls[0][0] as Record<string, unknown>
    expect(payload.email).toBe('ban@dhmq.vn')
    expect(payload.captchaToken).toBe('fake-captcha-token')
  })
})
