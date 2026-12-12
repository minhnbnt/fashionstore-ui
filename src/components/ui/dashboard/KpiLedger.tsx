import { ArrowDownRight, ArrowUpRight, Minus } from '@phosphor-icons/react'

import { formatPercent } from '@/lib/admin/adminStats'
import { cn, FOCUS_RING_CLASS } from '@/lib/ui/styles'

/** `M` là tên chỉ số của từng màn (admin: GMV/đơn/người dùng/shop, shop: doanh số/đơn/truy cập/theo dõi). */
export interface KpiCell<M extends string = string> {
  metric: M
  label: string
  value: string
  /** Thay đổi so với kỳ trước (0.2 = +20%); null khi kỳ trước bằng 0 nên không so được. */
  change: number | null
  /** Chỉ số càng thấp càng tốt (ví dụ giá trị đơn hủy): tăng tô đỏ, giảm tô xanh. */
  lowerIsBetter?: boolean
  /** Câu mô tả thay cho dòng so sánh, dùng khi ô không có kỳ trước để so. */
  note?: string
  /** false: ô chỉ để đọc, không đổi được biểu đồ (chỉ số không có số liệu theo ngày). */
  selectable?: boolean
}

interface Props<M extends string> {
  cells: KpiCell<M>[]
  /** Nhãn của cả dải cho trình đọc màn hình, ví dụ "Chỉ số 30 ngày gần nhất". */
  label: string
  /** Mốc so sánh in sau phần trăm, ví dụ "so với 30 ngày trước đó". */
  baseline?: string
  /** Bỏ trống `onSelect` thì cả dải chỉ để đọc. */
  selected?: M
  onSelect?: (metric: M) => void
}

function ChangeLine({ cell, baseline }: { cell: KpiCell; baseline: string }) {
  if (cell.note !== undefined) {
    return <p className="text-xs text-zinc-500 dark:text-zinc-400">{cell.note}</p>
  }

  const change = cell.change
  if (change === null) {
    return (
      <p className="flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
        <Minus size={12} weight="bold" aria-hidden="true" />
        <span>Kỳ trước chưa có số liệu</span>
      </p>
    )
  }

  if (change === 0) {
    return (
      <p className="flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
        <Minus size={12} weight="bold" aria-hidden="true" />
        <span>Không đổi {baseline}</span>
      </p>
    )
  }

  const good = 'text-emerald-700 dark:text-emerald-300'
  const bad = 'text-rose-700 dark:text-rose-300'
  let isGood = change > 0
  if (cell.lowerIsBetter === true) {
    isGood = change < 0
  }
  let toneClass = bad
  if (isGood) {
    toneClass = good
  }

  return (
    <p className="flex flex-wrap items-center gap-x-1 text-xs text-zinc-500 dark:text-zinc-400">
      <span className={cn('inline-flex items-center gap-0.5 font-bold tabular-nums', toneClass)}>
        {change > 0 && <ArrowUpRight size={12} weight="bold" aria-hidden="true" />}
        {change > 0 && <span className="sr-only">Tăng</span>}
        {change < 0 && <ArrowDownRight size={12} weight="bold" aria-hidden="true" />}
        {change < 0 && <span className="sr-only">Giảm</span>}
        {formatPercent(Math.abs(change))}
      </span>
      <span>{baseline}</span>
    </p>
  )
}

function dividerClassOf(index: number): string {
  let dividerClass = 'border-zinc-200/90 dark:border-white/10'
  if (index > 0) {
    dividerClass = cn(dividerClass, 'border-t sm:border-t-0')
  }
  if (index % 2 === 1) {
    dividerClass = cn(dividerClass, 'sm:border-l')
  }
  if (index >= 2) {
    dividerClass = cn(dividerClass, 'sm:border-t xl:border-t-0')
  }
  if (index === 2) {
    dividerClass = cn(dividerClass, 'xl:border-l')
  }
  return dividerClass
}

/**
 * Dải chỉ số chính của kỳ đang xem. Khi có `onSelect`, mỗi ô cũng là nút chọn chỉ số cho
 * biểu đồ bên dưới, nên không cần thêm một hàng tab riêng.
 */
export default function KpiLedger<M extends string>({
  cells,
  label,
  baseline = 'so với kỳ trước',
  selected,
  onSelect,
}: Props<M>) {
  return (
    <section
      aria-label={label}
      className="grid grid-cols-1 overflow-hidden rounded-3xl border border-zinc-200/90 bg-white/95 shadow-sm sm:grid-cols-2 xl:grid-cols-4 dark:border-white/10 dark:bg-[#11182a]"
    >
      {cells.map(function (cell, index) {
        const body = (
          <>
            <span className="text-sm font-semibold text-zinc-600 dark:text-zinc-300">
              {cell.label}
            </span>
            <span className="text-[1.75rem] leading-tight font-semibold tracking-tight text-[#17203a] tabular-nums dark:text-[#e2e8f0]">
              {cell.value}
            </span>
            <ChangeLine cell={cell} baseline={baseline} />
          </>
        )
        const cellClass = 'relative flex flex-col items-start gap-1.5 px-5 py-5 text-left md:px-6'

        if (onSelect === undefined || cell.selectable === false) {
          return (
            <div key={cell.metric} className={cn(cellClass, dividerClassOf(index))}>
              {body}
            </div>
          )
        }

        const isSelected = cell.metric === selected
        return (
          <button
            key={cell.metric}
            type="button"
            aria-pressed={isSelected}
            onClick={function () {
              onSelect(cell.metric)
            }}
            className={cn(
              cellClass,
              'group cursor-pointer transition-colors hover:bg-sky-50/60 dark:hover:bg-white/[0.03]',
              FOCUS_RING_CLASS,
              'focus-visible:ring-inset',
              dividerClassOf(index),
              isSelected && 'bg-sky-50/70 dark:bg-white/[0.04]',
            )}
          >
            {isSelected && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#312e81] via-[#1d4ed8] to-[#38bdf8]"
              />
            )}
            {body}
          </button>
        )
      })}
    </section>
  )
}
