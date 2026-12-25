export function getCaptchaKey(): string | undefined {
  const key = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined
  if (typeof key !== 'string' || key.trim() === '') {
    return undefined
  }
  return key.trim()
}
