import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import { Link, useParams } from 'react-router'

import { useListCategories } from '@generated/endpoints/categories/categories'
import { useDetail1 } from '@generated/endpoints/products/products'
import {
  ArrowClockwise,
  ArrowLeft,
  DownloadSimple,
  ImageSquare,
  Info,
  UploadSimple,
  Warning,
} from '@phosphor-icons/react'

import { PageSkeleton } from '@/components/ui/Skeleton'
import { etaProgressPercent, etaRemainingSeconds } from '@/lib/ai/tryOnProgress'
import { categorySlugById, inferTryOnMode, runDirectTryOn } from '@/lib/ai/vtonClient'
import { fallbackImageOnError, takeData, urlOrPlaceholder } from '@/lib/api/apiAdapters'
import { MAX_IMAGE_BYTES } from '@/lib/api/uploadImage'
import { priceLabel } from '@/lib/format'
import {
  CARD_CLASS,
  cn,
  FOCUS_RING_CLASS,
  ghostButtonClass,
  secondaryButtonClass,
  segmentedItemClass,
  segmentedTrackClass,
} from '@/lib/ui/styles'

import type { DirectTryOnInput, DirectTryOnResult, TryOnStatus } from '@/lib/ai/vtonClient'
import type { CategoryResponse } from '@generated/model/categoryResponse'
import type { ProductResponse } from '@generated/model/productResponse'

export interface VirtualTryOnProps {
  runTryOn?: (input: DirectTryOnInput) => Promise<DirectTryOnResult>
}

interface UploadedPersonImage {
  previewUrl: string | null
  status: 'ready' | 'error'
  filename?: string
  file?: File
  error?: string
}

/** Eta nhận từ GET /api/try-on/eta (qua onEtaSeconds) kèm mốc thời điểm bắt đầu
 *  tính — đầu vào cho thanh progress chạy theo thời gian chờ. */
interface EtaEstimate {
  seconds: number
  startedAtMs: number
}

