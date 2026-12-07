import { useState } from 'react'

import {
  getGetAdminVoucherStatsQueryKey,
  getListAdminVouchersQueryKey,
  useDeleteAdminVoucher,
  useGetAdminVoucherStats,
  useListAdminVouchers,
  useToggleAdminVoucherActive,
} from '@generated/endpoints/admin-vouchers/admin-vouchers'
import { MagnifyingGlass, PencilSimple, Plus, Power, Trash } from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'

import AdminShell from '@/components/admin/AdminShell'
import AdminVoucherFormDialog from '@/components/admin/dialogs/AdminVoucherFormDialog'
import Pagination from '@/components/search/Pagination'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import EmptyState from '@/components/ui/EmptyState'
import { TableRowsSkeleton } from '@/components/ui/Skeleton'
import {
  formatAdminVoucherDiscount,
  formatAdminVoucherUsage,
  isCoreLocked,
} from '@/lib/admin/adminVoucher'
import { hookErrorMessage, takeData } from '@/lib/api/apiAdapters'
import { formatDateTime } from '@/lib/format'
import { notify } from '@/lib/notifications'
import {
  badgeToneClass,
  cn,
  FOCUS_RING_CLASS,
  INPUT_CLASS,
  PANEL_CLASS,
  primaryButtonClass,
  secondaryButtonClass,
  segmentedItemClass,
  segmentedTrackClass,
} from '@/lib/ui/styles'

import type { AdminVoucherResponse } from '@generated/model/adminVoucherResponse'

const PAGE_SIZE = 20

const STATUS_TABS = [
  { value: '', label: 'Tất cả' },
  { value: 'ONGOING', label: 'Đang diễn ra' },
  { value: 'UPCOMING', label: 'Sắp diễn ra' },
  { value: 'PAUSED', label: 'Tạm dừng' },
  { value: 'DEPLETED', label: 'Hết lượt' },
  { value: 'EXPIRED', label: 'Hết hạn' },
]

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

function statusBadge(status: string | undefined): { label: string; tone: Tone } {
  if (status === 'ONGOING') {
    return { label: 'Đang diễn ra', tone: 'success' }
  }
  if (status === 'UPCOMING') {
    return { label: 'Sắp diễn ra', tone: 'info' }
  }
  if (status === 'PAUSED') {
    return { label: 'Tạm dừng', tone: 'warning' }
  }
  if (status === 'DEPLETED') {
    return { label: 'Hết lượt', tone: 'danger' }
  }
  return { label: 'Hết hạn', tone: 'neutral' }
}

function StatCard({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className={cn(PANEL_CLASS, 'p-4')}>
      <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">{label}</p>
      <p className="mt-1 text-2xl font-extrabold text-[#17203a] tabular-nums dark:text-[#e2e8f0]">
        {(value ?? 0).toLocaleString('vi-VN')}
      </p>
    </div>
  )
}

