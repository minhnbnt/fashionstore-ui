import { useEffect, useState } from 'react'

import {
  getListAdminBuyerWithdrawalsQueryKey,
  useApproveBuyerWithdrawal,
  useListAdminBuyerWithdrawals,
  useRejectBuyerWithdrawal,
} from '@generated/endpoints/admin-payments/admin-payments'
import { ListAdminBuyerWithdrawalsStatus } from '@generated/model/listAdminBuyerWithdrawalsStatus'
import {
  Bank,
  CheckCircle,
  Copy,
  Lock,
  MagnifyingGlass,
  WarningCircle,
  XCircle,
} from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'

import Modal from '@/components/Modal'
import Pagination from '@/components/search/Pagination'
import EmptyState from '@/components/ui/EmptyState'
import { TableRowsSkeleton } from '@/components/ui/Skeleton'
import StatePanel from '@/components/ui/StatePanel'
import { takeData } from '@/lib/api/apiAdapters'
import { formatDateTime, formatVnd } from '@/lib/format'
import { notify, safeErrorMessage } from '@/lib/notifications'
import {
  badgeToneClass,
  cn,
  dangerButtonClass,
  FOCUS_RING_CLASS,
  iconChipClass,
  INPUT_CLASS,
  LABEL_CLASS,
  PANEL_CLASS,
  primaryButtonClass,
  secondaryButtonClass,
  sectionLabelClass,
  segmentedItemClass,
  segmentedTrackClass,
  successButtonClass,
  TEXTAREA_CLASS,
} from '@/lib/ui/styles'

import type { AdminBuyerWithdrawalResponse } from '@generated/model/adminBuyerWithdrawalResponse'
import type { ListAdminBuyerWithdrawalsParams } from '@generated/model/listAdminBuyerWithdrawalsParams'

const PAGE_SIZE = 15

const SEARCH_DEBOUNCE_MS = 400

type BuyerWithdrawalStatusFilter = 'ALL' | ListAdminBuyerWithdrawalsStatus

const STATUS_FILTERS: { value: BuyerWithdrawalStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: ListAdminBuyerWithdrawalsStatus.REQUESTED, label: 'Chờ duyệt' },
  { value: ListAdminBuyerWithdrawalsStatus.COMPLETED, label: 'Đã chuyển khoản' },
  { value: ListAdminBuyerWithdrawalsStatus.REJECTED, label: 'Đã từ chối' },
  { value: ListAdminBuyerWithdrawalsStatus.CANCELLED, label: 'Đã hủy' },
]

function buyerWithdrawalStatusMeta(status: string | undefined): {
  label: string
  tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral'
} {
  if (status === ListAdminBuyerWithdrawalsStatus.REQUESTED) {
    return { label: 'Chờ duyệt', tone: 'warning' }
  }
  if (status === ListAdminBuyerWithdrawalsStatus.COMPLETED) {
    return { label: 'Đã chuyển khoản', tone: 'success' }
  }
  if (status === ListAdminBuyerWithdrawalsStatus.REJECTED) {
    return { label: 'Đã từ chối', tone: 'danger' }
  }
  if (status === ListAdminBuyerWithdrawalsStatus.CANCELLED) {
    return { label: 'Đã hủy', tone: 'neutral' }
  }
  return { label: status ?? '—', tone: 'neutral' }
}

function badgeClass(tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral'): string {
  return cn(
    'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold',
    badgeToneClass(tone),
  )
}

