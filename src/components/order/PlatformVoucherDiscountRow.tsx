import { formatVnd } from '@/lib/format'

type PlatformVoucherDiscountRowProps = {
  code?: string | null
  amount?: number | null
}

export function PlatformVoucherDiscountRow({ code, amount }: PlatformVoucherDiscountRowProps) {
  const value = amount ?? 0
  if (value <= 0) return null
  return (
    <div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-300">
      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="whitespace-nowrap">Voucher sàn</span>
        {Boolean(code) && (
          <span className="truncate rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] leading-none font-bold dark:border-emerald-500/30 dark:bg-emerald-500/15">
            {code}
          </span>
        )}
      </span>
      <span className="shrink-0 font-bold whitespace-nowrap tabular-nums">-{formatVnd(value)}</span>
    </div>
  )
}
