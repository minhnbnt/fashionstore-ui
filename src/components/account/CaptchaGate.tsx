import { Suspense, lazy } from 'react'

// Dynamic import: bundle của Cloudflare chỉ được tải lúc widget cần hiện,
// không nằm trong bundle chính của app.
const Turnstile = lazy(async function () {
  const mod = await import('@marsidev/react-turnstile')
  return { default: mod.Turnstile }
})

const TURNSTILE_OPTIONS = { size: 'flexible', theme: 'auto' } as const

interface CaptchaGateProps {
  siteKey: string
  onVerify: (token: string) => void
  onError: () => void
}

export default function CaptchaGate({ siteKey, onVerify, onError }: CaptchaGateProps) {
  return (
    <div className="flex justify-center" data-testid="captcha-gate">
      <Suspense fallback={<p className="text-sm text-zinc-500">Đang tải kiểm tra bảo mật…</p>}>
        <Turnstile
          siteKey={siteKey}
          onSuccess={onVerify}
          onError={onError}
          onExpire={onError}
          options={TURNSTILE_OPTIONS}
        />
      </Suspense>
    </div>
  )
}
