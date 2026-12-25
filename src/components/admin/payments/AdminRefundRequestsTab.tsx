import { useEffect, useState } from 'react'

import {
  getListPaymentTransactionsQueryKey,
  getListRefundRequestsQueryKey,
  useApproveRefundRequest,
  useListRefundRequests,
  useRejectRefundRequest,
} from '@generated/endpoints/admin-payments/admin-payments'
import { ListRefundRequestsSourceType } from '@generated/model/listRefundRequestsSourceType'
import { ListRefundRequestsStatus } from '@generated/model/listRefundRequestsStatus'
import { CheckCircle, MagnifyingGlass, Wallet, XCircle } from '@phosphor-icons/react'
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

import type { ListRefundRequestsParams } from '@generated/model/listRefundRequestsParams'
import type { RefundRequestResponse } from '@generated/model/refundRequestResponse'

const PAGE_SIZE = 15

const SEARCH_DEBOUNCE_MS = 400

type RefundStatusFilter = 'ALL' | ListRefundRequestsStatus

const REFUND_STATUS_FILTERS: { value: RefundStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: ListRefundRequestsStatus.PENDING, label: 'Chờ duyệt' },
  { value: ListRefundRequestsStatus.CREDITED_TO_WALLET, label: 'Đã hoàn về ví' },
  { value: ListRefundRequestsStatus.REJECTED, label: 'Đã từ chối' },
  { value: ListRefundRequestsStatus.CANCELLED, label: 'Đã hủy' },
]

type RefundSourceFilter = 'ALL' | ListRefundRequestsSourceType

const REFUND_SOURCE_FILTERS: { value: RefundSourceFilter; label: string }[] = [
  { value: 'ALL', label: 'Tất cả nguồn' },
  { value: ListRefundRequestsSourceType.ORDER_CANCEL, label: 'Hủy đơn' },
  { value: ListRefundRequestsSourceType.RETURN_VIETQR, label: 'Trả hàng VietQR' },
  { value: ListRefundRequestsSourceType.RETURN_COD, label: 'Trả hàng COD' },
  { value: ListRefundRequestsSourceType.OVERPAYMENT, label: 'Chuyển dư' },
  { value: ListRefundRequestsSourceType.UNDERPAYMENT, label: 'Chuyển thiếu' },
]

function refundRequestStatusMeta(status: string | undefined): {
  label: string
  tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral'
} {
  if (status === ListRefundRequestsStatus.PENDING) {
    return { label: 'Chờ duyệt', tone: 'warning' }
  }
  if (status === ListRefundRequestsStatus.CREDITED_TO_WALLET) {
    return { label: 'Đã hoàn về ví', tone: 'success' }
  }
  if (status === ListRefundRequestsStatus.REJECTED) {
    return { label: 'Đã từ chối', tone: 'danger' }
  }
  if (status === ListRefundRequestsStatus.CANCELLED) {
    return { label: 'Đã hủy', tone: 'neutral' }
  }
  return { label: status ?? '—', tone: 'neutral' }
}

function sourceTypeMeta(sourceType: string | undefined): {
  label: string
  className: string
} {
  const base = 'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold'
  if (sourceType === ListRefundRequestsSourceType.RETURN_COD) {
    return {
      label: 'Trả hàng COD',
      className: cn(
        base,
        'border border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300',
      ),
    }
  }
  if (sourceType === ListRefundRequestsSourceType.RETURN_VIETQR) {
    return {
      label: 'Trả hàng VietQR',
      className: cn(base, badgeToneClass('info')),
    }
  }
  if (sourceType === ListRefundRequestsSourceType.ORDER_CANCEL) {
    return {
      label: 'Hủy đơn',
      className: cn(base, badgeToneClass('neutral')),
    }
  }
  if (sourceType === ListRefundRequestsSourceType.OVERPAYMENT) {
    return {
      label: 'Chuyển dư',
      className: cn(base, badgeToneClass('success')),
    }
  }
  if (sourceType === ListRefundRequestsSourceType.UNDERPAYMENT) {
    return {
      label: 'Chuyển thiếu',
      className: cn(base, badgeToneClass('warning')),
    }
  }
  return {
    label: sourceType ?? '—',
    className: cn(base, badgeToneClass('neutral')),
  }
}