export default function AdminVouchers() {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<AdminVoucherResponse | null>(null)
  const [deleting, setDeleting] = useState<AdminVoucherResponse | null>(null)

  const params: { status?: string; q?: string; page: number; size: number } = {
    page,
    size: PAGE_SIZE,
  }
  if (status !== '') {
    params.status = status
  }
  if (query !== '') {
    params.q = query
  }

  const listQuery = useListAdminVouchers(params, {
    query: { placeholderData: (previous) => previous },
  })
  const statsQuery = useGetAdminVoucherStats()
  const toggle = useToggleAdminVoucherActive()
  const remove = useDeleteAdminVoucher()

  function refresh(message: string) {
    notify.success(message)
    void queryClient.invalidateQueries({ queryKey: getListAdminVouchersQueryKey() })
    void queryClient.invalidateQueries({ queryKey: getGetAdminVoucherStatsQueryKey() })
  }

  function openCreate() {
    setEditing(null)
    setDialogOpen(true)
  }

  function openEdit(voucher: AdminVoucherResponse) {
    setEditing(voucher)
    setDialogOpen(true)
  }

  function closeDialog() {
    setDialogOpen(false)
    setEditing(null)
  }

  function handleDone(message: string) {
    closeDialog()
    refresh(message)
  }

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setQuery(searchInput.trim())
    setPage(0)
  }

  function handleToggle(voucher: AdminVoucherResponse) {
    if (voucher.id === undefined) {
      return
    }
    const next = voucher.active !== true
    toggle.mutate(
      { id: voucher.id, data: { active: next } },
      {
        onSuccess: () => {
          if (next) {
            refresh('Đã bật mã giảm giá.')
            return
          }
          refresh('Đã tạm dừng mã giảm giá.')
        },
        onError: (err) => notify.fromError(err, 'adminVoucher'),
      },
    )
  }

  function handleDelete() {
    if (deleting === null || deleting.id === undefined) {
      return
    }
    remove.mutate(
      { id: deleting.id },
      {
        onSuccess: () => {
          setDeleting(null)
          refresh('Đã xóa mã giảm giá.')
        },
        onError: (err) => {
          setDeleting(null)
          notify.fromError(err, 'adminVoucher')
        },
      },
    )
  }

  let stats
  if (statsQuery.isSuccess) {
    stats = takeData(statsQuery.data)
  }

  const actionClass = cn(
    'inline-flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50',
    FOCUS_RING_CLASS,
  )

  let body: React.ReactNode = <TableRowsSkeleton rows={5} columns={6} />
  let totalPages = 1
  if (listQuery.isError) {
    body = (
      <p
        role="alert"
        className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
      >
        {hookErrorMessage('adminVoucher', listQuery.error)}
      </p>
    )
  }
  if (listQuery.isSuccess) {
    const data = takeData(listQuery.data)
    const items = data.items ?? []
    totalPages = Math.max(1, Math.ceil((data.total ?? 0) / PAGE_SIZE))
    body = <EmptyState title="Chưa có mã giảm giá nào" description="Tạo mã mới để bắt đầu." />
    if (items.length > 0) {
      body = (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-left text-sm">
            <thead>
              <tr className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                <th className="py-2 pr-3">Mã</th>
                <th className="py-2 pr-3">Tên</th>
                <th className="py-2 pr-3">Mức giảm</th>
                <th className="py-2 pr-3">Lượt dùng</th>
                <th className="py-2 pr-3">Thời gian</th>
                <th className="py-2 pr-3">Trạng thái</th>
                <th className="py-2 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {items.map(function (voucher) {
                const badge = statusBadge(voucher.status)
                const code = voucher.code ?? ''
                return (
                  <tr
                    key={voucher.id}
                    className="border-t border-zinc-200/70 align-top dark:border-white/10"
                  >
                    <td className="py-3 pr-3 font-mono font-bold">{code}</td>
                    <td className="py-3 pr-3">{voucher.name}</td>
                    <td className="py-3 pr-3">{formatAdminVoucherDiscount(voucher)}</td>
                    <td className="py-3 pr-3 tabular-nums">
                      {formatAdminVoucherUsage(voucher.usedCount ?? 0, voucher.usageLimit)}
                    </td>
                    <td className="py-3 pr-3 text-xs text-zinc-500 dark:text-zinc-400">
                      {formatDateTime(voucher.startsAt)} – {formatDateTime(voucher.endsAt)}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-0.5 text-xs font-bold',
                          badgeToneClass(badge.tone),
                        )}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggle(voucher)}
                          disabled={toggle.isPending}
                          aria-label={`Bật/tắt ${code}`}
                          className={cn(
                            actionClass,
                            'border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10',
                          )}
                        >
                          <Power size={14} weight="bold" />
                          {voucher.active === true && 'Tắt'}
                          {voucher.active !== true && 'Bật'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(voucher)}
                          aria-label={`Sửa ${code}`}
                          className={cn(
                            actionClass,
                            'border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10',
                          )}
                        >
                          <PencilSimple size={14} weight="bold" />
                          Sửa
                        </button>
                        {isCoreLocked(voucher) === false && (
                          <button
                            type="button"
                            onClick={() => setDeleting(voucher)}
                            aria-label={`Xóa ${code}`}
                            className={cn(
                              actionClass,
                              'border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/15',
                            )}
                          >
                            <Trash size={14} weight="bold" />
                            Xóa
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )
    }
  }

  return (
    <AdminShell
      title="Mã giảm giá"
      description="Quản lý mã giảm giá toàn sàn, do sàn tài trợ và áp dụng cho đơn của mọi shop."
    >
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Đang diễn ra" value={stats?.ongoing} />
        <StatCard label="Sắp diễn ra" value={stats?.upcoming} />
        <StatCard label="Tạm dừng" value={stats?.paused} />
        <StatCard label="Hết lượt" value={stats?.depleted} />
        <StatCard label="Hết hạn" value={stats?.expired} />
        <StatCard label="Tổng lượt dùng" value={stats?.totalUsed} />
      </div>

      <section className={PANEL_CLASS}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div
            className={cn(segmentedTrackClass(), 'w-fit flex-wrap')}
            role="tablist"
            aria-label="Lọc theo trạng thái"
          >
            {STATUS_TABS.map(function (tab) {
              const selected = tab.value === status
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setStatus(tab.value)
                    setPage(0)
                  }}
                  className={cn(segmentedItemClass(selected), 'cursor-pointer')}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleSearch} className="flex items-center gap-2">
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Tìm theo mã hoặc tên"
                aria-label="Tìm mã giảm giá"
                className={cn(INPUT_CLASS, 'w-56 py-2')}
              />
              <button type="submit" className={cn(secondaryButtonClass(), 'px-3 py-2 text-xs')}>
                <MagnifyingGlass size={14} weight="bold" />
                Tìm
              </button>
            </form>
            <button
              type="button"
              onClick={openCreate}
              className={cn(
                primaryButtonClass(),
                'flex items-center gap-2 rounded-full px-5 py-2 text-sm font-bold',
              )}
            >
              <Plus size={16} weight="bold" />
              Tạo mã giảm giá
            </button>
          </div>
        </div>
        {body}
        {listQuery.isSuccess && totalPages > 1 && (
          <div className="mt-4">
            <Pagination page={page} totalPages={totalPages} onPage={setPage} />
          </div>
        )}
      </section>

      {dialogOpen && (
        <AdminVoucherFormDialog voucher={editing} onClose={closeDialog} onDone={handleDone} />
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Xóa mã giảm giá"
        description={`Xóa mã ${deleting?.code ?? ''}? Hành động này không thể hoàn tác.`}
        confirmLabel="Xóa"
        variant="danger"
        isPending={remove.isPending}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </AdminShell>
  )
}
