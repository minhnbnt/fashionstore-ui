import { useEffect, useRef, useState } from 'react'

import { Bank, CaretDown, Check, MagnifyingGlass, X } from '@phosphor-icons/react'

import { popOverlay, pushOverlay } from '@/components/ui/overlayStack'
import { PLACEHOLDER_IMAGE } from '@/lib/api/apiAdapters'
import { filterBanks } from '@/lib/shop/bankSearch'

import type { BankResponse } from '@/types/bank'

function handleImageError(event: React.SyntheticEvent<HTMLImageElement>) {
  const target = event.currentTarget
  if (target.src !== PLACEHOLDER_IMAGE) {
    target.src = PLACEHOLDER_IMAGE
  }
}

export interface BankSearchSelectorProps {
  banks: BankResponse[]
  selectedBankBin: string
  onSelectBank: (bank: BankResponse) => void
  disabled?: boolean
  error?: string
  idPrefix?: string
  fallbackBankLabel?: string
}

function optionItemClass(isSelected: boolean): string {
  if (isSelected) {
    return 'bg-blue-50/80 font-bold text-blue-700 dark:bg-white/10 dark:text-sky-300'
  }
  return 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/10'
}

export default function BankSearchSelector({
  banks,
  selectedBankBin,
  onSelectBank,
  disabled = false,
  error,
  idPrefix = 'bank',
  fallbackBankLabel = '',
}: BankSearchSelectorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  function handleToggleOpen() {
    if (disabled) return
    const nextState = !isOpen
    if (nextState) {
      setSearch('')
    }
    setIsOpen(nextState)
  }

  // Focus search input when opened
  useEffect(() => {
    if (isOpen) {
      window.setTimeout(() => {
        searchInputRef.current?.focus()
      }, 50)
    }
  }, [isOpen])

  // Close on outside click or Escape key (register on overlayStack so Modal doesn't also close)
  useEffect(() => {
    if (!isOpen) {
      return
    }
    const token = pushOverlay()
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown, true)
    return () => {
      popOverlay(token)
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [isOpen])

  const filteredBanks = filterBanks(banks, search)
  const selectedBank = banks.find((b) => b.bin === selectedBankBin)
  const hasFallbackLabel = selectedBank === undefined && fallbackBankLabel.trim() !== ''

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={`${idPrefix}-select-trigger`}
        className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
      >
        Ngân hàng thụ hưởng <span className="text-rose-600 dark:text-rose-400">*</span>
      </label>

      {/* Trigger Button */}
      <button
        id={`${idPrefix}-select-trigger`}
        type="button"
        disabled={disabled}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        onClick={handleToggleOpen}
        className="mt-1 flex w-full items-center justify-between rounded-full border border-zinc-300 bg-white/80 px-3.5 py-2 text-xs font-medium text-zinc-900 transition outline-none hover:border-blue-500 focus:border-blue-600 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/15 dark:bg-white/10 dark:text-white"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {selectedBank && selectedBank.logo && (
            <img
              src={selectedBank.logo}
              alt={selectedBank.shortName}
              onError={handleImageError}
              className="h-6 w-6 shrink-0 rounded-full bg-white object-contain p-0.5 shadow-xs"
            />
          )}
          {selectedBank && !selectedBank.logo && (
            <Bank size={18} className="shrink-0 text-blue-600 dark:text-sky-400" />
          )}
          {!selectedBank && hasFallbackLabel && (
            <Bank size={18} className="shrink-0 text-blue-600 dark:text-sky-400" />
          )}
          {!selectedBank && !hasFallbackLabel && (
            <Bank size={18} className="shrink-0 text-zinc-400" />
          )}

          {selectedBank && (
            <div className="flex min-w-0 items-center gap-1.5 truncate">
              <span className="font-bold text-zinc-900 dark:text-white">
                {selectedBank.shortName}
              </span>
              <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
                {selectedBank.code}
              </span>
              <span className="truncate text-[11px] text-zinc-400 dark:text-zinc-500">
                ({selectedBank.name})
              </span>
            </div>
          )}

          {!selectedBank && hasFallbackLabel && (
            <span className="truncate font-bold text-zinc-900 dark:text-white">
              {fallbackBankLabel}
            </span>
          )}

          {!selectedBank && !hasFallbackLabel && (
            <span className="text-zinc-400 dark:text-zinc-500">
              Chọn ngân hàng (hơn 50+ ngân hàng Napas)...
            </span>
          )}
        </div>

        <CaretDown size={14} className="shrink-0 text-zinc-400" />
      </button>

      {error && <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">{error}</p>}

      {/* Dropdown Menu with Search */}
      {isOpen && (
        <div className="absolute z-50 mt-1 max-h-72 w-full overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl dark:border-white/15 dark:bg-[#0a0f1e]">
          {/* Search Box */}
          <div className="border-b border-zinc-100 p-2 dark:border-white/10">
            <div className="relative">
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo tên (VCB, MB...), tên đầy đủ hoặc mã BIN..."
                className="w-full rounded-full border border-zinc-300 bg-zinc-50 py-2 pr-8 pl-8 text-xs font-medium text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-blue-600 dark:border-white/15 dark:bg-white/10 dark:text-white dark:placeholder:text-zinc-500"
              />
              <MagnifyingGlass
                size={14}
                className="pointer-events-none absolute top-2.5 left-2.5 text-zinc-400"
              />
              {search.length > 0 && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm ngân hàng"
                  onClick={() => setSearch('')}
                  className="absolute top-2 right-2.5 rounded-full p-0.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Banks List */}
          <div className="max-h-56 overflow-y-auto py-1">
            {filteredBanks.length === 0 && (
              <div className="px-4 py-3 text-center text-xs text-zinc-400">
                Không tìm thấy ngân hàng phù hợp với từ khóa
              </div>
            )}

            {filteredBanks.map((b) => {
              const isSelected = b.bin === selectedBankBin
              return (
                <button
                  key={b.bin}
                  type="button"
                  onClick={() => {
                    onSelectBank(b)
                    setIsOpen(false)
                  }}
                  className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-xs transition ${optionItemClass(
                    isSelected,
                  )}`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {b.logo && (
                      <img
                        src={b.logo}
                        alt={b.shortName}
                        onError={handleImageError}
                        className="h-6 w-6 shrink-0 rounded-full bg-white object-contain p-0.5 shadow-2xs"
                      />
                    )}
                    {!b.logo && <Bank size={16} className="shrink-0 text-zinc-400" />}

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-zinc-900 dark:text-white">
                          {b.shortName}
                        </span>
                        <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[9px] font-semibold text-zinc-500 dark:bg-white/10 dark:text-zinc-300">
                          {b.code}
                        </span>
                        <span className="text-[10px] text-zinc-400">BIN: {b.bin}</span>
                      </div>
                      <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {b.name}
                      </div>
                    </div>
                  </div>

                  {isSelected && (
                    <Check
                      size={16}
                      weight="bold"
                      className="shrink-0 text-blue-600 dark:text-sky-400"
                    />
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