export default function AdminBuyerWithdrawalsTab() {
  const queryClient = useQueryClient()

  const [statusFilter, setStatusFilter] = useState<BuyerWithdrawalStatusFilter>('ALL')
  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(0)

  // Chỉ gọi API khi admin ngừng gõ, không bắn request theo từng phím.
  useEffect(
    function () {
      const timer = window.setTimeout(function () {
        setSearchQuery(searchInput)
      }, SEARCH_DEBOUNCE_MS)
      return function () {
        window.clearTimeout(timer)
      }
    },
    [searchInput],
  )

  const [approveTarget, setApproveTarget] = useState<AdminBuyerWithdrawalResponse | null>(null)
  const [approveNote, setApproveNote] = useState('')
  const [approveNoteError, setApproveNoteError] = useState<string | null>(null)

  const [rejectTarget, setRejectTarget] = useState<AdminBuyerWithdrawalResponse | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectReasonError, setRejectReasonError] = useState<string | null>(null)

  const params: ListAdminBuyerWithdrawalsParams = {
    page,
    size: PAGE_SIZE,
  }
  if (statusFilter !== 'ALL') {
    params.status = statusFilter
  }
  if (searchQuery.trim() !== '') {
    params.q = searchQuery.trim()
  }

  const withdrawalsQuery = useListAdminBuyerWithdrawals(params)
  const approveMutation = useApproveBuyerWithdrawal()
  const rejectMutation = useRejectBuyerWithdrawal()

  let items: AdminBuyerWithdrawalResponse[] = []
  let total = 0
  if (withdrawalsQuery.data !== undefined && withdrawalsQuery.data.status === 200) {
    const pageData = takeData(withdrawalsQuery.data)
    items = pageData.items ?? []
    total = pageData.total ?? 0
  }

  let totalPages = Math.ceil(total / PAGE_SIZE)
  if (totalPages < 1) {
    totalPages = 1
  }

  // Xử lý xong item cuối của trang cuối làm tổng giảm: nếu trang hiện tại trả
  // về rỗng, lùi về trang hợp lệ cuối cùng thay vì để admin kẹt ở màn "Chưa có
  // yêu cầu rút tiền" không có thanh phân trang để quay lại. Điều chỉnh state
  // ngay trong render (pattern "adjusting state when data changes" của React
  // docs) thay vì useEffect để không tạo render cascade. CHỈ clamp khi key
  // hiện tại đã có dữ liệu: khi vừa chuyển trang data là undefined (không có
  // keepPreviousData) thì giữ nguyên trang đang tải.
  const safePage = Math.min(page, totalPages - 1)
  if (safePage !== page && withdrawalsQuery.data?.status === 200) {
    setPage(safePage)
  }

  async function handleCopyAccountNumber(accountNumber: string | undefined) {
    if (accountNumber === undefined || accountNumber === '') {
      return
    }
    try {
      await navigator.clipboard.writeText(accountNumber)
      notify.success('Đã sao chép số tài khoản')
    } catch {
      notify.error('Không thể sao chép số tài khoản')
    }
  }

  function openApproveModal(wd: AdminBuyerWithdrawalResponse) {
    setApproveTarget(wd)
    setApproveNote('')
    setApproveNoteError(null)
  }

  function closeApproveModal() {
    setApproveTarget(null)
    setApproveNote('')
    setApproveNoteError(null)
  }

  function openRejectModal(wd: AdminBuyerWithdrawalResponse) {
    setRejectTarget(wd)
    setRejectReason('')
    setRejectReasonError(null)
  }

  function closeRejectModal() {
    setRejectTarget(null)
    setRejectReason('')
    setRejectReasonError(null)
  }

  function handleConfirmApprove(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (approveTarget === null || approveTarget.id === undefined) {
      return
    }
    const trimmed = approveNote.trim()
    if (trimmed.length < 5 || trimmed.length > 500) {
      const msg = 'Vui lòng nhập mã giao dịch hoặc ghi chú đối soát từ 5 đến 500 ký tự.'
      setApproveNoteError(msg)
      notify.warning('Ghi chú chưa hợp lệ', msg)
      return
    }

    const targetId = approveTarget.id
    void notify
      .promise(
        approveMutation.mutateAsync({
          id: targetId,
          data: { note: trimmed },
        }),
        {
          loading: 'Đang duyệt lệnh rút tiền...',
          success: 'Đã xác nhận chuyển khoản cho khách hàng',
          error: function (err) {
            return safeErrorMessage(err, 'adminPayments', 'Không thể duyệt lệnh rút tiền.')
          },
        },
        { id: `admin-approve-buyer-wd-${targetId}` },
      )
      .then(function () {
        closeApproveModal()
        void queryClient.invalidateQueries({ queryKey: getListAdminBuyerWithdrawalsQueryKey() })
      })
      .catch(function () {
        // Đã hiển thị toast lỗi qua notify.promise
      })
  }

  function handleConfirmReject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (rejectTarget === null || rejectTarget.id === undefined) {
      return
    }
    const trimmed = rejectReason.trim()
    if (trimmed.length < 5 || trimmed.length > 500) {
      const msg = 'Vui lòng nhập lý do từ chối từ 5 đến 500 ký tự.'
      setRejectReasonError(msg)
      notify.warning('Lý do chưa hợp lệ', msg)
      return
    }

    const targetId = rejectTarget.id
    void notify
      .promise(
        rejectMutation.mutateAsync({
          id: targetId,
          data: { reason: trimmed },
        }),
        {
          loading: 'Đang từ chối lệnh rút tiền...',
          success: 'Đã từ chối lệnh rút và hoàn trả số dư khả dụng cho khách hàng',
          error: function (err) {
            return safeErrorMessage(err, 'adminPayments', 'Không thể từ chối lệnh rút tiền.')
          },
        },
        { id: `admin-reject-buyer-wd-${targetId}` },
      )
      .then(function () {
        closeRejectModal()
        void queryClient.invalidateQueries({ queryKey: getListAdminBuyerWithdrawalsQueryKey() })
      })
      .catch(function () {
        // Đã hiển thị toast lỗi qua notify.promise
      })
  }

  return (
    <section className={PANEL_CLASS}>
      <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-start gap-3">
          <span className={cn(iconChipClass(), 'h-10 w-10 rounded-2xl')}>
            <Bank size={20} weight="bold" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-[#17203a] dark:text-[#e2e8f0]">
              Yêu cầu rút tiền của Khách hàng
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Kiểm tra thông tin tài khoản ngân hàng, duyệt sau khi đã chuyển khoản hoặc từ chối để
              hoàn trả lại ví khả dụng.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="overflow-x-auto">
            <div
              role="tablist"
              aria-label="Lọc trạng thái lệnh rút tiền khách hàng"
              className={cn(segmentedTrackClass(), 'w-max')}
            >
              {STATUS_FILTERS.map(function (opt) {
                const active = statusFilter === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={function () {
                      setStatusFilter(opt.value)
                      setPage(0)
                    }}
                    className={segmentedItemClass(active)}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="relative min-w-[240px] flex-1 sm:flex-initial">
            <MagnifyingGlass
              size={16}
              weight="bold"
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-zinc-400"
            />
            <input
              type="search"
              aria-label="Tìm kiếm yêu cầu rút tiền khách hàng"
              value={searchInput}
              onChange={function (event) {
                setSearchInput(event.target.value)
                setPage(0)
              }}
              placeholder="Email, tên, STK, chủ TK, ngân hàng..."
              className={cn(INPUT_CLASS, 'py-2 pr-4 pl-9 text-xs')}
            />
          </div>
        </div>
      </div>

      {withdrawalsQuery.isLoading && <TableRowsSkeleton rows={5} columns={7} />}

      {withdrawalsQuery.isError && (
        <StatePanel
          title="Không thể tải danh sách lệnh rút tiền khách hàng"
          description={safeErrorMessage(
            withdrawalsQuery.error,
            'adminPayments',
            'Đã xảy ra lỗi khi tải danh sách yêu cầu rút tiền của khách hàng.',
          )}
          action={
            <button
              type="button"
              onClick={function () {
                void withdrawalsQuery.refetch()
              }}
              className={cn(
                primaryButtonClass(),
                'mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-bold',
              )}
            >
              <span>Thử lại</span>
            </button>
          }
        />
      )}

      {withdrawalsQuery.isLoading === false &&
        withdrawalsQuery.isError === false &&
        items.length === 0 && (
          <EmptyState
            icon={<Bank size={26} weight="bold" />}
            title="Chưa có yêu cầu rút tiền"
            description="Các lệnh rút tiền từ ví khả dụng của khách hàng khớp bộ lọc sẽ hiển thị tại đây."
          />
        )}

      {withdrawalsQuery.isLoading === false &&
        withdrawalsQuery.isError === false &&
        items.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200/80 dark:border-white/10">
                    <th className={cn(sectionLabelClass(), 'pr-4 pb-3')}>Khách hàng</th>
                    <th className={cn(sectionLabelClass(), 'pr-4 pb-3')}>Số tiền rút</th>
                    <th className={cn(sectionLabelClass(), 'pr-4 pb-3')}>Ngân hàng</th>
                    <th className={cn(sectionLabelClass(), 'pr-4 pb-3')}>STK &amp; Chủ TK</th>
                    <th className={cn(sectionLabelClass(), 'pr-4 pb-3')}>Thời gian tạo</th>
                    <th className={cn(sectionLabelClass(), 'pr-4 pb-3')}>
                      Trạng thái &amp; Ghi chú/Lý do
                    </th>
                    <th className={cn(sectionLabelClass(), 'pb-3 text-right')}>Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-white/10">
                  {items.map(function (wd, idx) {
                    const rowKey = wd.id ?? `bwd-${idx}`
                    const statusMeta = buyerWithdrawalStatusMeta(wd.status)
                    const isLocked = wd.buyerStatus === 'LOCKED'
                    const hasAccountNumber = wd.bankAccount !== undefined && wd.bankAccount !== ''

                    return (
                      <tr
                        key={rowKey}
                        className="transition hover:bg-sky-50/50 dark:hover:bg-white/5"
                      >
                        <td className="py-3.5 pr-4 align-top">
                          <div className="flex flex-col items-start gap-1">
                            <p className="text-xs font-bold text-[#17203a] dark:text-[#e2e8f0]">
                              {wd.buyerName ?? '—'}
                            </p>
                            {wd.buyerEmail !== undefined && wd.buyerEmail !== '' && (
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                {wd.buyerEmail}
                              </p>
                            )}
                            {isLocked && (
                              <span
                                className={cn(
                                  badgeClass('danger'),
                                  'gap-1 bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
                                )}
                              >
                                <Lock size={12} weight="bold" />
                                <span>Tài khoản bị khóa</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 pr-4 align-top font-extrabold whitespace-nowrap text-[#17203a] tabular-nums dark:text-[#e2e8f0]">
                          {formatVnd(wd.amount ?? 0)}
                        </td>
                        <td className="py-3.5 pr-4 align-top text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                          <p>{wd.bankName ?? '—'}</p>
                          {wd.bankCode !== undefined && wd.bankCode !== '' && (
                            <p className="mt-0.5 text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                              {wd.bankCode}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 align-top text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#17203a] tabular-nums dark:text-[#e2e8f0]">
                              {wd.bankAccount ?? '—'}
                            </span>
                            {hasAccountNumber && (
                              <button
                                type="button"
                                aria-label="Sao chép STK"
                                onClick={function () {
                                  void handleCopyAccountNumber(wd.bankAccount)
                                }}
                                className={cn(
                                  'inline-flex cursor-pointer items-center gap-1 rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-zinc-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 dark:border-white/15 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15',
                                  FOCUS_RING_CLASS,
                                )}
                              >
                                <Copy size={12} weight="bold" />
                                <span>Sao chép STK</span>
                              </button>
                            )}
                          </div>
                          <p className="mt-0.5 font-medium text-zinc-600 dark:text-zinc-300">
                            {wd.bankHolder ?? '—'}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4 align-top text-xs whitespace-nowrap text-zinc-600 tabular-nums dark:text-zinc-300">
                          <p>{formatDateTime(wd.createdAt)}</p>
                          {wd.processedAt !== undefined && wd.processedAt !== '' && (
                            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                              Xử lý: {formatDateTime(wd.processedAt)}
                            </p>
                          )}
                        </td>
                        <td className="max-w-xs py-3.5 pr-4 align-top">
                          <div className="space-y-1">
                            <span className={badgeClass(statusMeta.tone)}>{statusMeta.label}</span>
                            {wd.adminNote !== undefined && wd.adminNote !== '' && (
                              <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                                Ghi chú: {wd.adminNote}
                              </p>
                            )}
                            {wd.rejectReason !== undefined && wd.rejectReason !== '' && (
                              <p className="text-[11px] text-rose-700 dark:text-rose-300">
                                Lý do từ chối: {wd.rejectReason}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 text-right align-top whitespace-nowrap">
                          {wd.status === ListAdminBuyerWithdrawalsStatus.REQUESTED && (
                            <div className="inline-flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={approveMutation.isPending || rejectMutation.isPending}
                                onClick={function () {
                                  openApproveModal(wd)
                                }}
                                className={cn(successButtonClass(), 'px-3.5 py-1.5 text-xs')}
                              >
                                <CheckCircle size={15} weight="bold" />
                                <span>Duyệt đã chuyển khoản</span>
                              </button>
                              <button
                                type="button"
                                disabled={approveMutation.isPending || rejectMutation.isPending}
                                onClick={function () {
                                  openRejectModal(wd)
                                }}
                                className={cn(dangerButtonClass(), 'px-3.5 py-1.5 text-xs')}
                              >
                                <XCircle size={15} weight="bold" />
                                <span>Từ chối</span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-5 border-t border-zinc-200/80 pt-4 dark:border-white/10">
              <p className="text-xs font-medium text-zinc-500 tabular-nums dark:text-zinc-400">
                Tổng {total.toLocaleString('vi-VN')} yêu cầu · Trang {page + 1} / {totalPages}
              </p>
              <Pagination
                page={page}
                totalPages={totalPages}
                onPage={function (nextPage) {
                  setPage(nextPage)
                }}
              />
            </div>
          </>
        )}

      {/* Modal duyệt đã chuyển khoản */}
      {approveTarget !== null && (
        <Modal
          title="Xác nhận đã chuyển khoản cho khách"
          onClose={closeApproveModal}
          closeOnBackdrop={approveMutation.isPending === false}
        >
          <form onSubmit={handleConfirmApprove} className="mt-4 space-y-4">
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 text-xs dark:border-emerald-500/25 dark:bg-emerald-500/10">
              <p className="font-bold text-emerald-900 dark:text-emerald-200">
                Khách hàng: {approveTarget.buyerName ?? approveTarget.buyerEmail ?? '—'}
              </p>
              <p className="mt-1 font-extrabold text-emerald-800 tabular-nums dark:text-emerald-300">
                Số tiền chuyển: {formatVnd(approveTarget.amount ?? 0)}
              </p>
              <p className="mt-1 text-emerald-800/90 dark:text-emerald-300/90">
                {approveTarget.bankName ?? '—'} ·{' '}
                <span className="font-mono font-bold">{approveTarget.bankAccount ?? '—'}</span> ·{' '}
                {approveTarget.bankHolder ?? '—'}
              </p>
            </div>

            <div>
              <label htmlFor="approve-buyer-wd-note-input" className={LABEL_CLASS}>
                Ghi chú đối soát chuyển khoản
              </label>
              <textarea
                id="approve-buyer-wd-note-input"
                rows={3}
                maxLength={500}
                value={approveNote}
                onChange={function (event) {
                  setApproveNote(event.target.value)
                  if (approveNoteError !== null) {
                    setApproveNoteError(null)
                  }
                }}
                placeholder="Nhập mã giao dịch ngân hàng hoặc ghi chú đối soát (5–500 ký tự)..."
                className={TEXTAREA_CLASS}
              />
              {approveNoteError !== null && (
                <p
                  role="alert"
                  className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  {approveNoteError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={closeApproveModal}
                disabled={approveMutation.isPending}
                className={secondaryButtonClass()}
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={approveMutation.isPending}
                className={cn(successButtonClass(), 'px-5 py-2 text-sm')}
              >
                <CheckCircle size={16} weight="bold" />
                <span>Xác nhận đã chuyển khoản</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal từ chối lệnh rút tiền */}
      {rejectTarget !== null && (
        <Modal
          title="Từ chối lệnh rút tiền khách hàng"
          onClose={closeRejectModal}
          closeOnBackdrop={rejectMutation.isPending === false}
        >
          <form onSubmit={handleConfirmReject} className="mt-4 space-y-4">
            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs dark:border-amber-500/25 dark:bg-amber-500/10">
              <p className="font-bold text-amber-900 dark:text-amber-200">
                Khách hàng: {rejectTarget.buyerName ?? rejectTarget.buyerEmail ?? '—'}
              </p>
              <p className="mt-1 font-extrabold text-amber-800 tabular-nums dark:text-amber-300">
                Số tiền rút: {formatVnd(rejectTarget.amount ?? 0)}
              </p>
              <p className="mt-2 flex items-start gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
                <WarningCircle size={15} weight="bold" className="mt-0.5 shrink-0" />
                <span>Số tiền sẽ được hoàn trả lại vào ví khả dụng của khách hàng.</span>
              </p>
            </div>

            <div>
              <label htmlFor="reject-buyer-wd-reason-input" className={LABEL_CLASS}>
                Lý do từ chối
              </label>
              <textarea
                id="reject-buyer-wd-reason-input"
                rows={3}
                maxLength={500}
                value={rejectReason}
                onChange={function (event) {
                  setRejectReason(event.target.value)
                  if (rejectReasonError !== null) {
                    setRejectReasonError(null)
                  }
                }}
                placeholder="Nhập lý do từ chối lệnh rút tiền (5–500 ký tự)..."
                className={TEXTAREA_CLASS}
              />
              {rejectReasonError !== null && (
                <p
                  role="alert"
                  className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  {rejectReasonError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={closeRejectModal}
                disabled={rejectMutation.isPending}
                className={secondaryButtonClass()}
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={rejectMutation.isPending}
                className={cn(dangerButtonClass(), 'px-5 py-2 text-sm')}
              >
                <XCircle size={16} weight="bold" />
                <span>Xác nhận từ chối</span>
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}
