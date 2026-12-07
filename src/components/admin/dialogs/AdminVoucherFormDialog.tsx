import { useState } from 'react'

import {
  useCreateAdminVoucher,
  useUpdateAdminVoucher,
} from '@generated/endpoints/admin-vouchers/admin-vouchers'

import {
  isCoreLocked,
  toAdminVoucherRequest,
  validateAdminVoucherForm,
} from '@/lib/admin/adminVoucher'
import { hookErrorMessage } from '@/lib/api/apiAdapters'
import { notify } from '@/lib/notifications'

import ContentDialog, {
  HINT_CLASS,
  INPUT_CLASS,
  LABEL_CLASS,
  TEXTAREA_CLASS,
} from './ContentDialog'

import type { AdminVoucherForm } from '@/lib/admin/adminVoucher'
import type { AdminVoucherResponse } from '@generated/model/adminVoucherResponse'

interface Props {
  /** null = tạo mới. */
  voucher: AdminVoucherResponse | null
  onClose: () => void
  onDone: (message: string) => void
}

const LOCKED_INPUT_CLASS = `${INPUT_CLASS} disabled:cursor-not-allowed disabled:opacity-60`

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function dateToLocalInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function isoToLocalInput(iso: string | undefined): string {
  if (iso === undefined || iso === '') {
    return ''
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return dateToLocalInput(date)
}

function numberToInput(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return ''
  }
  return String(value)
}

