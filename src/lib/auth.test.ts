import { describe, expect, it } from 'vite-plus/test'

import { fetchSession, friendlyAuthError, validateLoginInput, validatePasswordReset } from './auth'

describe('validateLoginInput', () => {
  it('bat buoc nhap email', () => {
    expect(validateLoginInput('', '123456')).toBe('Vui lòng nhập email.')
  })

  it('tu choi email thieu @', () => {
    expect(validateLoginInput('khong-phai-email', '123456')).toBe('Email chưa đúng định dạng.')
  })

  it('mat khau toi thieu 6 ky tu', () => {
    expect(validateLoginInput('ban@net.vn', '123')).toBe('Mật khẩu tối thiểu 6 ký tự.')
  })

  it('chap nhan input hop le', () => {
    expect(validateLoginInput('ban@net.vn', '123456')).toBe(null)
  })
})

describe('validatePasswordReset', () => {
  it('tu choi mat khau duoi 6 ky tu', () => {
    expect(validatePasswordReset('12345', '12345')).toBe('Mật khẩu mới tối thiểu 6 ký tự.')
  })

  it('tu choi mat khau xac nhan khong khop', () => {
    expect(validatePasswordReset('password123', 'password456')).toBe(
      'Mật khẩu xác nhận không khớp.',
    )
  })

  it('chap nhan mat khau hop le va khop nhau', () => {
    expect(validatePasswordReset('password123', 'password123')).toBe(null)
  })
})

describe('friendlyAuthError', () => {
  it('sai thong tin dang nhap', () => {
    expect(friendlyAuthError({ message: 'Invalid login credentials' })).toBe(
      'Email hoặc mật khẩu chưa đúng.',
    )
  })

  it('email da co tai khoan', () => {
    expect(friendlyAuthError({ message: 'User already registered' })).toBe(
      'Email này đã được đăng ký. Vui lòng đăng nhập.',
    )
  })

  it('mat khau yeu', () => {
    expect(friendlyAuthError({ message: 'Password should be at least 6 characters' })).toBe(
      'Mật khẩu tối thiểu 6 ký tự.',
    )
  })

  it('mat khau moi phai khac mat khau cu', () => {
    expect(
      friendlyAuthError({ message: 'New password should be different from the old password.' }),
    ).toBe('Mật khẩu mới phải khác mật khẩu cũ.')
  })

  it('link recovery het han', () => {
    expect(friendlyAuthError({ message: 'Token has expired' })).toBe(
      'Liên kết khôi phục đã hết hạn. Vui lòng yêu cầu lại.',
    )
  })

  it('captcha bi tu choi thi bao loi xac minh', () => {
    expect(
      friendlyAuthError({
        message: 'captcha protection: request disallowed (timeout-or-duplicate)',
      }),
    ).toBe('Xác minh bảo mật không thành công. Vui lòng thử lại.')
  })

  it('loi la thi bao chung', () => {
    expect(friendlyAuthError({ message: 'Something weird' })).toBe(
      'Đã xảy ra lỗi. Vui lòng thử lại sau.',
    )
    expect(friendlyAuthError(null)).toBe('Đã xảy ra lỗi. Vui lòng thử lại sau.')
  })
})

describe('fetchSession', () => {
  it('signal abort thi reject ngay, khong goi client', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(fetchSession(controller.signal)).rejects.toThrow('Aborted')
  })
})
