import { useState } from 'react'
import type { FormEvent } from 'react'

import {
  getGetMyWalletQueryKey,
  getListBuyerWithdrawalsQueryKey,
  getListWalletTransactionsQueryKey,
  useCreateBuyerWithdrawal,
} from '@generated/endpoints/buyer-wallet/buyer-wallet'
import { Bank, Info } from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'

import Modal from '@/components/Modal'
import { formatNumberWithDots, formatVnd, parseNumberFromDots } from '@/lib/format'
import { notify } from '@/lib/notifications'
import {
  cn,
  FOCUS_RING_CLASS,
  INPUT_CLASS,
  secondaryButtonClass,
  successButtonClass,
} from '@/lib/ui/styles'

export interface WalletWithdrawModalProps {
  isOpen: boolean
  balance: number
  minWithdrawAmount: number
  bankName: string
  bankAccount: string
  bankHolder: string
  onClose: () => void
  onCreated: () => void
}

interface WalletWithdrawFormProps {
  balance: number
  minWithdrawAmount: number
  bankName: string
  bankAccount: string
  bankHolder: string
  onClose: () => void
  onCreated: () => void
}

function WalletWithdrawForm({
  balance,
  minWithdrawAmount,
  bankName,
  bankAccount,
  bankHolder,
  onClose,
  onCreated,
}: WalletWithdrawFormProps) {
  const queryClient = useQueryClient()
  const createWithdrawalMutation = useCreateBuyerWithdrawal()
  const effectiveMin = minWithdrawAmount > 0 ? minWithdrawAmount : 50000

  const [amountInput, setAmountInput] = useState('')
  const parsedAmount = parseNumberFromDots(amountInput) ?? 0

  let validationError = ''
  if (parsedAmount > 0 && parsedAmount < effectiveMin) {
    validationError = `Số tiền rút tối thiểu là ${formatVnd(effectiveMin)}.`
  } else if (parsedAmount > balance) {
    validationError = `Số tiền rút không được vượt quá số dư khả dụng (${formatVnd(balance)}).`
  }

  const canSubmit =
    !createWithdrawalMutation.isPending && parsedAmount >= effectiveMin && parsedAmount <= balance

  function handleWithdrawAll() {
    setAmountInput(formatNumberWithDots(balance))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit) {
      return
    }
    createWithdrawalMutation.mutate(
      { data: { amount: parsedAmount } },
      {
        onSuccess: function () {
          void queryClient.invalidateQueries({ queryKey: getGetMyWalletQueryKey() })
          void queryClient.invalidateQueries({ queryKey: getListWalletTransactionsQueryKey() })
          void queryClient.invalidateQueries({ queryKey: getListBuyerWithdrawalsQueryKey() })
          notify.success('Đã tạo yêu cầu rút tiền', 'Yêu cầu đang chờ quản trị viên duyệt.')
          onCreated()
        },
        onError: function (err) {
          notify.fromError(
            err,
            'createBuyerWithdrawal',
            'Không thể tạo yêu cầu rút tiền. Vui lòng thử lại.',
          )
        },
      },
    )
  }

  let submitLabel = 'Tạo lệnh rút tiền'
  if (createWithdrawalMutation.isPending) {
    submitLabel = 'Đang gửi...'
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/80 p-4 dark:border-white/10 dark:bg-white/5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-sky-500/15 dark:text-sky-300">
            <Bank size={18} weight="bold" />
          </div>
          <div className="min-w-0 flex-1 space-y-1 text-xs">
            <p className="font-bold text-[#17203a] dark:text-white">{bankName}</p>
            <p className="font-mono text-zinc-700 dark:text-zinc-200">{bankAccount}</p>
            <p className="font-semibold text-zinc-600 uppercase dark:text-zinc-300">{bankHolder}</p>
          </div>
        </div>
        <p className="mt-3 flex items-start gap-1.5 rounded-xl border border-sky-200/80 bg-sky-50/80 px-3 py-2 text-[11px] font-medium text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-200">
          <Info size={14} weight="bold" className="mt-0.5 shrink-0" />
          <span>Thông tin ngân hàng sẽ được cố định cho lệnh rút này.</span>
        </p>
      </div>

      <div>
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="wallet-withdraw-amount-input"
            className="text-xs font-bold text-zinc-700 dark:text-zinc-200"
          >
            Số tiền muốn rút (tối thiểu {formatVnd(effectiveMin)})
          </label>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Khả dụng:{' '}
            <strong className="font-bold text-[#17203a] tabular-nums dark:text-white">
              {formatVnd(balance)}
            </strong>
          </span>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            id="wallet-withdraw-amount-input"
            type="text"
            inputMode="numeric"
            value={amountInput}
            onChange={(event) => {
              const nextVal = parseNumberFromDots(event.target.value)
              if (nextVal === null) {
                setAmountInput('')
                return
              }
              setAmountInput(formatNumberWithDots(nextVal))
            }}
            placeholder={formatNumberWithDots(effectiveMin)}
            aria-invalid={validationError !== ''}
            className={cn(INPUT_CLASS, 'font-extrabold tabular-nums')}
          />
          <button
            type="button"
            id="btn-wallet-withdraw-all"
            onClick={handleWithdrawAll}
            className={cn(
              'shrink-0 cursor-pointer rounded-full border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold whitespace-nowrap text-blue-700 transition hover:bg-blue-100 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25',
              FOCUS_RING_CLASS,
            )}
          >
            Rút tất cả
          </button>
        </div>

        {validationError !== '' && (
          <p
            role="alert"
            className="mt-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400"
          >
            {validationError}
          </p>
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-100 pt-4 dark:border-white/10">
        <button
          type="button"
          onClick={onClose}
          className={cn(secondaryButtonClass(), 'px-4 py-2 text-xs')}
        >
          Hủy
        </button>
        <button
          type="submit"
          id="btn-wallet-submit-withdraw"
          disabled={!canSubmit}
          className={cn(successButtonClass(), 'px-5 py-2 text-xs')}
        >
          {submitLabel}
        </button>
      </div>
    </form>
  )
}

export default function WalletWithdrawModal(props: WalletWithdrawModalProps) {
  if (!props.isOpen) {
    return null
  }

  return (
    <Modal title="Yêu cầu rút tiền" onClose={props.onClose} closeOnBackdrop>
      <WalletWithdrawForm
        balance={props.balance}
        minWithdrawAmount={props.minWithdrawAmount}
        bankName={props.bankName}
        bankAccount={props.bankAccount}
        bankHolder={props.bankHolder}
        onClose={props.onClose}
        onCreated={props.onCreated}
      />
    </Modal>
  )
}