function initialForm(voucher: AdminVoucherResponse | null): AdminVoucherForm {
  if (voucher === null) {
    return {
      code: '',
      name: '',
      description: '',
      discountType: 'FIXED_AMOUNT',
      discountValue: '',
      maxDiscountAmount: '',
      minOrderSubtotal: '0',
      visibility: 'PUBLIC',
      usageLimit: '',
      startsAt: dateToLocalInput(new Date()),
      endsAt: dateToLocalInput(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
      active: true,
    }
  }
  let discountType: AdminVoucherForm['discountType'] = 'FIXED_AMOUNT'
  if (voucher.discountType === 'PERCENTAGE') {
    discountType = 'PERCENTAGE'
  }
  let visibility: AdminVoucherForm['visibility'] = 'PUBLIC'
  if (voucher.visibility === 'PRIVATE') {
    visibility = 'PRIVATE'
  }
  return {
    code: voucher.code ?? '',
    name: voucher.name ?? '',
    description: voucher.description ?? '',
    discountType,
    discountValue: numberToInput(voucher.discountValue),
    maxDiscountAmount: numberToInput(voucher.maxDiscountAmount),
    minOrderSubtotal: numberToInput(voucher.minOrderSubtotal ?? 0),
    visibility,
    usageLimit: numberToInput(voucher.usageLimit),
    startsAt: isoToLocalInput(voucher.startsAt),
    endsAt: isoToLocalInput(voucher.endsAt),
    active: voucher.active ?? true,
  }
}

export default function AdminVoucherFormDialog({ voucher, onClose, onDone }: Props) {
  const [form, setForm] = useState<AdminVoucherForm>(initialForm(voucher))
  const create = useCreateAdminVoucher()
  const update = useUpdateAdminVoucher()

  const locked = isCoreLocked(voucher)
  const problem = validateAdminVoucherForm(form)
  const pending = create.isPending || update.isPending

  let error: string | null = null
  if (create.isError) {
    error = hookErrorMessage('adminVoucher', create.error)
  }
  if (update.isError) {
    error = hookErrorMessage('adminVoucher', update.error)
  }

  function patch(changes: Partial<AdminVoucherForm>) {
    setForm((current) => ({ ...current, ...changes }))
  }

  function handleSubmit() {
    if (problem !== null) {
      return
    }
    const data = toAdminVoucherRequest(form)
    if (voucher === null || voucher.id === undefined) {
      create.mutate(
        { data },
        {
          onSuccess: () => onDone('Đã tạo mã giảm giá.'),
          onError: (err) => notify.fromError(err, 'adminVoucher'),
        },
      )
      return
    }
    update.mutate(
      { id: voucher.id, data },
      {
        onSuccess: () => onDone('Đã lưu mã giảm giá.'),
        onError: (err) => notify.fromError(err, 'adminVoucher'),
      },
    )
  }

  let dialogTitle = 'Sửa mã giảm giá'
  if (voucher === null) {
    dialogTitle = 'Tạo mã giảm giá'
  }

  return (
    <ContentDialog
      title={dialogTitle}
      submitLabel="Lưu mã giảm giá"
      pendingLabel="Đang lưu…"
      pending={pending}
      canSubmit={problem === null}
      error={error}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      {locked && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
          Mã đã có lượt dùng nên không thể đổi mã, loại giảm, giá trị, trần giảm và đơn tối thiểu.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={LABEL_CLASS}>Mã giảm giá</span>
          <input
            value={form.code}
            onChange={(event) => patch({ code: event.target.value })}
            disabled={locked}
            maxLength={20}
            placeholder="SALE10"
            className={`${LOCKED_INPUT_CLASS} uppercase`}
          />
        </label>
        <label className="block">
          <span className={LABEL_CLASS}>Tên chương trình</span>
          <input
            value={form.name}
            onChange={(event) => patch({ name: event.target.value })}
            maxLength={200}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <label className="block">
        <span className={LABEL_CLASS}>Mô tả</span>
        <textarea
          value={form.description}
          onChange={(event) => patch({ description: event.target.value })}
          maxLength={1000}
          rows={2}
          className={`${TEXTAREA_CLASS} resize-y`}
        />
      </label>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={LABEL_CLASS}>Loại giảm giá</span>
          <select
            value={form.discountType}
            disabled={locked}
            onChange={(event) => {
              if (event.target.value === 'PERCENTAGE') {
                patch({ discountType: 'PERCENTAGE' })
                return
              }
              patch({ discountType: 'FIXED_AMOUNT', maxDiscountAmount: '' })
            }}
            className={LOCKED_INPUT_CLASS}
          >
            <option value="FIXED_AMOUNT" className="dark:bg-[#0a0f1e]">
              Số tiền cố định
            </option>
            <option value="PERCENTAGE" className="dark:bg-[#0a0f1e]">
              Phần trăm
            </option>
          </select>
        </label>
        <div>
          <label className="block">
            <span className={LABEL_CLASS}>Giá trị giảm</span>
            <input
              type="number"
              min={1}
              value={form.discountValue}
              disabled={locked}
              onChange={(event) => patch({ discountValue: event.target.value })}
              className={LOCKED_INPUT_CLASS}
            />
          </label>
          {form.discountType === 'PERCENTAGE' && (
            <span className={HINT_CLASS}>Phần trăm từ 1 đến 99.</span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {form.discountType === 'PERCENTAGE' && (
          <div>
            <label className="block">
              <span className={LABEL_CLASS}>Trần giảm tối đa</span>
              <input
                type="number"
                min={1}
                value={form.maxDiscountAmount}
                disabled={locked}
                onChange={(event) => patch({ maxDiscountAmount: event.target.value })}
                className={LOCKED_INPUT_CLASS}
              />
            </label>
            <span className={HINT_CLASS}>Để trống = không giới hạn mức giảm.</span>
          </div>
        )}
        <div>
          <label className="block">
            <span className={LABEL_CLASS}>Đơn tối thiểu</span>
            <input
              type="number"
              min={0}
              value={form.minOrderSubtotal}
              disabled={locked}
              onChange={(event) => patch({ minOrderSubtotal: event.target.value })}
              className={LOCKED_INPUT_CLASS}
            />
          </label>
          <span className={HINT_CLASS}>So với tổng tiền hàng của cả lần thanh toán.</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="block">
            <span className={LABEL_CLASS}>Số lượt dùng tối đa</span>
            <input
              type="number"
              min={1}
              value={form.usageLimit}
              onChange={(event) => patch({ usageLimit: event.target.value })}
              className={INPUT_CLASS}
            />
          </label>
          <span className={HINT_CLASS}>Để trống = không giới hạn</span>
        </div>
        <label className="block">
          <span className={LABEL_CLASS}>Hiển thị</span>
          <select
            value={form.visibility}
            onChange={(event) => {
              if (event.target.value === 'PRIVATE') {
                patch({ visibility: 'PRIVATE' })
                return
              }
              patch({ visibility: 'PUBLIC' })
            }}
            className={INPUT_CLASS}
          >
            <option value="PUBLIC" className="dark:bg-[#0a0f1e]">
              Công khai
            </option>
            <option value="PRIVATE" className="dark:bg-[#0a0f1e]">
              Riêng tư (nhập mã tay)
            </option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={LABEL_CLASS}>Bắt đầu</span>
          <input
            type="datetime-local"
            value={form.startsAt}
            onChange={(event) => patch({ startsAt: event.target.value })}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className={LABEL_CLASS}>Kết thúc</span>
          <input
            type="datetime-local"
            value={form.endsAt}
            onChange={(event) => patch({ endsAt: event.target.value })}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      {problem !== null && (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{problem}</p>
      )}

      <label className="flex items-center gap-2 text-sm font-bold">
        <input
          type="checkbox"
          checked={form.active}
          onChange={(event) => patch({ active: event.target.checked })}
          className="h-4 w-4 accent-indigo-600"
        />
        Đang kích hoạt
      </label>
    </ContentDialog>
  )
}
