import { useState } from 'react'

import {
  getGetMyWalletQueryKey,
  getListBuyerWithdrawalsQueryKey,
  getListWalletTransactionsQueryKey,
  useCancelBuyerWithdrawal,
  useGetMyWallet,
  useListBuyerWithdrawals,
  useListWalletTransactions,
} from '@generated/endpoints/buyer-wallet/buyer-wallet'
import { useMe } from '@generated/endpoints/users/users'
import {
  ArrowCounterClockwise,
  Bank,
  CheckCircle,
  Clock,
  Receipt,
  ShieldWarning,
  Wallet as WalletIcon,
  WarningCircle,
} from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'

import AccountLayout from '@/components/account/AccountLayout'
import WalletBankModal from '@/components/account/WalletBankModal'
import WalletWithdrawModal from '@/components/account/WalletWithdrawModal'
import Modal from '@/components/Modal'
import Pagination from '@/components/search/Pagination'
import EmptyState from '@/components/ui/EmptyState'
import { Skeleton, TableRowsSkeleton } from '@/components/ui/Skeleton'
import StatePanel from '@/components/ui/StatePanel'
import { takeData } from '@/lib/api/apiAdapters'
import { formatDateTime, formatVnd } from '@/lib/format'
import { notify } from '@/lib/notifications'
import {
  badgeToneClass,
  cn,
  dangerButtonClass,
  FOCUS_RING_CLASS,
  PANEL_CLASS,
  secondaryButtonClass,
  segmentedItemClass,
  segmentedTrackClass,
  successButtonClass,
} from '@/lib/ui/styles'

import type { BuyerWalletResponse } from '@generated/model/buyerWalletResponse'
import type { BuyerWithdrawalResponse } from '@generated/model/buyerWithdrawalResponse'
import type { ListWalletTransactionsType } from '@generated/model/listWalletTransactionsType'
import type { PageResponseBuyerWithdrawalResponse } from '@generated/model/pageResponseBuyerWithdrawalResponse'
import type { PageResponseWalletTransactionResponse } from '@generated/model/pageResponseWalletTransactionResponse'
import type { UserResponse } from '@generated/model/userResponse'

type WalletTab = 'transactions' | 'withdrawals'
type TxFilterValue = 'ALL' | ListWalletTransactionsType

const PAGE_SIZE = 10
const DEFAULT_MIN_WITHDRAW = 50000

const TX_FILTER_OPTIONS: ReadonlyArray<{ value: TxFilterValue; label: string }> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'REFUND_ORDER_CANCEL', label: 'Hoàn hủy đơn' },
  { value: 'REFUND_RETURN', label: 'Hoàn đổi trả' },
  { value: 'REFUND_OVERPAYMENT', label: 'Hoàn chuyển dư' },
  { value: 'REFUND_UNDERPAYMENT', label: 'Hoàn chuyển thiếu' },
  { value: 'WITHDRAWAL_HOLD', label: 'Tạm giữ rút' },
  { value: 'WITHDRAWAL_RELEASE', label: 'Hoàn trả lệnh rút' },
]

function transactionTypeMeta(type: string | undefined): {
  label: string
  tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral'
} {
  switch (type) {
    case 'REFUND_ORDER_CANCEL':
      return { label: 'Hoàn hủy đơn', tone: 'success' }
    case 'REFUND_RETURN':
      return { label: 'Hoàn đổi trả', tone: 'success' }
    case 'REFUND_OVERPAYMENT':
      return { label: 'Hoàn chuyển dư', tone: 'info' }
    case 'REFUND_UNDERPAYMENT':
      return { label: 'Hoàn chuyển thiếu', tone: 'info' }
    case 'WITHDRAWAL_HOLD':
      return { label: 'Tạm giữ rút', tone: 'warning' }
    case 'WITHDRAWAL_RELEASE':
      return { label: 'Hoàn trả lệnh rút', tone: 'neutral' }
    default:
      return { label: type ?? 'Khác', tone: 'neutral' }
  }
}

