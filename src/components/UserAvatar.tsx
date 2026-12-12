import { Suspense, lazy } from 'react'

// Chỉ tải boring-avatars khi thật sự cần avatar fallback (trước đây nó nằm luôn trong bundle chính).
const BoringAvatar = lazy(function () {
  return import('boring-avatars')
})

export default function UserAvatar(props: { name: string; size?: number; src?: string }) {
  const size = props.size ?? 40
  const src = props.src ?? ''

  if (src !== '') {
    return (
      <span
        className="inline-block shrink-0 overflow-hidden rounded-full"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <img src={src} alt="" className="h-full w-full object-cover" />
      </span>
    )
  }

  let initial = '?'
  const trimmedName = props.name.trim()
  if (trimmedName !== '') {
    initial = trimmedName.charAt(0).toUpperCase()
  }

  return (
    <span
      className="inline-block shrink-0 overflow-hidden rounded-full"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <Suspense
        fallback={
          <div
            data-testid="user-avatar-fallback"
            className="flex h-full w-full items-center justify-center bg-indigo-100 font-bold text-indigo-700 dark:bg-sky-500/15 dark:text-sky-300"
            style={{ fontSize: Math.max(10, Math.round(size * 0.38)) }}
          >
            {initial}
          </div>
        }
      >
        <BoringAvatar
          name={props.name}
          variant="marble"
          size={size}
          colors={['#312e81', '#1d4ed8', '#38bdf8', '#a5b4fc']}
        />
      </Suspense>
    </span>
  )
}
