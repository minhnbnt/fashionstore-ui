import { Star } from '@phosphor-icons/react'

import { cn, PANEL_CLASS } from '@/lib/ui/styles'

export interface HealthMetric {
  label: string
  value: React.ReactNode
  detail: string
  /** Tỷ lệ 0..1 để vẽ thanh đo; bỏ trống khi chỉ số không phải tỷ lệ. */
  ratio?: number
}

interface Props {
  title: string
  metrics: HealthMetric[]
}

/** Thanh đo tỷ lệ 0..1, một màu, nền nhạt; số đã ghi bằng chữ nên thanh chỉ là phụ trợ. */
function Meter({ ratio }: { ratio: number }) {
  const width = Math.max(0, Math.min(1, ratio)) * 100
  return (
    <span aria-hidden="true" className="mt-2 block h-1.5 rounded-full bg-zinc-100 dark:bg-white/10">
      {width > 0 && (
        <span
          className="block h-full rounded-full bg-blue-700 dark:bg-blue-500"
          style={{ width: `${width}%`, minWidth: 6 }}
        />
      )}
    </span>
  )
}

/** Điểm đánh giá "4,5 ★ / 5"; chưa có đánh giá thì ghi "Chưa có". */
export function RatingValue({ average, total }: { average: number; total: number }) {
  if (total === 0) {
    return <>Chưa có</>
  }
  return (
    <span className="inline-flex items-center gap-1">
      {average.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
      <Star size={16} weight="fill" aria-hidden="true" className="text-amber-400" />
      <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">/ 5</span>
    </span>
  )
}

/** Panel các chỉ số chất lượng: mỗi dòng một số lớn, chú thích bên phải, thanh đo khi là tỷ lệ. */
export default function HealthPanel({ title, metrics }: Props) {
  return (
    <section aria-labelledby="health-title" className={cn(PANEL_CLASS, 'flex h-full flex-col')}>
      <h2
        id="health-title"
        className="font-extrabold tracking-tight text-[#17203a] dark:text-[#e2e8f0]"
      >
        {title}
      </h2>
      <dl className="mt-4 divide-y divide-zinc-100 dark:divide-white/[0.06]">
        {metrics.map(function (metric) {
          return (
            <div key={metric.label} className="py-3.5 first:pt-0 last:pb-0">
              <dt className="text-xs text-zinc-500 dark:text-zinc-400">{metric.label}</dt>
              <dd className="mt-0.5">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-xl font-semibold tracking-tight text-[#17203a] tabular-nums dark:text-[#e2e8f0]">
                    {metric.value}
                  </span>
                  <span className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                    {metric.detail}
                  </span>
                </span>
                {metric.ratio !== undefined && <Meter ratio={metric.ratio} />}
              </dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}