function withdrawalStatusMeta(status: string | undefined): {
  label: string
  tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral'
} {
  switch (status) {
    case 'REQUESTED':
      return { label: 'Chờ duyệt', tone: 'warning' }
    case 'COMPLETED':
      return { label: 'Đã chuyển khoản', tone: 'success' }
    case 'REJECTED':
      return { label: 'Đã từ chối', tone: 'danger' }
    case 'CANCELLED':
      return { label: 'Đã hủy', tone: 'neutral' }
    default:
      return { label: status ?? 'Không rõ', tone: 'neutral' }
  }
}

function formatSignedAmount(amount: number): { text: string; isPositive: boolean } {
  if (amount >= 0) {
    return { text: `+${formatVnd(amount)}`, isPositive: true }
  }
  return { text: `-${formatVnd(Math.abs(amount))}`, isPositive: false }
}

function resolveTxFilterParam(filter: TxFilterValue): ListWalletTransactionsType | undefined {
  if (filter === 'ALL') {
    return undefined
  }
  return filter
}

export default function Wallet() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<WalletTab>('transactions')
  const [txTypeFilter, setTxTypeFilter] = useState<TxFilterValue>('ALL')
  const [txPage, setTxPage] = useState(0)
  const [wdPage, setWdPage] = useState(0)
  const [bankModalOpen, setBankModalOpen] = useState(false)
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false)
  const [cancellingWithdrawal, setCancellingWithdrawal] = useState<BuyerWithdrawalResponse | null>(
    null,
  )

  const profileQuery = useMe()
  const walletQuery = useGetMyWallet()
  const transactionsQuery = useListWalletTransactions({
    type: resolveTxFilterParam(txTypeFilter),
    page: txPage,
    size: PAGE_SIZE,
  })
  const withdrawalsQuery = useListBuyerWithdrawals({
    page: wdPage,
    size: PAGE_SIZE,
  })
  const cancelWithdrawalMutation = useCancelBuyerWithdrawal()

  let profile: UserResponse | undefined
  if (profileQuery.data !== undefined) {
    profile = takeData(profileQuery.data)
  }

  let wallet: BuyerWalletResponse | undefined
  if (walletQuery.data !== undefined) {
    wallet = takeData(walletQuery.data)
  }

  let txPageData: PageResponseWalletTransactionResponse | undefined
  if (transactionsQuery.data !== undefined) {
    txPageData = takeData(transactionsQuery.data)
  }

  let wdPageData: PageResponseBuyerWithdrawalResponse | undefined
  if (withdrawalsQuery.data !== undefined) {
    wdPageData = takeData(withdrawalsQuery.data)
  }

  const isLocked = profile?.status === 'LOCKED'
  const isProfileUnavailable = profileQuery.isLoading || profileQuery.isError
  const balance = wallet?.balance ?? 0
  const pendingWithdrawalAmount = wallet?.pendingWithdrawalAmount ?? 0
  const totalRefunded = wallet?.totalRefunded ?? 0
  const minWithdrawAmount =
    wallet?.minWithdrawAmount !== undefined && wallet.minWithdrawAmount > 0
      ? wallet.minWithdrawAmount
      : DEFAULT_MIN_WITHDRAW

  const hasVerifiedBank = Boolean(
    wallet?.bankVerifiedAt && wallet?.bankBin && wallet?.bankAccount && wallet?.bankHolder,
  )

  let withdrawDisabledReason = ''
  if (profileQuery.isError) {
    withdrawDisabledReason = 'Không tải được trạng thái tài khoản. Vui lòng thử lại.'
  } else if (isLocked) {
    withdrawDisabledReason = 'Tài khoản đang bị khóa, không thể tạo lệnh rút tiền.'
  } else if (!hasVerifiedBank) {
    withdrawDisabledReason =
      'Vui lòng cập nhật và xác minh tài khoản ngân hàng Napas trước khi rút.'
  } else if (balance < minWithdrawAmount) {
    withdrawDisabledReason = `Số dư khả dụng cần tối thiểu ${formatVnd(minWithdrawAmount)} để rút tiền.`
  }

  const canWithdraw = !isProfileUnavailable && withdrawDisabledReason === ''

  const txItems = txPageData?.items ?? []
  const txTotalPages = Math.ceil((txPageData?.total ?? 0) / PAGE_SIZE)

  const wdItems = wdPageData?.items ?? []
  // Floor 1 để phép clamp dưới đây không bao giờ tính ra trang âm khi tổng = 0.
  const wdTotalPages = Math.max(Math.ceil((wdPageData?.total ?? 0) / PAGE_SIZE), 1)

  // Hủy/duyệt xong item cuối của trang cuối làm tổng giảm: nếu trang hiện tại
  // trả về rỗng, lùi về trang hợp lệ cuối cùng thay vì kẹt ở màn "Chưa có yêu
  // cầu rút tiền" không có thanh phân trang để quay lại. Điều chỉnh state ngay
  // trong render (pattern "adjusting state when data changes" của React docs)
  // thay vì useEffect để không tạo render cascade. CHỈ clamp khi key hiện tại
  // đã có dữ liệu: khi vừa chuyển trang data là undefined (generated hooks
  // không dùng keepPreviousData) thì giữ nguyên trang đang tải.
  const wdSafePage = Math.min(wdPage, wdTotalPages - 1)
  if (wdSafePage !== wdPage && wdPageData !== undefined) {
    setWdPage(wdSafePage)
  }

  function handleConfirmCancelWithdrawal() {
    const id = cancellingWithdrawal?.id
    if (id === undefined || id === '' || cancelWithdrawalMutation.isPending) {
      return
    }
    cancelWithdrawalMutation.mutate(
      { id },
      {
        onSuccess: function () {
          setCancellingWithdrawal(null)
          void queryClient.invalidateQueries({ queryKey: getGetMyWalletQueryKey() })
          void queryClient.invalidateQueries({ queryKey: getListWalletTransactionsQueryKey() })
          void queryClient.invalidateQueries({ queryKey: getListBuyerWithdrawalsQueryKey() })
          notify.success('Đã hủy yêu cầu rút tiền', 'Số dư đã được hoàn trả lại vào ví.')
        },
        onError: function (err) {
          notify.fromError(
            err,
            'cancelBuyerWithdrawal',
            'Không thể hủy lệnh rút tiền. Vui lòng thử lại.',
          )
        },
      },
    )
  }

  let lockedBanner = null
  if (isLocked) {
    lockedBanner = (
      <section className="mb-6 rounded-3xl border border-rose-200 bg-rose-50 p-5 dark:border-rose-500/30 dark:bg-rose-500/15">
        <div className="flex items-start gap-3">
          <ShieldWarning
            size={24}
            weight="bold"
            className="shrink-0 text-rose-700 dark:text-rose-300"
          />
          <div>
            <h2 className="font-extrabold text-rose-800 dark:text-rose-200">
              Tài khoản đang bị khóa
            </h2>
            <p className="mt-1 text-sm leading-6 text-rose-700 dark:text-rose-200">
              {profile?.statusReason ?? 'Hãy liên hệ bộ phận hỗ trợ để được kiểm tra.'}
            </p>
            <p className="mt-2 text-xs text-rose-600 dark:text-rose-300">
              Bạn chỉ có thể xem thông tin ví cho đến khi quản trị viên mở khóa.
            </p>
          </div>
        </div>
      </section>
    )
  }

  const breadcrumbs = [
    { label: 'Trang chủ', to: '/' },
    { label: 'Hồ sơ & Gian hàng', to: '/account' },
    { label: 'Ví của tôi' },
  ]

  let bankDisplayName = wallet?.bankName ?? ''
  if (bankDisplayName === '' && wallet?.bankCode) {
    bankDisplayName = wallet.bankCode
  }

  return (
    <AccountLayout breadcrumbs={breadcrumbs} topBanner={lockedBanner}>
      <div className="space-y-6">
        <section className={cn(PANEL_CLASS, 'p-6')}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold tracking-widest text-blue-700 uppercase dark:text-sky-300">
                Tài chính người mua
              </p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#17203a] dark:text-white">
                Ví của tôi
              </h1>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
                Quản lý số dư hoàn tiền, tài khoản ngân hàng Napas và lịch sử rút tiền.
              </p>
            </div>
          </div>

          {walletQuery.isLoading && (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="space-y-3 rounded-2xl border border-zinc-200/80 p-5 dark:border-white/10"
                >
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-8 w-36" />
                </div>
              ))}
            </div>
          )}

          {walletQuery.isError && (
            <div className="mt-5">
              <StatePanel
                title="Không thể tải thông tin ví"
                description="Đã xảy ra lỗi khi lấy dữ liệu số dư ví của bạn. Vui lòng thử lại."
                action={
                  <button
                    type="button"
                    onClick={() => {
                      void walletQuery.refetch()
                    }}
                    className={cn(secondaryButtonClass(), 'mt-4 text-xs')}
                  >
                    Thử lại
                  </button>
                }
              />
            </div>
          )}

          {!walletQuery.isLoading && !walletQuery.isError && (
            <>
              {/* Top 3 KPI cards */}
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-5 dark:border-emerald-500/25 dark:bg-emerald-500/10">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      Số dư khả dụng
                    </p>
                    <WalletIcon
                      size={20}
                      weight="bold"
                      className="text-emerald-700 dark:text-emerald-300"
                    />
                  </div>
                  <p className="mt-2 text-2xl font-black tracking-tight text-emerald-900 tabular-nums dark:text-emerald-200">
                    {formatVnd(balance)}
                  </p>
                </div>

                <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-5 dark:border-amber-500/25 dark:bg-amber-500/10">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                      Đang chờ duyệt rút
                    </p>
                    <Clock size={20} weight="bold" className="text-amber-700 dark:text-amber-300" />
                  </div>
                  <p className="mt-2 text-2xl font-black tracking-tight text-amber-900 tabular-nums dark:text-amber-200">
                    {formatVnd(pendingWithdrawalAmount)}
                  </p>
                </div>

                <div className="rounded-2xl border border-sky-200/80 bg-sky-50/70 p-5 dark:border-sky-500/25 dark:bg-sky-500/10">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-sky-800 dark:text-sky-300">
                      Tổng đã nhận hoàn
                    </p>
                    <ArrowCounterClockwise
                      size={20}
                      weight="bold"
                      className="text-sky-700 dark:text-sky-300"
                    />
                  </div>
                  <p className="mt-2 text-2xl font-black tracking-tight text-sky-900 tabular-nums dark:text-sky-200">
                    {formatVnd(totalRefunded)}
                  </p>
                </div>
              </div>

              {/* Verified bank account bar */}
              <div className="mt-5 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-white/10 dark:bg-white/5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-sky-500/15 dark:text-sky-300">
                      <Bank size={20} weight="bold" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-extrabold text-[#17203a] dark:text-white">
                          {hasVerifiedBank ? bankDisplayName : 'Chưa liên kết ngân hàng nhận tiền'}
                        </p>
                        {hasVerifiedBank && (
                          <span
                            className={cn(
                              badgeToneClass('success'),
                              'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold',
                            )}
                          >
                            <CheckCircle size={12} weight="fill" />
                            Đã xác minh Napas
                          </span>
                        )}
                      </div>

                      {hasVerifiedBank && (
                        <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
                          <span className="font-mono font-semibold text-[#17203a] dark:text-zinc-100">
                            {wallet?.bankAccount}
                          </span>
                          {' · '}
                          <span className="font-bold uppercase">{wallet?.bankHolder}</span>
                        </p>
                      )}

                      {!hasVerifiedBank && (
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                          Liên kết và xác minh tài khoản Napas 24/7 để tạo yêu cầu rút tiền.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      id="btn-wallet-update-bank"
                      disabled={isLocked || isProfileUnavailable}
                      onClick={() => setBankModalOpen(true)}
                      className={cn(secondaryButtonClass(), 'px-4 py-2 text-xs')}
                    >
                      Cập nhật ngân hàng
                    </button>
                    <button
                      type="button"
                      id="btn-wallet-withdraw"
                      disabled={!canWithdraw}
                      onClick={() => setWithdrawModalOpen(true)}
                      className={cn(successButtonClass(), 'px-5 py-2 text-xs')}
                    >
                      Rút tiền
                    </button>
                  </div>
                </div>

                {withdrawDisabledReason !== '' && (
                  <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                    <WarningCircle size={14} weight="bold" className="shrink-0" />
                    <span>{withdrawDisabledReason}</span>
                    {profileQuery.isError && (
                      <button
                        type="button"
                        onClick={() => {
                          void profileQuery.refetch()
                        }}
                        className="cursor-pointer font-bold text-amber-900 underline underline-offset-2 dark:text-amber-200"
                      >
                        Thử lại
                      </button>
                    )}
                  </p>
                )}
              </div>
            </>
          )}
        </section>

        {/* Tabs section */}
        <section className={cn(PANEL_CLASS, 'p-6')}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className={cn(segmentedTrackClass(), 'inline-flex')} role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'transactions'}
                onClick={() => setActiveTab('transactions')}
                className={segmentedItemClass(activeTab === 'transactions')}
              >
                <Receipt size={15} weight="bold" />
                <span>Biến động số dư</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'withdrawals'}
                onClick={() => setActiveTab('withdrawals')}
                className={segmentedItemClass(activeTab === 'withdrawals')}
              >
                <Bank size={15} weight="bold" />
                <span>Yêu cầu rút tiền</span>
              </button>
            </div>
          </div>

          {activeTab === 'transactions' && (
            <div className="mt-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {TX_FILTER_OPTIONS.map((opt) => {
                  const isActive = txTypeFilter === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setTxTypeFilter(opt.value)
                        setTxPage(0)
                      }}
                      className={cn(
                        isActive
                          ? 'btn-primary rounded-full px-3.5 py-1.5 text-xs font-bold shadow-xs'
                          : 'rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-700 transition hover:border-blue-300 hover:text-[#17203a] dark:border-white/15 dark:bg-white/5 dark:text-zinc-300 dark:hover:text-white',
                        'cursor-pointer',
                        FOCUS_RING_CLASS,
                      )}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>

              {transactionsQuery.isLoading && <TableRowsSkeleton rows={5} columns={5} />}

              {transactionsQuery.isError && (
                <StatePanel
                  title="Không thể tải lịch sử giao dịch"
                  description="Vui lòng thử lại để xem biến động số dư ví."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        void transactionsQuery.refetch()
                      }}
                      className={cn(secondaryButtonClass(), 'mt-4 text-xs')}
                    >
                      Thử lại
                    </button>
                  }
                />
              )}

              {!transactionsQuery.isLoading &&
                !transactionsQuery.isError &&
                txItems.length === 0 && (
                  <EmptyState
                    icon={<Receipt size={26} />}
                    title="Chưa có biến động số dư"
                    description="Các khoản hoàn tiền và lệnh rút tiền sẽ hiển thị tại đây."
                  />
                )}

              {!transactionsQuery.isLoading && !transactionsQuery.isError && txItems.length > 0 && (
                <>
                  <div className="overflow-x-auto rounded-2xl border border-zinc-200/80 dark:border-white/10">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead className="border-b border-zinc-200/80 bg-zinc-50/80 text-[11px] font-bold tracking-wider text-zinc-500 uppercase dark:border-white/10 dark:bg-white/5 dark:text-zinc-400">
                        <tr>
                          <th className="px-4 py-3">Thời gian</th>
                          <th className="px-4 py-3">Loại giao dịch</th>
                          <th className="px-4 py-3 text-right">Số tiền</th>
                          <th className="px-4 py-3 text-right">Số dư sau</th>
                          <th className="px-4 py-3">Mô tả</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-white/10">
                        {txItems.map((tx) => {
                          const meta = transactionTypeMeta(tx.type)
                          const signed = formatSignedAmount(tx.amount ?? 0)
                          let amountColorClass = 'text-rose-700 dark:text-rose-300'
                          if (signed.isPositive) {
                            amountColorClass = 'text-emerald-700 dark:text-emerald-300'
                          }
                          return (
                            <tr
                              key={tx.id ?? `${tx.createdAt}-${tx.type}-${tx.amount}`}
                              className="hover:bg-zinc-50/70 dark:hover:bg-white/5"
                            >
                              <td className="px-4 py-3 whitespace-nowrap text-zinc-600 tabular-nums dark:text-zinc-300">
                                {formatDateTime(tx.createdAt)}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span
                                  className={cn(
                                    badgeToneClass(meta.tone),
                                    'inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                                  )}
                                >
                                  {meta.label}
                                </span>
                              </td>
                              <td
                                className={cn(
                                  'px-4 py-3 text-right font-extrabold whitespace-nowrap tabular-nums',
                                  amountColorClass,
                                )}
                              >
                                {signed.text}
                              </td>
                              <td className="px-4 py-3 text-right font-semibold whitespace-nowrap text-[#17203a] tabular-nums dark:text-zinc-100">
                                {formatVnd(tx.balanceAfter ?? 0)}
                              </td>
                              <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">
                                {tx.description || '—'}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  <Pagination
                    page={txPage}
                    totalPages={txTotalPages}
                    onPage={(nextPage) => setTxPage(nextPage)}
                  />
                </>
              )}
            </div>
          )}

          {activeTab === 'withdrawals' && (
            <div className="mt-5 space-y-4">
              {withdrawalsQuery.isLoading && <TableRowsSkeleton rows={5} columns={6} />}

              {withdrawalsQuery.isError && (
                <StatePanel
                  title="Không thể tải danh sách yêu cầu rút tiền"
                  description="Vui lòng thử lại để xem các lệnh rút tiền từ ví của bạn."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        void withdrawalsQuery.refetch()
                      }}
                      className={cn(secondaryButtonClass(), 'mt-4 text-xs')}
                    >
                      Thử lại
                    </button>
                  }
                />
              )}

              {!withdrawalsQuery.isLoading && !withdrawalsQuery.isError && wdItems.length === 0 && (
                <EmptyState
                  icon={<Bank size={26} />}
                  title="Chưa có yêu cầu rút tiền"
                  description="Tạo yêu cầu rút tiền khi số dư khả dụng đạt mức tối thiểu."
                />
              )}

              {!withdrawalsQuery.isLoading && !withdrawalsQuery.isError && wdItems.length > 0 && (
                <>
                  <div className="overflow-x-auto rounded-2xl border border-zinc-200/80 dark:border-white/10">
                    <table className="w-full min-w-[760px] text-left text-xs">
                      <thead className="border-b border-zinc-200/80 bg-zinc-50/80 text-[11px] font-bold tracking-wider text-zinc-500 uppercase dark:border-white/10 dark:bg-white/5 dark:text-zinc-400">
                        <tr>
                          <th className="px-4 py-3">Thời gian</th>
                          <th className="px-4 py-3 text-right">Số tiền</th>
                          <th className="px-4 py-3">Ngân hàng nhận</th>
                          <th className="px-4 py-3">Trạng thái</th>
                          <th className="px-4 py-3">Ghi chú Admin</th>
                          <th className="px-4 py-3 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-white/10">
                        {wdItems.map((wd) => {
                          const statusMeta = withdrawalStatusMeta(wd.status)
                          const hasAdminNote = Boolean(wd.adminNote)
                          const hasRejectReason = Boolean(wd.rejectReason)
                          return (
                            <tr
                              key={wd.id ?? `${wd.createdAt}-${wd.amount}`}
                              className="hover:bg-zinc-50/70 dark:hover:bg-white/5"
                            >
                              <td className="px-4 py-3 whitespace-nowrap text-zinc-600 tabular-nums dark:text-zinc-300">
                                {formatDateTime(wd.createdAt)}
                              </td>
                              <td className="px-4 py-3 text-right font-extrabold whitespace-nowrap text-[#17203a] tabular-nums dark:text-white">
                                {formatVnd(wd.amount ?? 0)}
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-bold text-[#17203a] dark:text-white">
                                  {wd.bankName || wd.bankCode || '—'}
                                </p>
                                <p className="font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                                  {wd.bankAccount}
                                </p>
                                <p className="text-[11px] font-medium text-zinc-500 uppercase dark:text-zinc-400">
                                  {wd.bankHolder}
                                </p>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span
                                  className={cn(
                                    badgeToneClass(statusMeta.tone),
                                    'inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                                  )}
                                >
                                  {statusMeta.label}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">
                                {hasAdminNote && (
                                  <p className="text-xs text-zinc-700 dark:text-zinc-200">
                                    {wd.adminNote}
                                  </p>
                                )}
                                {hasRejectReason && (
                                  <p className="mt-0.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                                    Lý do từ chối: {wd.rejectReason}
                                  </p>
                                )}
                                {!hasAdminNote && !hasRejectReason && <span>—</span>}
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                {wd.status === 'REQUESTED' && (
                                  <button
                                    type="button"
                                    disabled={isLocked || cancelWithdrawalMutation.isPending}
                                    onClick={() => setCancellingWithdrawal(wd)}
                                    className={cn(
                                      'inline-flex cursor-pointer items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25',
                                      FOCUS_RING_CLASS,
                                    )}
                                  >
                                    Hủy lệnh
                                  </button>
                                )}
                                {wd.status !== 'REQUESTED' && (
                                  <span className="text-zinc-400">—</span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  <Pagination
                    page={wdPage}
                    totalPages={wdTotalPages}
                    onPage={(nextPage) => setWdPage(nextPage)}
                  />
                </>
              )}
            </div>
          )}
        </section>
      </div>

      <WalletBankModal
        isOpen={bankModalOpen}
        currentBankBin={wallet?.bankBin ?? undefined}
        currentBankAccount={wallet?.bankAccount ?? undefined}
        currentBankName={bankDisplayName}
        currentBankHolder={wallet?.bankHolder ?? undefined}
        isAlreadyVerified={hasVerifiedBank}
        onClose={() => setBankModalOpen(false)}
        onSaved={() => setBankModalOpen(false)}
      />

      <WalletWithdrawModal
        isOpen={withdrawModalOpen}
        balance={balance}
        minWithdrawAmount={minWithdrawAmount}
        bankName={bankDisplayName}
        bankAccount={wallet?.bankAccount ?? ''}
        bankHolder={wallet?.bankHolder ?? ''}
        onClose={() => setWithdrawModalOpen(false)}
        onCreated={() => {
          setWithdrawModalOpen(false)
          setActiveTab('withdrawals')
          setWdPage(0)
        }}
      />

      {cancellingWithdrawal !== null && (
        <Modal
          title="Xác nhận hủy lệnh rút tiền"
          onClose={() => setCancellingWithdrawal(null)}
          closeOnBackdrop
        >
          <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
            Bạn có chắc chắn muốn hủy lệnh rút{' '}
            <strong className="font-extrabold text-[#17203a] tabular-nums dark:text-white">
              {formatVnd(cancellingWithdrawal.amount ?? 0)}
            </strong>{' '}
            về tài khoản{' '}
            <strong className="font-mono text-[#17203a] dark:text-white">
              {cancellingWithdrawal.bankAccount}
            </strong>
            ? Số tiền tạm giữ sẽ được hoàn trả lại vào số dư khả dụng của ví.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancellingWithdrawal(null)}
              className={cn(secondaryButtonClass(), 'px-4 py-2 text-xs')}
            >
              Đóng
            </button>
            <button
              type="button"
              id="btn-wallet-confirm-cancel"
              disabled={cancelWithdrawalMutation.isPending}
              onClick={handleConfirmCancelWithdrawal}
              className={cn(dangerButtonClass(), 'px-5 py-2 text-xs')}
            >
              {cancelWithdrawalMutation.isPending ? 'Đang hủy...' : 'Xác nhận hủy'}
            </button>
          </div>
        </Modal>
      )}
    </AccountLayout>
  )
}