function badgeClass(tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral'): string {
  return cn(
    'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold',
    badgeToneClass(tone),
  )
}

export default function AdminRefundRequestsTab() {
  const queryClient = useQueryClient()

  const [statusFilter, setStatusFilter] = useState<RefundStatusFilter>('ALL')
  const [sourceFilter, setSourceFilter] = useState<RefundSourceFilter>('ALL')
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

  const [approveTarget, setApproveTarget] = useState<RefundRequestResponse | null>(null)
  const [approveNote, setApproveNote] = useState('')
  const [approveNoteError, setApproveNoteError] = useState<string | null>(null)

  const [rejectTarget, setRejectTarget] = useState<RefundRequestResponse | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectReasonError, setRejectReasonError] = useState<string | null>(null)

  const params: ListRefundRequestsParams = {
    page,
    size: PAGE_SIZE,
  }
  if (statusFilter !== 'ALL') {
    params.status = statusFilter
  }
  if (sourceFilter !== 'ALL') {
    params.sourceType = sourceFilter
  }
  if (searchQuery.trim() !== '') {
    params.q = searchQuery.trim()
  }

  const refundRequestsQuery = useListRefundRequests(params)
  const approveMutation = useApproveRefundRequest()
  const rejectMutation = useRejectRefundRequest()

  let items: RefundRequestResponse[] = []
  let total = 0
  if (refundRequestsQuery.data !== undefined && refundRequestsQuery.data.status === 200) {
    const pageData = takeData(refundRequestsQuery.data)
    items = pageData.items ?? []
    total = pageData.total ?? 0
  }

  let totalPages = Math.ceil(total / PAGE_SIZE)
  if (totalPages < 1) {
    totalPages = 1
  }

  // Xử lý xong item cuối của trang cuối làm tổng giảm: nếu trang hiện tại vượt
  // tổng số trang mới, tự lùi về trang hợp lệ cuối cùng thay vì để admin kẹt ở
  // màn "Chưa có yêu cầu hoàn tiền" không có thanh phân trang để quay lại.
  // Điều chỉnh state ngay trong render (pattern "adjusting state when data
  // changes" của React docs) thay vì useEffect để không tạo render cascade.
  // CHỈ clamp khi key hiện tại đã có dữ liệu: generated hooks không dùng
  // keepPreviousData nên khi vừa chuyển trang data là undefined — lúc đó phải
  // giữ nguyên trang đang tải, không được bật ngược về trang 0.
  const safePage = Math.min(page, totalPages - 1)
  if (safePage !== page && refundRequestsQuery.data?.status === 200) {
    setPage(safePage)
  }

  function openApproveModal(req: RefundRequestResponse) {
    setApproveTarget(req)
    setApproveNote('')
    setApproveNoteError(null)
  }

  function closeApproveModal() {
    setApproveTarget(null)
    setApproveNote('')
    setApproveNoteError(null)
  }

  function openRejectModal(req: RefundRequestResponse) {
    setRejectTarget(req)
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
      const msg = 'Vui lòng nhập ghi chú đối soát hoàn tiền từ 5 đến 500 ký tự.'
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
          loading: 'Đang duyệt hoàn tiền vào ví...',
          success: 'Đã duyệt hoàn tiền vào ví khách hàng',
          error: function (err) {
            return safeErrorMessage(err, 'adminPayments', 'Không thể duyệt hoàn tiền về ví.')
          },
        },
        { id: `admin-approve-refund-${targetId}` },
      )
      .then(function () {
        closeApproveModal()
        void queryClient.invalidateQueries({ queryKey: getListRefundRequestsQueryKey() })
        void queryClient.invalidateQueries({ queryKey: getListPaymentTransactionsQueryKey() })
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
          loading: 'Đang từ chối yêu cầu hoàn tiền...',
          success: 'Đã từ chối yêu cầu hoàn tiền',
          error: function (err) {
            return safeErrorMessage(err, 'adminPayments', 'Không thể từ chối yêu cầu hoàn tiền.')
          },
        },
        { id: `admin-reject-refund-${targetId}` },
      )
      .then(function () {
        closeRejectModal()
        void queryClient.invalidateQueries({ queryKey: getListRefundRequestsQueryKey() })
        void queryClient.invalidateQueries({ queryKey: getListPaymentTransactionsQueryKey() })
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
            <Wallet size={20} weight="bold" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-[#17203a] dark:text-[#e2e8f0]">
              Hàng đợi hoàn tiền về ví khách hàng
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Duyệt cộng tiền vào ví người mua cho đơn hủy, trả hàng (COD / VietQR), chuyển dư hoặc
              chuyển thiếu.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="overflow-x-auto">
            <div
              role="tablist"
              aria-label="Lọc trạng thái yêu cầu hoàn tiền"
              className={cn(segmentedTrackClass(), 'w-max')}
            >
              {REFUND_STATUS_FILTERS.map(function (opt) {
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

          <select
            aria-label="Lọc theo nguồn hoàn tiền"
            value={sourceFilter}
            onChange={function (event) {
              setSourceFilter(event.target.value as RefundSourceFilter)
              setPage(0)
            }}
            className={cn(
              INPUT_CLASS,
              'w-auto min-w-[170px] cursor-pointer py-2 pr-8 text-xs font-semibold',
            )}
          >
            {REFUND_SOURCE_FILTERS.map(function (opt) {
              return (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              )
            })}
          </select>

          <div className="relative min-w-[230px] flex-1 sm:flex-initial">
            <MagnifyingGlass
              size={16}
              weight="bold"
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-zinc-400"
            />
            <input
              type="search"
              aria-label="Tìm kiếm yêu cầu hoàn tiền"
              value={searchInput}
              onChange={function (event) {
                setSearchInput(event.target.value)
                setPage(0)
              }}
              placeholder="Mã đơn, mã GD, email, tên, lý do..."
              className={cn(INPUT_CLASS, 'py-2 pr-4 pl-9 text-xs')}
            />
          </div>
        </div>
      </div>

      {refundRequestsQuery.isLoading && <TableRowsSkeleton rows={5} columns={8} />}

      {refundRequestsQuery.isError && (
        <StatePanel
          title="Không thể tải hàng đợi hoàn tiền"
          description={safeErrorMessage(
            refundRequestsQuery.error,
            'adminPayments',
            'Đã xảy ra lỗi khi tải danh sách yêu cầu hoàn tiền về ví.',
          )}
          action={
            <button
              type="button"
              onClick={function () {
                void refundRequestsQuery.refetch()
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

      {refundRequestsQuery.isLoading === false &&
        refundRequestsQuery.isError === false &&
        items.length === 0 && (
          <EmptyState
            icon={<Wallet size={26} weight="bold" />}
            title="Chưa có yêu cầu hoàn tiền"
            description="Các yêu cầu hoàn tiền về ví khớp bộ lọc sẽ hiển thị tại đây."
          />
        )}

      {refundRequestsQuery.isLoading === false &&
        refundRequestsQuery.isError === false &&
        items.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200/80 dark:border-white/10">
                    <th className={cn(sectionLabelClass(), 'pr-4 pb-3')}>Mã đơn / Mã GD</th>
                    <th className={cn(sectionLabelClass(), 'pr-4 pb-3')}>Nguồn</th>
                    <th className={cn(sectionLabelClass(), 'pr-4 pb-3')}>Khách hàng</th>
                    <th className={cn(sectionLabelClass(), 'pr-4 pb-3')}>Số tiền</th>
                    <th className={cn(sectionLabelClass(), 'pr-4 pb-3')}>Lý do</th>
                    <th className={cn(sectionLabelClass(), 'pr-4 pb-3')}>Trạng thái</th>
                    <th className={cn(sectionLabelClass(), 'pr-4 pb-3')}>Thời gian</th>
                    <th className={cn(sectionLabelClass(), 'pb-3 text-right')}>Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-white/10">
                  {items.map(function (req, idx) {
                    const rowKey = req.id ?? `${req.orderCode ?? 'rr'}-${idx}`
                    const statusMeta = refundRequestStatusMeta(req.status)
                    const sourceMeta = sourceTypeMeta(req.sourceType)
                    const hasOrderCode = req.orderCode !== undefined && req.orderCode !== ''
                    const hasTxnRef = req.txnRef !== undefined && req.txnRef !== ''

                    return (
                      <tr
                        key={rowKey}
                        className="transition hover:bg-sky-50/50 dark:hover:bg-white/5"
                      >
                        <td className="py-3.5 pr-4 align-top">
                          {hasOrderCode && (
                            <p className="font-mono text-xs font-bold text-[#17203a] dark:text-[#e2e8f0]">
                              #{req.orderCode}
                            </p>
                          )}
                          {hasTxnRef && (
                            <p className="mt-0.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                              {req.txnRef}
                            </p>
                          )}
                          {hasOrderCode === false && hasTxnRef === false && (
                            <span className="text-xs text-zinc-400">—</span>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 align-top whitespace-nowrap">
                          <span className={sourceMeta.className}>{sourceMeta.label}</span>
                        </td>
                        <td className="py-3.5 pr-4 align-top">
                          <p className="text-xs font-bold text-[#17203a] dark:text-[#e2e8f0]">
                            {req.buyerName ?? '—'}
                          </p>
                          {req.buyerEmail !== undefined && req.buyerEmail !== '' && (
                            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                              {req.buyerEmail}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 align-top font-extrabold whitespace-nowrap text-[#17203a] tabular-nums dark:text-[#e2e8f0]">
                          {formatVnd(req.amount ?? 0)}
                        </td>
                        <td className="max-w-xs py-3.5 pr-4 align-top text-xs text-zinc-700 dark:text-zinc-300">
                          {req.reason ?? '—'}
                        </td>
                        <td className="max-w-xs py-3.5 pr-4 align-top">
                          <div className="space-y-1">
                            <span className={badgeClass(statusMeta.tone)}>{statusMeta.label}</span>
                            {req.adminNote !== undefined && req.adminNote !== '' && (
                              <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                                Ghi chú: {req.adminNote}
                              </p>
                            )}
                            {req.rejectReason !== undefined && req.rejectReason !== '' && (
                              <p className="text-[11px] text-rose-700 dark:text-rose-300">
                                Lý do từ chối: {req.rejectReason}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 pr-4 align-top text-xs whitespace-nowrap text-zinc-600 tabular-nums dark:text-zinc-300">
                          <p>{formatDateTime(req.createdAt)}</p>
                          {req.processedAt !== undefined && req.processedAt !== '' && (
                            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                              Xử lý: {formatDateTime(req.processedAt)}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 text-right align-top whitespace-nowrap">
                          {req.status === ListRefundRequestsStatus.PENDING && (
                            <div className="inline-flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={approveMutation.isPending || rejectMutation.isPending}
                                onClick={function () {
                                  openApproveModal(req)
                                }}
                                className={cn(successButtonClass(), 'px-3.5 py-1.5 text-xs')}
                              >
                                <CheckCircle size={15} weight="bold" />
                                <span>Duyệt hoàn về ví</span>
                              </button>
                              <button
                                type="button"
                                disabled={approveMutation.isPending || rejectMutation.isPending}
                                onClick={function () {
                                  openRejectModal(req)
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
                Tổng {total.toLocaleString('vi-VN')} yêu cầu hoàn tiền · Trang {page + 1} /{' '}
                {totalPages}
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

      {/* Modal duyệt hoàn tiền về ví */}
      {approveTarget !== null && (
        <Modal
          title="Duyệt hoàn tiền về ví khách hàng"
          onClose={closeApproveModal}
          closeOnBackdrop={approveMutation.isPending === false}
        >
          <form onSubmit={handleConfirmApprove} className="mt-4 space-y-4">
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 text-xs dark:border-emerald-500/25 dark:bg-emerald-500/10">
              <p className="font-bold text-emerald-900 dark:text-emerald-200">
                Khách hàng: {approveTarget.buyerName ?? approveTarget.buyerEmail ?? '—'}
              </p>
              {approveTarget.orderCode !== undefined && approveTarget.orderCode !== '' && (
                <p className="mt-1 font-mono text-emerald-800 dark:text-emerald-300">
                  Mã đơn: #{approveTarget.orderCode}
                </p>
              )}
              <p className="mt-1 font-extrabold text-emerald-800 tabular-nums dark:text-emerald-300">
                Số tiền hoàn về ví: {formatVnd(approveTarget.amount ?? 0)}
              </p>
              {approveTarget.reason !== undefined && approveTarget.reason !== '' && (
                <p className="mt-1 text-emerald-800/90 dark:text-emerald-300/90">
                  Lý do: {approveTarget.reason}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="approve-refund-note-input" className={LABEL_CLASS}>
                Ghi chú đối soát hoàn tiền
              </label>
              <textarea
                id="approve-refund-note-input"
                rows={3}
                maxLength={500}
                value={approveNote}
                onChange={function (event) {
                  setApproveNote(event.target.value)
                  if (approveNoteError !== null) {
                    setApproveNoteError(null)
                  }
                }}
                placeholder="Nhập ghi chú đối soát trước khi cộng tiền vào ví khách hàng (5–500 ký tự)..."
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
                <span>Xác nhận hoàn về ví</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal từ chối yêu cầu hoàn tiền */}
      {rejectTarget !== null && (
        <Modal
          title="Từ chối yêu cầu hoàn tiền"
          onClose={closeRejectModal}
          closeOnBackdrop={rejectMutation.isPending === false}
        >
          <form onSubmit={handleConfirmReject} className="mt-4 space-y-4">
            <div className="rounded-2xl border border-rose-200/80 bg-rose-50/70 p-3.5 text-xs dark:border-rose-500/25 dark:bg-rose-500/10">
              <p className="font-bold text-rose-900 dark:text-rose-200">
                Khách hàng: {rejectTarget.buyerName ?? rejectTarget.buyerEmail ?? '—'}
              </p>
              {rejectTarget.orderCode !== undefined && rejectTarget.orderCode !== '' && (
                <p className="mt-1 font-mono text-rose-800 dark:text-rose-300">
                  Mã đơn: #{rejectTarget.orderCode}
                </p>
              )}
              <p className="mt-1 font-extrabold text-rose-800 tabular-nums dark:text-rose-300">
                Số tiền yêu cầu: {formatVnd(rejectTarget.amount ?? 0)}
              </p>
            </div>

            <div>
              <label htmlFor="reject-refund-reason-input" className={LABEL_CLASS}>
                Lý do từ chối
              </label>
              <textarea
                id="reject-refund-reason-input"
                rows={3}
                maxLength={500}
                value={rejectReason}
                onChange={function (event) {
                  setRejectReason(event.target.value)
                  if (rejectReasonError !== null) {
                    setRejectReasonError(null)
                  }
                }}
                placeholder="Nhập lý do từ chối yêu cầu hoàn tiền (5–500 ký tự)..."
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
