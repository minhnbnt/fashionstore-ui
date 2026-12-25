import { useRef, useState } from 'react'
import type { FormEvent } from 'react'

import { useListBanks, useLookupAccount } from '@generated/endpoints/banks/banks'
import {
  getGetMyWalletQueryKey,
  useUpdateWalletBankAccount,
} from '@generated/endpoints/buyer-wallet/buyer-wallet'
import { ArrowClockwise, CheckCircle, Warning } from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'

import Modal from '@/components/Modal'
import BankSearchSelector from '@/components/seller/BankSearchSelector'
import { apiErrorText, takeData } from '@/lib/api/apiAdapters'
import { notify } from '@/lib/notifications'
import {
  cn,
  FOCUS_RING_CLASS,
  INPUT_CLASS,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/lib/ui/styles'

import type { BankResponse } from '@/types/bank'

export interface WalletBankModalProps {
  isOpen: boolean
  currentBankBin?: string | null
  currentBankAccount?: string | null
  currentBankName?: string | null
  currentBankHolder?: string | null
  isAlreadyVerified?: boolean
  onClose: () => void
  onSaved: () => void
}

interface WalletBankFormProps {
  currentBankBin?: string | null
  currentBankAccount?: string | null
  currentBankName?: string | null
  currentBankHolder?: string | null
  isAlreadyVerified?: boolean
  onClose: () => void
  onSaved: () => void
}

function sanitizeAccountNumber(raw: string | null | undefined): string {
  return (raw ?? '').replace(/[^0-9a-zA-Z]/g, '')
}

function WalletBankForm({
  currentBankBin,
  currentBankAccount,
  currentBankName,
  currentBankHolder,
  isAlreadyVerified = false,
  onClose,
  onSaved,
}: WalletBankFormProps) {
  const queryClient = useQueryClient()
  const banksQuery = useListBanks()
  const lookupAccountMutation = useLookupAccount()
  const updateBankMutation = useUpdateWalletBankAccount()
  const lookupSeqRef = useRef(0)

  const safeCurrentBin = currentBankBin ?? ''
  const safeCurrentName = currentBankName ?? ''
  const safeCurrentHolder = (currentBankHolder ?? '').trim()
  const initialAccount = sanitizeAccountNumber(currentBankAccount)

  const initialVerified =
    isAlreadyVerified && safeCurrentBin !== '' && initialAccount !== '' && safeCurrentHolder !== ''

  const [selectedBankBin, setSelectedBankBin] = useState(safeCurrentBin)
  const [selectedBankName, setSelectedBankName] = useState(safeCurrentName)
  const [accountNumber, setAccountNumber] = useState(initialAccount)
  const [holderName, setHolderName] = useState(initialVerified ? safeCurrentHolder : '')
  const [verifiedBankBin, setVerifiedBankBin] = useState(initialVerified ? safeCurrentBin : '')
  const [verifiedAccount, setVerifiedAccount] = useState(initialVerified ? initialAccount : '')
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [isLookingUp, setIsLookingUp] = useState(false)

  let banks: BankResponse[] = []
  if (banksQuery.data !== undefined) {
    const rawBanks = takeData(banksQuery.data)
    if (Array.isArray(rawBanks)) {
      banks = rawBanks
    }
  }

  const trimmedAccount = accountNumber.trim()
  const isAccountLengthValid = trimmedAccount.length >= 6 && trimmedAccount.length <= 25
  const canLookup = !isLookingUp && selectedBankBin !== '' && isAccountLengthValid
  const isCurrentVerified =
    holderName.trim() !== '' &&
    verifiedBankBin !== '' &&
    verifiedAccount !== '' &&
    verifiedBankBin === selectedBankBin &&
    verifiedAccount === trimmedAccount
  const isUnchangedExisting =
    initialVerified && selectedBankBin === safeCurrentBin && trimmedAccount === initialAccount
  const canSave = isCurrentVerified && !isUnchangedExisting && !updateBankMutation.isPending

  function resetVerification() {
    lookupSeqRef.current += 1
    setHolderName('')
    setVerifiedBankBin('')
    setVerifiedAccount('')
    setLookupError(null)
  }

  async function runLookup(binOverride?: string, accountOverride?: string) {
    const targetBin = (binOverride ?? selectedBankBin).trim()
    const targetAccount = sanitizeAccountNumber(accountOverride ?? trimmedAccount)
    if (targetBin === '' || targetAccount.length < 6 || targetAccount.length > 25) {
      return
    }

    const requestSeq = lookupSeqRef.current + 1
    lookupSeqRef.current = requestSeq
    setIsLookingUp(true)
    setLookupError(null)
    try {
      const res = await lookupAccountMutation.mutateAsync({
        data: { bin: targetBin, accountNumber: targetAccount },
      })
      if (lookupSeqRef.current !== requestSeq) {
        return
      }
      const data = takeData(res)
      const resolvedName = (data.accountName ?? '').trim()
      if (resolvedName !== '') {
        setHolderName(resolvedName)
        setVerifiedBankBin(targetBin)
        setVerifiedAccount(targetAccount)
      } else {
        setHolderName('')
        setVerifiedBankBin('')
        setVerifiedAccount('')
        setLookupError('Không nhận được tên chủ tài khoản từ Napas. Vui lòng thử lại.')
      }
    } catch (err: unknown) {
      if (lookupSeqRef.current !== requestSeq) {
        return
      }
      setHolderName('')
      setVerifiedBankBin('')
      setVerifiedAccount('')
      setLookupError(
        apiErrorText(
          err,
          'Không tìm thấy tài khoản tại ngân hàng đã chọn. Vui lòng kiểm tra lại số tài khoản.',
        ),
      )
    } finally {
      if (lookupSeqRef.current === requestSeq) {
        setIsLookingUp(false)
      }
    }
  }

  function handleSelectBank(bank: BankResponse) {
    const nextBin = bank.bin ?? ''
    const nextName = bank.shortName || bank.name || bank.code || ''
    if (nextBin !== selectedBankBin) {
      resetVerification()
    }
    setSelectedBankBin(nextBin)
    setSelectedBankName(nextName)
    if (nextBin !== '' && trimmedAccount.length >= 6 && trimmedAccount.length <= 25) {
      void runLookup(nextBin, trimmedAccount)
    }
  }

  function handleAccountChange(nextValue: string) {
    const cleaned = sanitizeAccountNumber(nextValue)
    if (cleaned !== verifiedAccount) {
      resetVerification()
    }
    setAccountNumber(cleaned)
  }

  function handleAccountBlur() {
    if (canLookup && !isCurrentVerified) {
      void runLookup(selectedBankBin, trimmedAccount)
    }
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSave) {
      return
    }
    updateBankMutation.mutate(
      {
        data: {
          bankBin: selectedBankBin,
          bankAccount: trimmedAccount,
        },
      },
      {
        onSuccess: function () {
          void queryClient.invalidateQueries({ queryKey: getGetMyWalletQueryKey() })
          notify.success('Đã cập nhật tài khoản ngân hàng nhận tiền')
          onSaved()
        },
        onError: function (err) {
          notify.fromError(
            err,
            'updateWalletBankAccount',
            'Không thể lưu tài khoản ngân hàng. Vui lòng thử lại.',
          )
        },
      },
    )
  }

  let lookupLabel = 'Tra cứu Napas'
  if (isLookingUp) {
    lookupLabel = 'Đang tra...'
  }

  let saveLabel = 'Lưu tài khoản'
  if (updateBankMutation.isPending) {
    saveLabel = 'Đang lưu...'
  }

  return (
    <form onSubmit={handleSave} className="mt-4 space-y-4">
      <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
        Chọn ngân hàng, nhập số tài khoản (6–25 ký tự) và bấm{' '}
        <span className="font-bold text-[#17203a] dark:text-white">Tra cứu Napas</span> để xác minh
        tên chủ tài khoản trước khi lưu.
      </p>

      {banksQuery.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200"
        >
          <span>Không thể tải danh sách ngân hàng Napas.</span>
          <button
            type="button"
            onClick={() => {
              void banksQuery.refetch()
            }}
            className="cursor-pointer font-bold underline"
          >
            Thử lại
          </button>
        </div>
      )}

      <BankSearchSelector
        banks={banks}
        selectedBankBin={selectedBankBin}
        fallbackBankLabel={selectedBankName}
        disabled={isLookingUp || banksQuery.isLoading}
        idPrefix="wallet-bank"
        onSelectBank={handleSelectBank}
      />

      <div>
        <label
          htmlFor="wallet-bank-account-input"
          className="mb-1 block text-xs font-bold text-zinc-700 dark:text-zinc-200"
        >
          Số tài khoản ngân hàng <span className="text-rose-600 dark:text-rose-400">*</span>
        </label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            id="wallet-bank-account-input"
            type="text"
            minLength={6}
            maxLength={25}
            disabled={isLookingUp}
            value={accountNumber}
            onChange={(event) => handleAccountChange(event.target.value)}
            onBlur={handleAccountBlur}
            placeholder="Nhập số tài khoản (6–25 ký tự)"
            className={cn(INPUT_CLASS, 'py-2 font-mono text-xs disabled:opacity-60')}
          />
          <button
            type="button"
            id="btn-wallet-lookup-napas"
            disabled={!canLookup}
            onClick={() => {
              void runLookup()
            }}
            className={cn(
              'inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-bold whitespace-nowrap text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50',
              FOCUS_RING_CLASS,
            )}
          >
            {isLookingUp && <ArrowClockwise size={13} className="animate-spin" />}
            <span>{lookupLabel}</span>
          </button>
        </div>
        {trimmedAccount !== '' && !isAccountLengthValid && (
          <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
            Số tài khoản cần từ 6 đến 25 ký tự.
          </p>
        )}
        {lookupError !== null && (
          <p
            role="alert"
            className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
          >
            <Warning size={13} weight="bold" className="shrink-0" />
            <span>{lookupError}</span>
          </p>
        )}
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <label
            htmlFor="wallet-bank-holder-input"
            className="block text-xs font-bold text-zinc-700 dark:text-zinc-200"
          >
            Tên chủ tài khoản
          </label>
          {isCurrentVerified && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <CheckCircle size={11} weight="fill" />
              Đã xác minh Napas
            </span>
          )}
        </div>
        <input
          id="wallet-bank-holder-input"
          type="text"
          readOnly
          value={holderName}
          placeholder="Tự động điền sau khi tra cứu Napas"
          className="w-full cursor-not-allowed rounded-full border border-zinc-200 bg-zinc-100 px-4 py-2 text-xs font-bold text-zinc-800 uppercase outline-none dark:border-white/10 dark:bg-white/5 dark:text-zinc-200"
        />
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
          id="btn-wallet-save-bank"
          disabled={!canSave}
          className={cn(
            primaryButtonClass(),
            'rounded-full px-5 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50',
          )}
        >
          {saveLabel}
        </button>
      </div>
    </form>
  )
}

export default function WalletBankModal(props: WalletBankModalProps) {
  if (!props.isOpen) {
    return null
  }

  return (
    <Modal
      title="Cập nhật tài khoản ngân hàng"
      onClose={props.onClose}
      closeOnBackdrop
      allowOverflow
    >
      {/* Không gắn key theo dữ liệu ví: wallet refetch nền lỗi/kết quả đổi làm
          formKey đổi → remount → xoá sạch nội dung admin/người dùng đang gõ.
          Reset form vẫn đảm bảo bằng cách đóng rồi mở lại (isOpen=false render
          null nên toàn bộ form unmount). */}
      <WalletBankForm
        currentBankBin={props.currentBankBin}
        currentBankAccount={props.currentBankAccount}
        currentBankName={props.currentBankName}
        currentBankHolder={props.currentBankHolder}
        isAlreadyVerified={props.isAlreadyVerified}
        onClose={props.onClose}
        onSaved={props.onSaved}
      />
    </Modal>
  )
}
