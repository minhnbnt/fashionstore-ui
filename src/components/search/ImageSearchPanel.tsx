import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react'

import { useByImage } from '@generated/endpoints/search/search'
import { ArrowClockwise, ImageSquare, UploadSimple, WarningCircle, X } from '@phosphor-icons/react'

import { imageSearchErrorText } from '@/lib/api/apiAdapters'
import { cn } from '@/lib/ui/styles'

import type { ImageSearchHit } from '@generated/model/imageSearchHit'

const MAX_QUERY_IMAGE_BYTES = 8 * 1024 * 1024

interface SampleQueryImage {
  label: string
  filename: string
  path: string
}

const SAMPLE_QUERY_IMAGES: SampleQueryImage[] = [
  {
    label: 'Áo khoác Blouson',
    filename: 'ao-khoac-blouson.jpg',
    path: '/thesis-assets/query-jacket-real.jpg',
  },
  {
    label: 'Sơ mi Linen trắng',
    filename: 'so-mi-linen.jpg',
    path: '/thesis-assets/sample-linen-real.jpg',
  },
  {
    label: 'Áo khoác lông cừu',
    filename: 'ao-khoac-long-cuu.jpg',
    path: '/thesis-assets/sample-fleece-real.jpg',
  },
]

interface Props {
  onResults: (hits: ImageSearchHit[]) => void
  onClear: () => void
}