function getCoverImageUrl(product: ProductResponse): string {
  const images = product.images ?? []
  if (images.length === 0) {
    return urlOrPlaceholder(null)
  }
  const sorted = [...images].sort(function (a, b) {
    return (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  })
  return urlOrPlaceholder(sorted[0]?.url)
}

function getMinPrice(product: ProductResponse): number | null {
  let min: number | null = null
  for (const variant of product.variants ?? []) {
    if (typeof variant.price === 'number' && (min === null || variant.price < min)) {
      min = variant.price
    }
  }
  return min
}

function revokeBlobUrl(url: string | null) {
  if (url !== null && url.startsWith('blob:')) {
    window.URL.revokeObjectURL(url)
  }
}

export default function VirtualTryOn(props: VirtualTryOnProps = {}) {
  const params = useParams()
  const id = params.id ?? ''
  const detailQuery = useDetail1(id, {
    query: { enabled: id !== '' },
  })
  const categoriesQuery = useListCategories()
  let categories: CategoryResponse[] = []
  if (categoriesQuery.data !== undefined) {
    categories = takeData(categoriesQuery.data)
  }

  const [personImage, setPersonImage] = useState<UploadedPersonImage | null>(null)
  const [selectedGarmentIndex, setSelectedGarmentIndex] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [tryOnError, setTryOnError] = useState<string | null>(null)
  const [resultImageUrl, setResultImageUrl] = useState<string | null>(null)
  const [tryOnStatus, setTryOnStatus] = useState<TryOnStatus | null>(null)
  const [etaEstimate, setEtaEstimate] = useState<EtaEstimate | null>(null)
  const [nowMs, setNowMs] = useState(function () {
    return Date.now()
  })
  const [resultView, setResultView] = useState<'result' | 'original'>('result')
  const [extraInstruction, setExtraInstruction] = useState('')
  const personPreviewUrlRef = useRef<string | null>(null)
  const resultImageUrlRef = useRef<string | null>(null)
  const tryOnSeqRef = useRef(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(function () {
    return function () {
      tryOnSeqRef.current += 1
      revokeBlobUrl(personPreviewUrlRef.current)
      personPreviewUrlRef.current = null
      revokeBlobUrl(resultImageUrlRef.current)
      resultImageUrlRef.current = null
    }
  }, [])

  // Nhịp 0.5s cập nhật elapsed cho thanh progress theo eta — chỉ chạy khi đang tạo
  // ảnh; dừng ngay khi xong/lỗi/đổi ảnh để không đếm rỗng.
  useEffect(
    function () {
      if (isGenerating === false) {
        return
      }
      const timer = window.setInterval(function () {
        setNowMs(Date.now())
      }, 500)
      return function () {
        window.clearInterval(timer)
      }
    },
    [isGenerating],
  )

  // Xoá kết quả cũ mỗi khi ảnh người dùng thay đổi/mất đi — tránh hiện
  // kết quả của ảnh trước cho ảnh mới chưa chạy lại. Nếu đang có lượt chạy
  // dở thì hủy luôn: tăng seq để callback của lượt cũ tự bỏ qua kết quả.
  function clearResultImage() {
    tryOnSeqRef.current += 1
    setIsGenerating(false)
    setTryOnStatus(null)
    setEtaEstimate(null)
    revokeBlobUrl(resultImageUrlRef.current)
    resultImageUrlRef.current = null
    setResultImageUrl(null)
    setResultView('result')
    setTryOnError(null)
  }

  function clearPersonImage() {
    revokeBlobUrl(personPreviewUrlRef.current)
    personPreviewUrlRef.current = null
    setPersonImage(null)
    clearResultImage()
  }

  function processSelectedFile(file: File | undefined) {
    if (file === undefined) {
      return
    }
    if (file.type.startsWith('image/') === false) {
      revokeBlobUrl(personPreviewUrlRef.current)
      personPreviewUrlRef.current = null
      clearResultImage()
      setPersonImage({
        previewUrl: null,
        status: 'error',
        error: 'Chỉ nhận file ảnh.',
      })
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      revokeBlobUrl(personPreviewUrlRef.current)
      personPreviewUrlRef.current = null
      clearResultImage()
      setPersonImage({
        previewUrl: null,
        status: 'error',
        error: 'Ảnh tối đa 5 MB.',
      })
      return
    }

    clearPersonImage()
    const previewUrl = window.URL.createObjectURL(file)
    personPreviewUrlRef.current = previewUrl
    setPersonImage({
      previewUrl,
      status: 'ready',
      filename: file.name,
      file,
    })
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    processSelectedFile(file)
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(true)
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(true)
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)
    const file = event.dataTransfer.files?.[0]
    processSelectedFile(file)
  }

  if (detailQuery.isPending) {
    return (
      <main className="mx-auto min-h-[calc(100dvh-2rem)] max-w-7xl px-4 pt-24 pb-16">
        <PageSkeleton />
      </main>
    )
  }

  if (detailQuery.isError || detailQuery.data === undefined) {
    return (
      <main className="mx-auto min-h-[calc(100dvh-2rem)] max-w-7xl px-4 pt-24 pb-16 text-center">
        <div className={cn(CARD_CLASS, 'mx-auto max-w-lg space-y-4 p-8')}>
          <h1 className="text-2xl font-extrabold text-[#17203a] dark:text-white">
            Không tìm thấy sản phẩm
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Sản phẩm không tồn tại hoặc đã ngừng kinh doanh.
          </p>
          <Link to="/search" className={secondaryButtonClass()}>
            Quay lại cửa hàng
          </Link>
        </div>
      </main>
    )
  }

  const product = takeData(detailQuery.data)
  const productId = product.id ?? id

  if (product.tryOnEnabled !== true) {
    return (
      <main className="mx-auto min-h-[calc(100dvh-2rem)] max-w-7xl px-4 pt-24 pb-16 text-center">
        <div className={cn(CARD_CLASS, 'mx-auto max-w-lg space-y-4 p-8')}>
          <h1 className="text-2xl font-extrabold text-[#17203a] dark:text-white">
            Sản phẩm này chưa hỗ trợ thử đồ ảo
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Gian hàng chưa kích hoạt tính năng thử đồ ảo cho sản phẩm này.
          </p>
          <Link
            to={'/product/' + productId}
            className={cn(
              'btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold',
              FOCUS_RING_CLASS,
            )}
          >
            <ArrowLeft size={16} weight="bold" />
            <span>Quay lại trang sản phẩm</span>
          </Link>
        </div>
      </main>
    )
  }

  const readyFile = personImage?.file
  const previewUrl = personImage?.previewUrl ?? null
  const canStartTryOn = readyFile !== undefined && isGenerating === false

  const coverUrl = getCoverImageUrl(product)
  const garmentUrls: string[] = []
  if (product.garments !== undefined && product.garments !== null && product.garments.length > 0) {
    const sortedGarments = [...product.garments].sort(function (a, b) {
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    })
    for (const g of sortedGarments) {
      if (g.url !== undefined && g.url !== '') {
        garmentUrls.push(g.url)
      }
    }
  }
  if (
    garmentUrls.length === 0 &&
    product.garmentUrl !== undefined &&
    product.garmentUrl !== null &&
    product.garmentUrl !== ''
  ) {
    garmentUrls.push(product.garmentUrl)
  }
  const hasMultipleGarments = garmentUrls.length > 1
  let activeGarmentIndex = 0
  if (selectedGarmentIndex >= 0 && selectedGarmentIndex < garmentUrls.length) {
    activeGarmentIndex = selectedGarmentIndex
  }
  let primaryTryOnImageUrl = coverUrl
  const pickedGarmentUrl = garmentUrls[activeGarmentIndex]
  if (pickedGarmentUrl !== undefined && pickedGarmentUrl !== '') {
    primaryTryOnImageUrl = pickedGarmentUrl
  }

  // ==== Text hiển thị cho trạng thái chờ — lấy thẳng từ status event của Gradio
  // (stage pending/generating, position/size, eta, progress_data) — không bịa % ====
  let loadingTitle = 'Đang kết nối máy chủ thử đồ…'
  let loadingSub = 'Giữ nguyên trang này đến khi ảnh hiện ra nhé.'
  let etaText: string | null = null
  let progressPct: number | null = null
  let stepText: string | null = null
  let elapsedSeconds = 0
  if (etaEstimate !== null) {
    elapsedSeconds = Math.max(0, (nowMs - etaEstimate.startedAtMs) / 1000)
  }
  let generatingEta: number | null = null
  let generatingProgress: number | null = null
  let generatingStepDesc: string | null = null
  if (tryOnStatus !== null && tryOnStatus.stage === 'pending') {
    loadingTitle = 'Đang xếp hàng chờ xử lý…'
    if (tryOnStatus.position !== null) {
      let sizePart = '…'
      if (tryOnStatus.size !== null) {
        sizePart = String(tryOnStatus.size)
      }
      loadingSub =
        'Máy chủ đang xử lý yêu cầu khác, bạn đang ở vị trí ' +
        tryOnStatus.position +
        '/' +
        sizePart +
        '.'
    } else {
      loadingSub = 'Máy chủ đang xử lý yêu cầu khác, giữ nguyên trang này nhé.'
    }
    if (tryOnStatus.eta !== null) {
      etaText = 'khoảng ' + Math.round(tryOnStatus.eta) + ' giây'
    }
  }
  if (tryOnStatus !== null && tryOnStatus.stage === 'generating') {
    loadingTitle = 'Đang tạo ảnh thử đồ…'
    generatingEta = tryOnStatus.eta
    generatingProgress = tryOnStatus.progress
    generatingStepDesc = tryOnStatus.stepDesc
  }
  // Chưa nhận status nào (đang chờ onStatus đầu tiên) vẫn tính như đang tạo —
  // bar theo eta thời gian đứng độc lập, không phụ thuộc status event.
  const timeDriven =
    tryOnStatus === null || (tryOnStatus !== null && tryOnStatus.stage === 'generating')
  // ETA: ưu tiên eta thật từ status event của Gradio (khi có SSE); chưa có thì
  // đếm ngược theo thời gian chờ so với eta lấy từ GET /api/try-on/eta.
  if (generatingEta !== null) {
    loadingSub = 'Sắp xong rồi, giữ nguyên trang này nhé.'
    etaText = 'còn khoảng ' + Math.round(generatingEta) + ' giây'
  } else if (timeDriven && etaEstimate !== null) {
    const remaining = etaRemainingSeconds(elapsedSeconds, etaEstimate.seconds)
    if (remaining > 0) {
      etaText = 'còn khoảng ' + remaining + ' giây'
    } else {
      loadingSub = 'Sắp xong rồi, giữ nguyên trang này nhé.'
    }
  }
  // Progress: ưu tiên progress_data thật từ Gradio; server vton hiện không gửi
  // progress_data nên bar chạy theo thời gian là chính. Stage pending (chờ lượt
  // của người khác) thì không bar — bar theo eta khi xếp hàng là sai.
  if (generatingProgress !== null) {
    let pct = Math.round(generatingProgress * 100)
    if (pct > 100) {
      pct = 100
    }
    if (pct < 0) {
      pct = 0
    }
    progressPct = pct
    let prefix = ''
    if (generatingStepDesc !== null) {
      prefix = generatingStepDesc + ' — '
    }
    stepText = prefix + progressPct + '%'
  } else if (timeDriven && etaEstimate !== null) {
    progressPct = etaProgressPercent(elapsedSeconds, etaEstimate.seconds)
    stepText = progressPct + '%'
  }

  let ctaNote = 'Bấm nút để tạo ảnh mặc thử.'
  if (personImage === null) {
    ctaNote = 'Chọn ảnh của bạn ở trên để bật nút thử đồ.'
  }
  if (isGenerating) {
    ctaNote = 'Đang xử lý — không cần bấm lại nút này.'
  }

  let fileNote: string | null = null
  if (personImage?.filename !== undefined) {
    let sizePart = ''
    if (personImage.file !== undefined) {
      sizePart =
        ' · ' + (personImage.file.size / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB'
    }
    fileNote = personImage.filename + sizePart
  }

  function handleStartTryOn() {
    if (readyFile === undefined || isGenerating) {
      return
    }
    tryOnSeqRef.current += 1
    const seq = tryOnSeqRef.current

    revokeBlobUrl(resultImageUrlRef.current)
    resultImageUrlRef.current = null
    setResultImageUrl(null)
    setTryOnError(null)
    setResultView('result')
    setTryOnStatus(null)
    setEtaEstimate(null)
    setIsGenerating(true)

    let runner = runDirectTryOn
    if (props.runTryOn !== undefined) {
      runner = props.runTryOn
    }

    const mode = inferTryOnMode(
      product.name ?? '',
      categorySlugById(categories, product.categoryId),
    )
    let extraRequest: string | undefined
    if (extraInstruction.trim() !== '') {
      extraRequest = extraInstruction.trim()
    }
    const onStatus = function (status: TryOnStatus) {
      if (tryOnSeqRef.current !== seq) {
        return
      }
      setTryOnStatus(status)
    }
    const onEtaSeconds = function (seconds: number) {
      if (tryOnSeqRef.current !== seq) {
        return
      }
      // Đặt cả mốc bắt đầu lẫn "bây giờ" cùng lúc để elapsed khởi đầu = 0.
      setEtaEstimate({ seconds, startedAtMs: Date.now() })
      setNowMs(Date.now())
    }
    runner({
      personFile: readyFile,
      garmentImageUrl: primaryTryOnImageUrl,
      mode,
      extraRequest,
      onStatus,
      onEtaSeconds,
    })
      .then(function (result) {
        if (tryOnSeqRef.current !== seq) {
          revokeBlobUrl(result.objectUrl)
          return
        }
        resultImageUrlRef.current = result.objectUrl
        setResultImageUrl(result.objectUrl)
        setTryOnStatus(null)
        setIsGenerating(false)
      })
      .catch(function (err: unknown) {
        if (tryOnSeqRef.current !== seq) {
          return
        }
        let message = 'Có lỗi khi tạo ảnh thử đồ. Vui lòng thử lại với ảnh rõ nét hơn.'
        if (err instanceof Error && err.message.trim() !== '') {
          message = err.message
        }
        setTryOnError(message)
        setTryOnStatus(null)
        setIsGenerating(false)
      })
  }

  function handleTryOtherPhoto() {
    revokeBlobUrl(resultImageUrlRef.current)
    resultImageUrlRef.current = null
    setResultImageUrl(null)
    setTryOnError(null)
    setTryOnStatus(null)
    clearPersonImage()
  }

  function handleDownloadResult() {
    if (resultImageUrl === null) {
      return
    }
    let slugPart = productId
    if (product.slug !== undefined && product.slug !== '') {
      slugPart = product.slug
    }
    const filename = 'thu-do-' + slugPart + '.png'
    const anchor = document.createElement('a')
    anchor.href = resultImageUrl
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
  }

  const showLoading = isGenerating
  const showError = tryOnError !== null && isGenerating === false
  const showEmpty = resultImageUrl === null && isGenerating === false && tryOnError === null
  const showResultBody = resultImageUrl !== null && isGenerating === false && tryOnError === null

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-2rem)] max-w-7xl flex-col px-4 pt-24 pb-16">
      <Link
        to={'/product/' + productId}
        className="mb-4 inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-[13px] font-semibold text-zinc-500 transition hover:bg-sky-50 hover:text-[#17203a] dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
      >
        <ArrowLeft size={15} weight="bold" />
        <span>Quay lại trang sản phẩm</span>
      </Link>

      <h1 className="text-2xl font-extrabold tracking-tight text-[#17203a] md:text-[28px] dark:text-white">
        Thử đồ ảo
      </h1>
      <p className="mt-1.5 mb-4 max-w-[60ch] text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
        Mặc thử trang phục lên ảnh của bạn, ngay trên trang sản phẩm.
      </p>

      <div
        role="note"
        className="mb-6 flex items-start gap-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/80 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
      >
        <Info
          size={16}
          weight="fill"
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400"
        />
        <p>
          <span className="font-bold">Lưu ý:</span> Mô hình chỉ ghép ảnh 2D để hỗ trợ hình dung kiểu
          dáng chứ không đo đạc được kích thước/số đo vóc dáng thực tế của người mua để tư vấn size
          vừa vặn.
        </p>
      </div>

      <div className="grid flex-1 grid-cols-1 items-stretch gap-5 lg:grid-cols-3">
        {/* Cột 1 — Trang phục */}
        <section className={cn(CARD_CLASS, 'flex h-full flex-col gap-4 p-5')}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-extrabold text-[#17203a] dark:text-white">
              Trang phục
            </h2>
            {hasMultipleGarments && (
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {garmentUrls.length} ảnh
              </span>
            )}
          </div>

          <div className="flex min-h-[300px] flex-1 items-center justify-center overflow-hidden rounded-2xl border border-zinc-200/80 bg-zinc-50/80 p-3.5 dark:border-white/10 dark:bg-white/5">
            <img
              src={primaryTryOnImageUrl}
              alt={product.name ?? 'Ảnh trang phục'}
              onError={fallbackImageOnError}
              className="max-h-[440px] w-auto max-w-full rounded-lg object-contain"
            />
          </div>

          <div className="flex flex-col gap-2.5">
            <div>
              <p className="text-[15px] font-bold text-[#17203a] dark:text-white">
                {product.name ?? 'Trang phục'}
              </p>
              <p className="text-sm font-extrabold text-zinc-700 dark:text-zinc-200">
                {priceLabel(getMinPrice(product))}
              </p>
            </div>
            {hasMultipleGarments && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap gap-2.5">
                  {garmentUrls.map(function (gUrl, idx) {
                    const isSelected = idx === activeGarmentIndex
                    return (
                      <button
                        key={gUrl + '-' + idx}
                        type="button"
                        aria-label={'Chọn mẫu trang phục ' + (idx + 1)}
                        aria-pressed={isSelected}
                        onClick={function () {
                          setSelectedGarmentIndex(idx)
                        }}
                        className={cn(
                          'h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-xl border bg-white p-1 transition dark:bg-zinc-900',
                          FOCUS_RING_CLASS,
                          isSelected &&
                            'border-blue-600 ring-2 ring-blue-600 dark:border-sky-400 dark:ring-sky-400',
                          !isSelected &&
                            'border-zinc-200/80 opacity-75 hover:opacity-100 dark:border-white/15',
                        )}
                      >
                        <img
                          src={gUrl}
                          alt={'Mẫu trang phục ' + (idx + 1)}
                          onError={fallbackImageOnError}
                          className="h-full w-full object-contain"
                        />
                      </button>
                    )
                  })}
                </div>
                <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Chọn ảnh trang phục muốn thử — ảnh đang chọn sẽ được dùng khi tạo kết quả.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Cột 2 — Ảnh của bạn */}
        <section className={cn(CARD_CLASS, 'flex h-full flex-col gap-4 p-5')}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-extrabold text-[#17203a] dark:text-white">
              Ảnh của bạn
            </h2>
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              JPG hoặc PNG · tối đa 5 MB
            </span>
          </div>

          <div
            data-testid="tryon-dropzone"
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={cn(
              'flex min-h-[300px] flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed p-5 text-center transition',
              isDragging && 'border-blue-600 bg-sky-50/70 dark:border-sky-400 dark:bg-sky-500/10',
              !isDragging &&
                'border-zinc-300 bg-zinc-50/50 hover:border-blue-600/50 dark:border-white/15 dark:bg-white/[0.02]',
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              aria-label="Chọn ảnh toàn thân của bạn từ máy"
              onChange={handleFileChange}
              className="sr-only"
            />

            {previewUrl !== null && (
              <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-3">
                <img
                  src={previewUrl}
                  alt="Ảnh toàn thân bạn đã chọn"
                  className="min-h-0 w-auto max-w-full flex-1 rounded-2xl border border-zinc-200/80 object-contain shadow-xs dark:border-white/10"
                />
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={function () {
                      fileInputRef.current?.click()
                    }}
                    className={cn(secondaryButtonClass(), 'px-3.5 py-1.5 text-xs')}
                  >
                    Đổi ảnh khác
                  </button>
                  <button
                    type="button"
                    aria-label="Xoá ảnh cá nhân"
                    onClick={clearPersonImage}
                    className={cn(ghostButtonClass(), 'px-3 py-1.5 text-xs')}
                  >
                    Xoá ảnh
                  </button>
                </div>
                {fileNote !== null && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">{fileNote}</p>
                )}
              </div>
            )}

            {previewUrl === null && (
              <div className="flex flex-col items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-sky-500/15 dark:text-sky-300">
                  <UploadSimple size={24} weight="bold" />
                </span>
                <p className="text-sm font-bold text-[#17203a] dark:text-white">Kéo ảnh vào đây</p>
                <p className="max-w-[40ch] text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Nên dùng ảnh toàn thân, đứng thẳng, nền sáng và đủ ánh sáng — tránh ngược sáng
                  hoặc chụp xiên.
                </p>
                <button
                  type="button"
                  onClick={function () {
                    fileInputRef.current?.click()
                  }}
                  className={cn(secondaryButtonClass(), 'text-xs')}
                >
                  Chọn ảnh từ máy
                </button>
              </div>
            )}
          </div>

          {personImage?.status === 'error' && personImage.error !== undefined && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
            >
              {personImage.error}
            </p>
          )}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="tryon-extra-instruction"
              className="text-[13px] font-bold text-[#17203a] dark:text-white"
            >
              Chỉ dẫn thêm (không bắt buộc)
            </label>
            <textarea
              id="tryon-extra-instruction"
              value={extraInstruction}
              maxLength={200}
              rows={2}
              onChange={function (event) {
                setExtraInstruction(event.target.value)
              }}
              placeholder="vd: giữ nguyên quần jean và giày"
              className="w-full resize-none rounded-2xl border border-zinc-300 bg-white/80 px-3 py-2 text-xs text-[#17203a] outline-none placeholder:text-zinc-400 focus:border-blue-600 dark:border-white/15 dark:bg-white/10 dark:text-white dark:placeholder:text-zinc-500"
            />
            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Chỉ dẫn thêm chỉ ảnh hưởng ảnh thử đồ, không phải lệnh cứng.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={!canStartTryOn}
              onClick={handleStartTryOn}
              className={cn(
                'btn-primary flex w-full cursor-pointer items-center justify-center gap-2 rounded-full py-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50',
                FOCUS_RING_CLASS,
              )}
            >
              <span>Xem thử trên ảnh của tôi</span>
            </button>
            <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">{ctaNote}</p>
          </div>
        </section>

        {/* Cột 3 — Kết quả */}
        <section className={cn(CARD_CLASS, 'flex h-full flex-col gap-4 p-5')}>
          <div className="flex min-h-[30px] items-center justify-between gap-2">
            <h2 className="text-[15px] font-extrabold text-[#17203a] dark:text-white">Kết quả</h2>
            {showResultBody && previewUrl !== null && (
              <div className={segmentedTrackClass()}>
                <button
                  type="button"
                  aria-pressed={resultView === 'result'}
                  onClick={function () {
                    setResultView('result')
                  }}
                  className={segmentedItemClass(resultView === 'result')}
                >
                  Kết quả
                </button>
                <button
                  type="button"
                  aria-pressed={resultView === 'original'}
                  onClick={function () {
                    setResultView('original')
                  }}
                  className={segmentedItemClass(resultView === 'original')}
                >
                  Ảnh gốc
                </button>
              </div>
            )}
          </div>

          <div
            aria-live="polite"
            className="flex min-h-[300px] flex-1 flex-col items-center justify-center rounded-2xl border border-zinc-200/80 bg-zinc-50/60 p-5 dark:border-white/10 dark:bg-white/[0.02]"
          >
            {showLoading && (
              <div className="flex w-full max-w-sm flex-col items-center gap-3.5 text-center">
                <div
                  aria-hidden="true"
                  className="h-11 w-11 rounded-full border-[3px] border-blue-600/25 border-t-blue-600 motion-safe:animate-spin dark:border-sky-400/25 dark:border-t-sky-400"
                />
                <p className="text-sm font-bold text-[#17203a] dark:text-white">{loadingTitle}</p>
                <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {loadingSub}
                </p>
                {etaText !== null && (
                  <span className="rounded-full border border-zinc-200/90 bg-white/80 px-2.5 py-0.5 text-[11px] font-bold text-zinc-600 dark:border-white/15 dark:bg-white/10 dark:text-zinc-200">
                    {etaText}
                  </span>
                )}
                {progressPct !== null && (
                  <div className="w-full max-w-[280px]">
                    <progress
                      aria-label="Tiến trình tạo ảnh thử đồ"
                      value={progressPct}
                      max={100}
                      className="sr-only"
                    />
                    <div
                      aria-hidden="true"
                      className="h-2 w-full overflow-hidden rounded-full bg-zinc-200/80 dark:bg-white/10"
                    >
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#312e81] to-[#1d4ed8] motion-safe:transition-all motion-safe:duration-300 motion-safe:ease-linear"
                        style={{ width: progressPct + '%' }}
                      />
                    </div>
                  </div>
                )}
                {stepText !== null && (
                  <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                    {stepText}
                  </p>
                )}
              </div>
            )}

            {showError && (
              <div
                role="alert"
                className="w-full rounded-2xl border border-rose-200 bg-rose-50/90 p-4 text-left dark:border-rose-500/30 dark:bg-rose-500/10"
              >
                <div className="flex items-start gap-3">
                  <Warning size={19} weight="fill" className="mt-0.5 shrink-0 text-rose-500" />
                  <div className="flex flex-col gap-1">
                    <p className="text-[13px] font-extrabold text-rose-700 dark:text-rose-300">
                      Không tạo được ảnh thử đồ
                    </p>
                    <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                      {tryOnError}
                    </p>
                    <button
                      type="button"
                      onClick={handleStartTryOn}
                      className={cn(secondaryButtonClass(), 'mt-2 w-fit px-3.5 py-1.5 text-xs')}
                    >
                      <ArrowClockwise size={14} weight="bold" />
                      <span>Thử lại</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {showEmpty && (
              <div className="flex flex-col items-center gap-2.5 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-500 dark:bg-sky-500/10 dark:text-sky-300">
                  <ImageSquare size={22} weight="duotone" />
                </span>
                <p className="text-[13px] font-bold text-zinc-700 dark:text-zinc-200">
                  Chưa có ảnh kết quả
                </p>
                <p className="max-w-[42ch] text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Chọn ảnh của bạn rồi bấm &ldquo;Xem thử trên ảnh của tôi&rdquo; để nhận ảnh mặc
                  thử tại đây.
                </p>
              </div>
            )}

            {showResultBody && resultView === 'result' && (
              <img
                src={resultImageUrl}
                alt="Ảnh kết quả mặc thử"
                className="max-h-[440px] w-auto max-w-full rounded-2xl object-contain shadow-sm"
              />
            )}

            {showResultBody && resultView === 'original' && previewUrl !== null && (
              <img
                src={previewUrl}
                alt="Ảnh gốc bạn đã tải lên"
                className="max-h-[440px] w-auto max-w-full rounded-2xl object-contain shadow-sm"
              />
            )}
          </div>

          {showResultBody && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadResult}
                className={cn(secondaryButtonClass(), 'flex-1 py-2.5 text-xs')}
              >
                <DownloadSimple size={15} weight="bold" />
                <span>Tải ảnh xuống</span>
              </button>
              <button
                type="button"
                onClick={handleTryOtherPhoto}
                className={cn(ghostButtonClass(), 'flex-1 text-xs')}
              >
                Thử với ảnh khác
              </button>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