function fileSizeLabel(bytes: number): string {
  if (bytes < 1024) {
    return bytes + ' B'
  }
  if (bytes < 1024 * 1024) {
    return Math.round(bytes / 1024) + ' KB'
  }
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

export default function ImageSearchPanel({ onResults, onClear }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const mutation = useByImage()

  useEffect(
    function () {
      return function () {
        if (previewUrl !== null) {
          URL.revokeObjectURL(previewUrl)
        }
      }
    },
    [previewUrl],
  )

  function accept(candidate: File | undefined): void {
    if (candidate === undefined) {
      return
    }
    if (candidate.type.startsWith('image/') === false || candidate.type === 'image/svg+xml') {
      setFile(null)
      setPreviewUrl(null)
      setError('Chỉ nhận file ảnh.')
      return
    }
    if (candidate.size > MAX_QUERY_IMAGE_BYTES) {
      setFile(null)
      setPreviewUrl(null)
      setError('Ảnh tối đa 8 MB.')
      return
    }
    setFile(candidate)
    setPreviewUrl(URL.createObjectURL(candidate))
    setError(null)
    onClear()
  }

  function handleChange(e: ChangeEvent<HTMLInputElement>): void {
    accept(e.target.files?.[0])
    e.target.value = ''
  }

  function handleDrop(e: DragEvent<HTMLButtonElement>): void {
    e.preventDefault()
    setIsDragging(false)
    const files = e.dataTransfer.files
    if (files.length > 1) {
      setError('Chỉ hỗ trợ một ảnh mỗi lần tìm.')
      return
    }
    accept(files[0])
  }

  function clear(): void {
    setFile(null)
    setPreviewUrl(null)
    setError(null)
    onClear()
  }

  async function submitFile(targetFile: File): Promise<void> {
    setError(null)
    try {
      const response = await mutation.mutateAsync({
        data: { file: targetFile },
        params: { limit: 20 },
      })
      if (response.status === 200) {
        onResults(response.data.items ?? [])
      }
    } catch (err: unknown) {
      setError(imageSearchErrorText(err))
    }
  }

  async function submit(): Promise<void> {
    if (file === null) {
      return
    }
    await submitFile(file)
  }

  async function pickSample(sample: SampleQueryImage): Promise<void> {
    const assetsBase =
      (import.meta.env.VITE_ASSETS_URL as string | undefined) ??
      'http://localhost:9000/fashionstore'
    setError(null)
    try {
      const res = await fetch(assetsBase + sample.path)
      if (res.ok === false) {
        setError('Không tải được ảnh mẫu.')
        return
      }
      const blob = await res.blob()
      let mimeType = 'image/jpeg'
      if (blob.type.startsWith('image/')) {
        mimeType = blob.type
      }
      const sampleFile = new File([blob], sample.filename, {
        type: mimeType,
      })
      accept(sampleFile)
      await submitFile(sampleFile)
    } catch {
      setError('Không tải được ảnh mẫu.')
    }
  }

  let zoneClass =
    'relative block h-44 w-60 cursor-pointer overflow-hidden rounded-2xl border-2 transition disabled:cursor-not-allowed disabled:opacity-60'
  if (previewUrl === null) {
    zoneClass =
      zoneClass +
      ' flex flex-col items-center justify-center border-dashed border-zinc-300 p-4 text-center hover:border-blue-500 dark:border-white/15'
  } else {
    zoneClass = zoneClass + ' border-zinc-300 hover:border-blue-500 dark:border-white/15'
  }
  if (isDragging) {
    zoneClass = zoneClass + ' border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
  }

  let dropzoneLabel = 'Chọn ảnh để tìm sản phẩm giống'
  if (previewUrl !== null) {
    dropzoneLabel = 'Đổi ảnh'
  }
  let submitLabel = 'Tìm sản phẩm giống ảnh'
  if (mutation.isPending) {
    submitLabel = 'Đang tìm…'
  }

  return (
    <section aria-label="Tìm sản phẩm bằng ảnh" className="glass mt-6 rounded-3xl p-5 md:p-6">
      <div className="flex flex-col items-center gap-5 md:flex-row md:items-center md:gap-6">
        <div className="flex flex-col items-center gap-1.5">
          <div className="relative">
            <button
              type="button"
              data-testid="image-dropzone"
              aria-label={dropzoneLabel}
              disabled={mutation.isPending}
              onClick={function () {
                inputRef.current?.click()
              }}
              onDragOver={function (e) {
                e.preventDefault()
                setIsDragging(true)
              }}
              onDragLeave={function () {
                setIsDragging(false)
              }}
              onDrop={handleDrop}
              className={cn(zoneClass, 'group')}
            >
              {previewUrl !== null && file !== null && (
                <>
                  <img
                    src={previewUrl}
                    alt="Ảnh đã chọn để tìm"
                    className="h-full w-full object-cover"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center bg-zinc-950/50 text-xs font-bold text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100"
                  >
                    Đổi ảnh
                  </span>
                </>
              )}
              {previewUrl === null && (
                <>
                  <UploadSimple
                    size={28}
                    weight="bold"
                    className="text-blue-600 dark:text-sky-300"
                  />
                  <span className="mt-2 block text-sm font-bold text-zinc-800 dark:text-white">
                    Chọn hoặc kéo thả ảnh
                  </span>
                  <span className="mt-1 block text-[11px] text-zinc-500">
                    JPG, PNG, WebP · tối đa 8 MB
                  </span>
                </>
              )}
            </button>
            {previewUrl !== null && (
              <button
                type="button"
                aria-label="Xóa ảnh đã chọn"
                disabled={mutation.isPending}
                onClick={clear}
                className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-zinc-950/60 text-white shadow transition hover:bg-zinc-950/80 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X size={14} weight="bold" />
              </button>
            )}
          </div>
          {file !== null && (
            <p className="max-w-60 truncate text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              {file.name} · {fileSizeLabel(file.size)}
            </p>
          )}
        </div>

        <div className="w-full min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <ImageSquare size={20} weight="bold" className="text-blue-700 dark:text-sky-300" />
            <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
              Tìm sản phẩm giống ảnh
            </h2>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            Chụp hoặc chọn một ảnh trang phục — hệ thống trả về những sản phẩm giống nhất trong sàn.
          </p>

          {error !== null && (
            <div
              role="alert"
              className="mt-3 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-300"
            >
              <WarningCircle size={16} weight="fill" className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={file === null || mutation.isPending}
              onClick={function () {
                void submit()
              }}
              className="btn-primary flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold disabled:opacity-50"
            >
              {mutation.isPending && (
                <ArrowClockwise
                  size={14}
                  weight="bold"
                  className="animate-spin"
                  aria-hidden="true"
                />
              )}
              {submitLabel}
            </button>
            {file !== null && (
              <button
                type="button"
                disabled={mutation.isPending}
                onClick={clear}
                className="flex items-center gap-1.5 rounded-full border border-zinc-200 px-4 py-2.5 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/10"
              >
                <X size={14} weight="bold" />
                Xóa ảnh
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-200/70 pt-3 dark:border-white/10">
            <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
              Hoặc thử nhanh ảnh mẫu:
            </span>
            {SAMPLE_QUERY_IMAGES.map(function (sample) {
              const assetsBase =
                (import.meta.env.VITE_ASSETS_URL as string | undefined) ??
                'http://localhost:9000/fashionstore'
              return (
                <button
                  key={sample.filename}
                  type="button"
                  disabled={mutation.isPending}
                  onClick={function () {
                    void pickSample(sample)
                  }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-zinc-200/90 bg-white/80 py-1 pr-3 pl-1 text-[11px] font-bold text-zinc-700 transition hover:border-blue-400 hover:text-blue-700 disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:text-zinc-200"
                >
                  <img
                    src={assetsBase + sample.path}
                    alt={sample.label}
                    className="h-6 w-6 rounded-full object-cover"
                  />
                  <span>{sample.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleChange}
        className="hidden"
      />
    </section>
  )
}
