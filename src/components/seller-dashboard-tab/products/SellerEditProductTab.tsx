import { useState, useEffect } from 'react'

import { useListCategories } from '@generated/endpoints/categories/categories'
import {
  getInventoryQueryKey,
  getListProductsQueryKey,
} from '@generated/endpoints/seller-products-inventory/seller-products-inventory'
import {
  getGetAuditLogsQueryKey,
  getGetDetailQueryKey,
  useGetAuditLogs,
  useGetDetail,
  useToggleStatus,
  useUpdate1,
} from '@generated/endpoints/shop-products/shop-products'
import { useMine } from '@generated/endpoints/shops/shops'
import {
  ArrowLeft,
  FloppyDisk,
  ClockCounterClockwise,
  Eye,
  EyeSlash,
  WarningCircle,
  Plus,
  Trash,
  Lightning,
  Copy,
  SpinnerGap,
  X,
  Info,
  LockKey,
} from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'

import Modal from '@/components/Modal'
import ProductMediaUploader, {
  type ProductMediaItem,
  type ProductMediaValue,
} from '@/components/seller/ProductMediaUploader'
import RichTextEditor from '@/components/ui/RichTextEditor'
import { takeData } from '@/lib/api/apiAdapters'
import { ApiError } from '@/lib/api/apiFetch'
import { formatDateTime, formatNumberWithDots, parseNumberFromDots } from '@/lib/format'
import { notify } from '@/lib/notifications'
import {
  cn,
  FOCUS_RING_CLASS,
  PANEL_CLASS,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/lib/ui/styles'

import type { ImageItemRequest } from '@generated/model/imageItemRequest'
import type { ProductAuditLogResponse } from '@generated/model/productAuditLogResponse'
import type { UpdateProductRequest } from '@generated/model/updateProductRequest'
import type { UpdateVariantRequest } from '@generated/model/updateVariantRequest'

interface Props {
  shopId: string
  productId: string
  onBack: () => void
}

interface EditableVariantRow {
  keyId: string
  id: string | null
  sku: string
  size: string
  color: string
  price: number
  compareAtPrice: number | null
  stockQuantity: number
  isDefault: boolean
}

function renderActionBadge(action: string) {
  let label = action
  let colorClass =
    'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-white/10 dark:text-zinc-300 dark:border-white/15'

  if (action === 'CREATE_PRODUCT') {
    label = 'Tạo sản phẩm'
    colorClass =
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
  } else if (action === 'UPDATE_PRODUCT') {
    label = 'Cập nhật thông tin'
    colorClass =
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800'
  } else if (action === 'TOGGLE_STATUS') {
    label = 'Ẩn / Hiện sản phẩm'
    colorClass =
      'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-400 dark:border-purple-800'
  } else if (action === 'BULK_IMPORT') {
    label = 'Nhập hàng loạt'
    colorClass =
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800'
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${colorClass}`}
    >
      {label}
    </span>
  )
}

export default function SellerEditProductTab({ shopId, productId, onBack }: Props) {
  const queryClient = useQueryClient()

  // Queries
  const productQuery = useGetDetail(shopId, productId, {
    query: { enabled: shopId !== '' && productId !== '' },
  })
  const categoriesQuery = useListCategories()
  const mineShopsQuery = useMine()
  let isShopUntrusted = false
  if (mineShopsQuery.data !== undefined) {
    const currentShop = takeData(mineShopsQuery.data).find(function (shop) {
      return shop.id === shopId
    })
    isShopUntrusted = currentShop !== undefined && currentShop.isTrusted !== true
  }

  // State
  const [initialized, setInitialized] = useState(false)
  const [showAuditModal, setShowAuditModal] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isTogglingStatus, setIsTogglingStatus] = useState(false)

  // 1. Basic info
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [status, setStatus] = useState('ACTIVE')
  const [description, setDescription] = useState('')

  // 2. Media — item = {uploadId, url}: ảnh cũ echo uploadId từ ImageResponse để giữ nguyên khi lưu
  const [images, setImages] = useState<ProductMediaItem[]>([])
  const [video, setVideo] = useState<ProductMediaValue | null>(null)
  const [tryOnEnabled, setTryOnEnabled] = useState(false)
  const [garments, setGarments] = useState<ProductMediaItem[]>([])

  // 3. Variants
  const [variants, setVariants] = useState<EditableVariantRow[]>([])

  // Bulk Apply state
  const [bulkTarget, setBulkTarget] = useState<string>('ALL')
  const [bulkPrice, setBulkPrice] = useState('199.000')
  const [bulkCompareAtPrice, setBulkCompareAtPrice] = useState('250.000')
  const [bulkStock, setBulkStock] = useState('50')

  // 4. Specifications & Dimensions
  const [material, setMaterial] = useState('')
  const [origin, setOrigin] = useState('')
  const [careInstructions, setCareInstructions] = useState('')
  const [sizeGuide, setSizeGuide] = useState('')
  const [weightGrams, setWeightGrams] = useState(300)
  const [lengthCm, setLengthCm] = useState(20)
  const [widthCm, setWidthCm] = useState(15)
  const [heightCm, setHeightCm] = useState(5)

  // Audit Logs Query
  const auditLogsQuery = useGetAuditLogs(shopId, productId, {
    query: { enabled: showAuditModal && shopId !== '' && productId !== '' },
  })

  // Prefill state once product details are loaded
  useEffect(
    function () {
      if (productQuery.data === undefined || initialized === true) {
        return
      }

      const p = takeData(productQuery.data)
      /* eslint-disable react/set-state-in-effect -- prefill form từ dữ liệu server khi query xong; chạy đúng 1 lần per mount (guard `initialized`) */
      setName(p.name ?? '')
      setSlug(p.slug ?? '')
      setCategoryId(p.categoryId ?? '')
      setStatus(p.status ?? 'ACTIVE')
      setDescription(p.description ?? '')

      const mediaItems: ProductMediaItem[] = []
      if (p.images !== undefined && p.images !== null) {
        for (const img of p.images) {
          if (img.url !== undefined && img.url !== '') {
            mediaItems.push({ uploadId: img.uploadId ?? '', url: img.url })
          }
        }
      }
      setImages(mediaItems)

      let prefilledVideo: ProductMediaValue | null = null
      if (p.videoUrl !== undefined && p.videoUrl !== null) {
        prefilledVideo = { uploadId: p.videoUploadId ?? null, url: p.videoUrl }
      }
      setVideo(prefilledVideo)
      const prefilledGarments: ProductMediaItem[] = []
      if (p.garments !== undefined && p.garments !== null && p.garments.length > 0) {
        for (const g of p.garments) {
          if (
            g.uploadId !== undefined &&
            g.uploadId !== '' &&
            g.url !== undefined &&
            g.url !== ''
          ) {
            prefilledGarments.push({ uploadId: g.uploadId, url: g.url })
          }
        }
      } else if (
        p.garmentUrl !== undefined &&
        p.garmentUrl !== null &&
        p.garmentUploadId !== undefined &&
        p.garmentUploadId !== null &&
        p.garmentUploadId !== ''
      ) {
        prefilledGarments.push({ uploadId: p.garmentUploadId, url: p.garmentUrl })
      }
      setGarments(prefilledGarments)
      setTryOnEnabled(p.tryOnEnabled === true)

      setMaterial(p.material ?? '')
      setOrigin(p.origin ?? '')
      setCareInstructions(p.careInstructions ?? '')
      setSizeGuide(p.sizeGuide ?? '')

      setWeightGrams(p.weightGrams ?? 300)
      setLengthCm(p.lengthCm ?? 20)
      setWidthCm(p.widthCm ?? 15)
      setHeightCm(p.heightCm ?? 5)

      const initialVariants: EditableVariantRow[] = []
      if (p.variants !== undefined && p.variants !== null) {
        for (const v of p.variants) {
          initialVariants.push({
            keyId: v.id ?? `v-${Date.now()}-${Math.random()}`,
            id: v.id ?? null,
            sku: v.sku ?? '',
            size: v.size ?? '',
            color: v.color ?? '',
            price: v.price ?? 0,
            compareAtPrice: v.compareAtPrice ?? null,
            stockQuantity: v.stockQuantity ?? 0,
            isDefault: v.defaultVariant === true,
          })
        }
      }
      setVariants(initialVariants)
      setInitialized(true)
      /* eslint-enable react/set-state-in-effect -- hết vùng prefill */
    },
    [productQuery.data, initialized],
  )

  const updateMutation = useUpdate1({
    mutation: {
      onSuccess: function (resp) {
        void queryClient.invalidateQueries({ queryKey: getListProductsQueryKey(shopId) })
        void queryClient.invalidateQueries({
          queryKey: getGetDetailQueryKey(shopId, productId),
        })
        void queryClient.invalidateQueries({
          queryKey: getGetAuditLogsQueryKey(shopId, productId),
        })
        void queryClient.invalidateQueries({ queryKey: getInventoryQueryKey(shopId) })
        setIsSaving(false)
        if (resp.data.status === 'PENDING' && status !== 'PENDING') {
          setStatus('PENDING')
          notify.success(
            'Đã lưu. Sản phẩm chuyển về chờ duyệt và sẽ hiển thị lại sau khi được phê duyệt.',
          )
          return
        }
        notify.success('Cập nhật sản phẩm thành công!')
      },
      onError: function (err: unknown) {
        setIsSaving(false)
        if (err instanceof ApiError) {
          setErrorMessage(err.message)
        } else {
          setErrorMessage('Không thể lưu sản phẩm. Vui lòng thử lại.')
        }
        notify.fromError(err, undefined, 'Không thể lưu sản phẩm. Vui lòng thử lại.')
      },
    },
  })

  const toggleStatusMutation = useToggleStatus({
    mutation: {
      onSuccess: function (resp) {
        void queryClient.invalidateQueries({ queryKey: getListProductsQueryKey(shopId) })
        void queryClient.invalidateQueries({
          queryKey: getGetDetailQueryKey(shopId, productId),
        })
        void queryClient.invalidateQueries({
          queryKey: getGetAuditLogsQueryKey(shopId, productId),
        })
        setIsTogglingStatus(false)
        if (resp.data.status !== undefined && resp.data.status !== null) {
          setStatus(String(resp.data.status))
        }
        notify.success('Đã chuyển đổi trạng thái sản phẩm thành công!')
      },
      onError: function (err: unknown) {
        setIsTogglingStatus(false)
        if (err instanceof ApiError) {
          setErrorMessage(err.message)
        } else {
          setErrorMessage('Không thể chuyển đổi trạng thái.')
        }
        notify.fromError(err, undefined, 'Không thể chuyển đổi trạng thái.')
      },
    },
  })

  function handleToggleStatus() {
    setIsTogglingStatus(true)
    setErrorMessage(null)
    toggleStatusMutation.mutate({ shopId, id: productId })
  }

  function handleSetDefaultVariant(keyId: string) {
    setVariants(function (prev) {
      return prev.map(function (item) {
        let isDefault = false
        if (item.keyId === keyId) {
          isDefault = true
        }
        return {
          ...item,
          isDefault,
        }
      })
    })
  }

  function handleUpdateVariantField(
    keyId: string,
    field: keyof EditableVariantRow,
    value: string | number | null,
  ) {
    setVariants(function (prev) {
      return prev.map(function (item) {
        if (item.keyId === keyId) {
          return {
            ...item,
            [field]: value,
          }
        }
        return item
      })
    })
  }

  function handleAddNewVariant() {
    const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase()
    const newSku = `SP-VAR-${randomSuffix}`
    const isFirst = variants.length === 0

    const newRow: EditableVariantRow = {
      keyId: `new-${Date.now()}-${randomSuffix}`,
      id: null,
      sku: newSku,
      size: 'Freesize',
      color: 'Mặc định',
      price: 199000,
      compareAtPrice: 250000,
      stockQuantity: 50,
      isDefault: isFirst,
    }
    setVariants(function (prev) {
      return [...prev, newRow]
    })
  }

  function handleRemoveVariant(keyId: string) {
    if (variants.length <= 1) {
      notify.warning('Sản phẩm phải có ít nhất 1 biến thể.')
      return
    }
    const target = variants.find(function (v) {
      return v.keyId === keyId
    })
    if (target !== undefined && target.id !== null) {
      notify.warning(
        'Biến thể đã có trên hệ thống. Bạn có thể cập nhật tồn kho về 0 thay vì xóa trực tiếp.',
      )
      return
    }
    setVariants(function (prev) {
      const next = prev.filter(function (v) {
        return v.keyId !== keyId
      })
      const hasDefault = next.some(function (v) {
        return v.isDefault
      })
      if (!hasDefault && next.length > 0) {
        next[0].isDefault = true
      }
      return next
    })
  }

  function handleApplyBulk() {
    const parsedPrice = parseNumberFromDots(bulkPrice)
    const parsedCompare = parseNumberFromDots(bulkCompareAtPrice)
    const parsedStock = parseInt(bulkStock, 10)

    setVariants(function (prev) {
      return prev.map(function (v) {
        let shouldApply = false
        if (bulkTarget === 'ALL') {
          shouldApply = true
        } else if (bulkTarget === v.color) {
          shouldApply = true
        }

        if (shouldApply) {
          let updatedPrice = v.price
          if (parsedPrice !== null && !isNaN(parsedPrice)) {
            updatedPrice = parsedPrice
          }

          let updatedCompare = v.compareAtPrice
          if (parsedCompare !== null && !isNaN(parsedCompare)) {
            updatedCompare = parsedCompare
          }

          let updatedStock = v.stockQuantity
          if (!isNaN(parsedStock) && parsedStock >= 0) {
            updatedStock = parsedStock
          }

          return {
            ...v,
            price: updatedPrice,
            compareAtPrice: updatedCompare,
            stockQuantity: updatedStock,
          }
        }
        return v
      })
    })

    notify.success('Đã áp dụng thông số hàng loạt cho các biến thể được chọn!')
  }

  function handleSave() {
    setErrorMessage(null)

    if (name.trim() === '') {
      setErrorMessage('Vui lòng nhập tên sản phẩm.')
      return
    }

    if (name.trim().length < 5) {
      setErrorMessage('Tên sản phẩm phải có ít nhất 5 ký tự.')
      return
    }

    if (name.trim().length > 300) {
      setErrorMessage('Tên sản phẩm không được vượt quá 300 ký tự.')
      return
    }

    if (categoryId === '') {
      setErrorMessage('Vui lòng chọn danh mục cho sản phẩm.')
      return
    }

    if (variants.length === 0) {
      setErrorMessage('Sản phẩm phải có ít nhất 1 biến thể.')
      return
    }

    const defaultCount = variants.filter(function (v) {
      return v.isDefault
    }).length

    if (defaultCount !== 1) {
      setErrorMessage('Vui lòng chọn đúng 1 biến thể mặc định.')
      return
    }

    // Check variant values
    for (const v of variants) {
      if (v.sku.trim() === '') {
        setErrorMessage('Tất cả các biến thể phải có mã SKU hợp lệ.')
        return
      }
      if (v.size.trim() === '') {
        setErrorMessage(`Vui lòng nhập kích cỡ cho biến thể SKU "${v.sku}".`)
        return
      }
      if (v.color.trim() === '') {
        setErrorMessage(`Vui lòng nhập màu sắc cho biến thể SKU "${v.sku}".`)
        return
      }
      if (v.price <= 0) {
        setErrorMessage(`Giá bán của biến thể SKU "${v.sku}" phải lớn hơn 0.`)
        return
      }
      if (v.compareAtPrice !== null && v.compareAtPrice < v.price) {
        setErrorMessage(`Giá gốc của biến thể SKU "${v.sku}" không được nhỏ hơn giá bán.`)
        return
      }
      if (v.stockQuantity < 0) {
        setErrorMessage(`Tồn kho của biến thể SKU "${v.sku}" không được âm.`)
        return
      }
    }

    if (weightGrams <= 0 || lengthCm <= 0 || widthCm <= 0 || heightCm <= 0) {
      setErrorMessage('Thông số kiện hàng (cân nặng, dài, rộng, cao) phải lớn hơn 0.')
      return
    }

    const validGarments = garments.filter(function (g) {
      return g.uploadId.trim() !== ''
    })

    if (tryOnEnabled === true && validGarments.length === 0) {
      setErrorMessage(
        'Ảnh garment (trải phẳng trên nền trắng) là bắt buộc khi bật tính năng thử đồ ảo.',
      )
      return
    }

    setIsSaving(true)

    const mappedImages: ImageItemRequest[] = images.map(function (item, idx) {
      return {
        uploadId: item.uploadId,
        sortOrder: idx,
      }
    })

    const mappedVariants: UpdateVariantRequest[] = variants.map(function (v) {
      let variantId: string | undefined = undefined
      if (v.id !== null && v.id !== '') {
        variantId = v.id
      }
      return {
        id: variantId,
        sku: v.sku.trim(),
        size: v.size.trim(),
        color: v.color.trim(),
        price: v.price,
        compareAtPrice: v.compareAtPrice,
        stockQuantity: v.stockQuantity,
        defaultVariant: v.isDefault,
      }
    })

    let requestStatus: string | undefined = undefined
    if (status === 'ACTIVE' || status === 'HIDDEN') {
      requestStatus = status
    }

    // Video/garment luôn gửi kèm ý định: echo id = giữ nguyên, id mới = đổi, null = xoá
    let videoUploadId: string | null = null
    if (video !== null) {
      videoUploadId = video.uploadId
    }
    const garmentUploadIds = validGarments.map(function (g) {
      return g.uploadId
    })
    let garmentUploadId: string | null = null
    if (garmentUploadIds.length > 0 && garmentUploadIds[0] !== undefined) {
      garmentUploadId = garmentUploadIds[0]
    }

    const requestData: UpdateProductRequest = {
      name: name.trim(),
      description: description.trim(),
      categoryId: categoryId,
      status: requestStatus,
      images: mappedImages,
      videoUploadId,
      garmentUploadId,
      garmentUploadIds,
      tryOnEnabled: tryOnEnabled,
      material: material.trim(),
      origin: origin.trim(),
      careInstructions: careInstructions.trim(),
      sizeGuide: sizeGuide.trim(),
      weightGrams: weightGrams,
      lengthCm: lengthCm,
      widthCm: widthCm,
      heightCm: heightCm,
      variants: mappedVariants,
    }

    updateMutation.mutate({
      shopId,
      id: productId,
      data: requestData,
    })
  }

  // Categories map
  let categoriesList: { id: string; name: string }[] = []
  if (categoriesQuery.data !== undefined) {
    categoriesList = takeData(categoriesQuery.data).map(function (c) {
      return { id: c.id ?? '', name: c.name ?? '' }
    })
  }

  // Extract distinct colors for bulk filter
  const distinctColors: string[] = []
  for (const v of variants) {
    if (v.color.trim() !== '' && !distinctColors.includes(v.color.trim())) {
      distinctColors.push(v.color.trim())
    }
  }

  // Audit Logs list
  let auditLogs: ProductAuditLogResponse[] = []
  if (auditLogsQuery.data !== undefined) {
    auditLogs = takeData(auditLogsQuery.data)
  }

  if (productQuery.isPending) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-zinc-500">
        <SpinnerGap size={36} weight="bold" className="animate-spin text-indigo-600" />
        <p className="mt-3 text-sm font-semibold">Đang tải thông tin sản phẩm...</p>
      </div>
    )
  }

  if (productQuery.isError) {
    return (
      <div className="mx-auto max-w-2xl py-24 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400">
          <WarningCircle size={32} weight="bold" />
        </div>
        <h3 className="mt-4 text-base font-bold text-zinc-900 dark:text-white">
          Không tìm thấy thông tin sản phẩm
        </h3>
        <p className="mt-2 text-xs text-zinc-500">
          Sản phẩm có thể đã bị xóa hoặc bạn không có quyền truy cập gian hàng này.
        </p>
        <button
          type="button"
          onClick={onBack}
          className={cn(primaryButtonClass(), 'mt-6 rounded-full px-5 py-2.5 text-xs font-bold')}
        >
          Quay lại danh sách sản phẩm
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-20">
      {/* Error Message banner */}
      {errorMessage !== null && (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-bold text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-400">
          <div className="flex items-center gap-2">
            <WarningCircle size={18} weight="fill" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            aria-label="Đóng thông báo lỗi"
            onClick={function () {
              setErrorMessage(null)
            }}
            className="rounded-full p-1 hover:bg-red-200/50 dark:hover:bg-red-900/40"
          >
            <X size={14} weight="bold" />
          </button>
        </div>
      )}

      {isShopUntrusted && (status === 'ACTIVE' || status === 'HIDDEN') && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300">
          <Info size={20} weight="fill" className="shrink-0 text-amber-600" />
          <span>
            Đổi tên, mô tả, danh mục, thông tin chi tiết hoặc thêm ảnh, video mới sẽ đưa sản phẩm về
            trạng thái chờ duyệt và tạm ngừng bán. Đổi giá và tồn kho không cần duyệt lại.
          </span>
        </div>
      )}

      {/* Top Bar Header */}
      <div className={cn(PANEL_CLASS, 'flex flex-wrap items-center justify-between gap-4 p-6')}>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            aria-label="Quay lại danh sách sản phẩm"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-zinc-300 text-zinc-600 transition hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/10"
            title="Quay lại danh sách"
          >
            <ArrowLeft size={18} weight="bold" />
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-bold text-[#17203a] dark:text-white">
                Chỉnh sửa sản phẩm
              </h2>
              {status === 'ACTIVE' && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Đang bán (ACTIVE)
                </span>
              )}
              {status === 'HIDDEN' && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-bold text-zinc-600 dark:border-white/15 dark:bg-white/10 dark:text-zinc-300">
                  <EyeSlash size={12} weight="bold" />
                  Tạm ẩn (HIDDEN)
                </span>
              )}
              {status === 'PENDING' && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                  Chờ duyệt (PENDING)
                </span>
              )}
              {status !== 'ACTIVE' && status !== 'HIDDEN' && status !== 'PENDING' && (
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                  {status}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Cập nhật thông tin chi tiết, biến thể, hình ảnh & media và quản lý trạng thái hiển
              thị.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Audit Logs button */}
          <button
            type="button"
            onClick={function () {
              setShowAuditModal(true)
            }}
            className={cn(secondaryButtonClass(), 'px-4 py-2 text-xs')}
          >
            <ClockCounterClockwise size={16} weight="bold" />
            Lịch sử chỉnh sửa
          </button>

          {/* Quick Toggle Status */}
          {(status === 'ACTIVE' || status === 'HIDDEN') && (
            <button
              type="button"
              disabled={isTogglingStatus}
              onClick={handleToggleStatus}
              className={cn(secondaryButtonClass(), 'px-4 py-2 text-xs')}
            >
              {isTogglingStatus && <SpinnerGap size={14} weight="bold" className="animate-spin" />}
              {!isTogglingStatus && status === 'ACTIVE' && <EyeSlash size={16} weight="bold" />}
              {!isTogglingStatus && status !== 'ACTIVE' && <Eye size={16} weight="bold" />}
              {status === 'ACTIVE' && <span>Tạm ẩn sản phẩm</span>}
              {status !== 'ACTIVE' && <span>Mở bán lại</span>}
            </button>
          )}

          {/* Save Button */}
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className={cn(
              primaryButtonClass(),
              'flex items-center gap-2 rounded-full px-5 py-2 text-xs font-bold shadow-md disabled:opacity-50',
            )}
          >
            {isSaving && <SpinnerGap size={14} weight="bold" className="animate-spin" />}
            {!isSaving && <FloppyDisk size={16} weight="bold" />}
            <span>Lưu thay đổi</span>
          </button>
        </div>
      </div>

      {/* Sticky Section Quick-Jump Bar */}
      <nav
        aria-label="Chuyển nhanh mục chỉnh sửa sản phẩm"
        className="sticky top-20 z-20 flex items-center gap-1.5 overflow-x-auto rounded-full border border-zinc-200/90 bg-white/95 p-1.5 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-[#11182a]/95"
      >
        {[
          { id: 'edit-sec-basic', label: '1. Thông tin cơ bản' },
          { id: 'edit-sec-media', label: '2. Hình ảnh & Video' },
          { id: 'edit-sec-variants', label: '3. Biến thể & Tồn kho' },
          { id: 'edit-sec-shipping', label: '4. Thuộc tính & Đóng gói' },
        ].map(function (sec) {
          return (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              className={cn(
                'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold text-zinc-600 transition hover:bg-sky-50 hover:text-blue-700 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-sky-300',
                FOCUS_RING_CLASS,
              )}
            >
              {sec.label}
            </a>
          )
        })}
      </nav>

      {/* Section 1: Thông tin cơ bản */}
      <section id="edit-sec-basic" className={cn(PANEL_CLASS, 'scroll-mt-36 p-6')}>
        <h3 className="border-b border-zinc-100 pb-3 text-sm font-bold tracking-wider text-zinc-900 uppercase dark:border-white/10 dark:text-white">
          1. Thông tin cơ bản
        </h3>

        <div className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="editProductName"
              className="block text-xs font-bold text-zinc-800 dark:text-zinc-200"
            >
              Tên sản phẩm <span className="text-red-500">*</span>
            </label>
            <input
              id="editProductName"
              type="text"
              value={name}
              onChange={function (e) {
                setName(e.target.value)
              }}
              placeholder="Nhập tên sản phẩm thời trang..."
              className="mt-1.5 w-full rounded-full border border-zinc-300 bg-white/85 px-4 py-2.5 text-xs outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {/* Slug readonly */}
            <div>
              <label
                htmlFor="editProductSlug"
                className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-200"
              >
                <LockKey size={13} weight="bold" className="text-zinc-400" />
                Đường dẫn tĩnh (Slug)
              </label>
              <div className="mt-1.5 flex items-center rounded-full border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs text-zinc-500 dark:border-white/10 dark:bg-white/5 dark:text-zinc-400">
                <input
                  id="editProductSlug"
                  type="text"
                  readOnly
                  value={slug}
                  className="w-full cursor-default bg-transparent outline-none"
                />
                <button
                  type="button"
                  onClick={function () {
                    void navigator.clipboard.writeText(slug)
                    notify.success('Đã sao chép đường dẫn slug!')
                  }}
                  aria-label="Sao chép slug"
                  title="Sao chép slug"
                  className="ml-2 cursor-pointer text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <Copy size={14} weight="bold" />
                </button>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">
                Slug cố định để giữ thứ hạng tìm kiếm và SEO sản phẩm.
              </p>
            </div>

            {/* Category dropdown */}
            <div>
              <label
                htmlFor="editProductCategory"
                className="block text-xs font-bold text-zinc-800 dark:text-zinc-200"
              >
                Ngành hàng / Danh mục <span className="text-rose-500">*</span>
              </label>
              <select
                id="editProductCategory"
                value={categoryId}
                onChange={function (e) {
                  setCategoryId(e.target.value)
                }}
                className="mt-1.5 w-full rounded-full border border-zinc-300 bg-white/85 px-4 py-2.5 text-xs outline-none focus:border-blue-600 dark:border-white/15 dark:bg-[#0a0f1e] dark:text-white"
              >
                <option value="">-- Chọn danh mục --</option>
                {categoriesList.map(function (cat) {
                  return (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  )
                })}
              </select>
            </div>

            {/* Status select */}
            <div>
              <label
                htmlFor="editProductStatus"
                className="block text-xs font-bold text-zinc-800 dark:text-zinc-200"
              >
                Trạng thái hiển thị
              </label>
              <select
                id="editProductStatus"
                value={status}
                disabled={status !== 'ACTIVE' && status !== 'HIDDEN'}
                onChange={function (e) {
                  setStatus(e.target.value)
                }}
                className="mt-1.5 w-full rounded-full border border-zinc-300 bg-white/85 px-4 py-2.5 text-xs outline-none focus:border-blue-600 dark:border-white/15 dark:bg-[#0a0f1e] dark:text-white"
              >
                <option value="ACTIVE">ACTIVE - Đang bán công khai</option>
                <option value="HIDDEN">HIDDEN - Tạm ẩn khỏi sàn</option>
                {status === 'PENDING' && <option value="PENDING">PENDING - Chờ duyệt</option>}
                {status === 'BANNED' && <option value="BANNED">BANNED - Bị gỡ</option>}
              </select>
            </div>
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="editProductDesc"
              className="block text-xs font-bold text-zinc-800 dark:text-zinc-200"
            >
              Mô tả chi tiết sản phẩm
            </label>
            <div className="mt-1.5">
              <RichTextEditor
                id="editProductDesc"
                value={description}
                onChange={setDescription}
                rows={7}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Media Uploader */}
      <section id="edit-sec-media" className="scroll-mt-36">
        <ProductMediaUploader
          images={images}
          onImagesChange={setImages}
          video={video}
          onVideoChange={setVideo}
          tryOnEnabled={tryOnEnabled}
          onTryOnToggle={setTryOnEnabled}
          garments={garments}
          onGarmentsChange={setGarments}
        />
      </section>

      {/* Section 3: Quản lý biến thể & Tồn kho */}
      <section id="edit-sec-variants" className={cn(PANEL_CLASS, 'scroll-mt-36 p-6')}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4 dark:border-white/10">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold tracking-wider text-[#17203a] uppercase dark:text-white">
                3. Quản lý biến thể & tồn kho
              </h3>
              <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:bg-sky-500/20 dark:text-sky-300">
                {variants.length} biến thể
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Cập nhật giá bán, giá so sánh và số lượng tồn kho theo từng kích cỡ & màu sắc.
            </p>
          </div>

          <button
            type="button"
            onClick={handleAddNewVariant}
            className="flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-bold text-blue-700 transition hover:bg-sky-100 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25"
          >
            <Plus size={14} weight="bold" />
            Thêm biến thể mới
          </button>
        </div>

        {/* Công cụ Áp dụng hàng loạt (Bulk Apply Bar) */}
        <div className="mt-4 rounded-2xl border border-zinc-200/80 bg-zinc-50/80 p-4 dark:border-white/10 dark:bg-white/5">
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-800 dark:text-zinc-200">
            <Lightning size={16} weight="bold" className="text-blue-700 dark:text-sky-300" />
            <span>Công cụ áp dụng hàng loạt (Bulk Apply):</span>
          </div>

          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="editBulkTarget"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400"
              >
                Áp dụng cho
              </label>
              <select
                id="editBulkTarget"
                value={bulkTarget}
                onChange={function (e) {
                  setBulkTarget(e.target.value)
                }}
                className="mt-1 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-bold outline-none focus:border-blue-600 dark:border-white/15 dark:bg-[#0a0f1e] dark:text-white"
              >
                <option value="ALL">Tất cả {variants.length} biến thể</option>
                {distinctColors.map(function (c) {
                  return (
                    <option key={c} value={c}>
                      Chỉ màu: {c}
                    </option>
                  )
                })}
              </select>
            </div>

            <div>
              <label
                htmlFor="editBulkPrice"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400"
              >
                Giá bán (₫)
              </label>
              <input
                id="editBulkPrice"
                type="text"
                placeholder="VD: 199.000"
                value={bulkPrice}
                onChange={function (e) {
                  const num = parseNumberFromDots(e.target.value)
                  if (num !== null) {
                    setBulkPrice(formatNumberWithDots(num))
                  } else {
                    setBulkPrice('')
                  }
                }}
                className="mt-1 w-32 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-bold outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10"
              />
            </div>

            <div>
              <label
                htmlFor="editBulkCompareAtPrice"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400"
              >
                Giá gốc (₫)
              </label>
              <input
                id="editBulkCompareAtPrice"
                type="text"
                placeholder="VD: 250.000"
                value={bulkCompareAtPrice}
                onChange={function (e) {
                  const num = parseNumberFromDots(e.target.value)
                  if (num !== null) {
                    setBulkCompareAtPrice(formatNumberWithDots(num))
                  } else {
                    setBulkCompareAtPrice('')
                  }
                }}
                className="mt-1 w-32 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-bold outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10"
              />
            </div>

            <div>
              <label
                htmlFor="editBulkStock"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400"
              >
                Số lượng tồn
              </label>
              <input
                id="editBulkStock"
                type="number"
                min="0"
                placeholder="VD: 50"
                value={bulkStock}
                onChange={function (e) {
                  setBulkStock(e.target.value)
                }}
                className="mt-1 w-24 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-bold outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10"
              />
            </div>

            <button
              type="button"
              onClick={handleApplyBulk}
              className={cn(
                primaryButtonClass(),
                'flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold shadow-xs',
              )}
            >
              <Lightning size={14} weight="bold" />
              Áp dụng hàng loạt
            </button>
          </div>
        </div>

        {/* Bảng danh sách biến thể */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-100 text-[11px] font-bold text-zinc-400 uppercase dark:border-white/10">
                <th scope="col" className="w-14 pb-3 pl-2 text-center">
                  Mặc định
                </th>
                <th scope="col" className="w-32 pb-3">
                  Màu sắc
                </th>
                <th scope="col" className="w-28 pb-3">
                  Kích cỡ
                </th>
                <th scope="col" className="w-44 pb-3">
                  Mã SKU
                </th>
                <th scope="col" className="w-36 pb-3">
                  Giá bán (₫)
                </th>
                <th scope="col" className="w-36 pb-3">
                  Giá gốc (₫)
                </th>
                <th scope="col" className="w-28 pb-3">
                  Tồn kho
                </th>
                <th scope="col" className="w-16 pr-2 pb-3 text-right">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
              {variants.map(function (v) {
                return (
                  <tr key={v.keyId} className="hover:bg-zinc-50/50 dark:hover:bg-white/5">
                    <td className="py-2.5 pl-2 text-center">
                      <input
                        type="radio"
                        name="defaultVariantGroup"
                        checked={v.isDefault}
                        onChange={function () {
                          handleSetDefaultVariant(v.keyId)
                        }}
                        aria-label={`Chọn biến thể ${v.sku} làm mặc định`}
                        title="Chọn làm biến thể mặc định"
                        className="h-4 w-4 accent-blue-600"
                      />
                    </td>

                    <td className="py-2.5 pr-2">
                      <input
                        type="text"
                        value={v.color}
                        onChange={function (e) {
                          handleUpdateVariantField(v.keyId, 'color', e.target.value)
                        }}
                        aria-label="Màu sắc"
                        placeholder="VD: Trắng"
                        className="w-full rounded-full border border-zinc-300 px-3 py-1.5 text-xs font-semibold outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10"
                      />
                    </td>

                    <td className="py-2.5 pr-2">
                      <input
                        type="text"
                        value={v.size}
                        onChange={function (e) {
                          handleUpdateVariantField(v.keyId, 'size', e.target.value)
                        }}
                        aria-label="Kích cỡ"
                        placeholder="VD: M, L"
                        className="w-full rounded-full border border-zinc-300 px-3 py-1.5 text-xs font-semibold outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10"
                      />
                    </td>

                    <td className="py-2.5 pr-2">
                      <input
                        type="text"
                        value={v.sku}
                        onChange={function (e) {
                          handleUpdateVariantField(v.keyId, 'sku', e.target.value)
                        }}
                        aria-label="Mã SKU"
                        placeholder="SKU"
                        className="w-full rounded-full border border-zinc-300 px-3 py-1.5 font-mono text-xs font-bold outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10"
                      />
                    </td>

                    <td className="py-2.5 pr-2">
                      <input
                        type="text"
                        value={formatNumberWithDots(v.price)}
                        onChange={function (e) {
                          const num = parseNumberFromDots(e.target.value)
                          let val = 0
                          if (num !== null) {
                            val = num
                          }
                          handleUpdateVariantField(v.keyId, 'price', val)
                        }}
                        aria-label="Giá bán"
                        className="w-full rounded-full border border-zinc-300 px-3 py-1.5 text-xs font-bold text-[#17203a] outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10 dark:text-white"
                      />
                    </td>

                    <td className="py-2.5 pr-2">
                      <input
                        type="text"
                        value={formatNumberWithDots(v.compareAtPrice)}
                        onChange={function (e) {
                          const num = parseNumberFromDots(e.target.value)
                          handleUpdateVariantField(v.keyId, 'compareAtPrice', num)
                        }}
                        aria-label="Giá gốc"
                        placeholder="Không có"
                        className="w-full rounded-full border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-500 outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10 dark:text-zinc-400"
                      />
                    </td>

                    <td className="py-2.5 pr-2">
                      <input
                        type="number"
                        min="0"
                        value={v.stockQuantity}
                        onChange={function (e) {
                          handleUpdateVariantField(
                            v.keyId,
                            'stockQuantity',
                            Math.max(0, parseInt(e.target.value, 10) || 0),
                          )
                        }}
                        aria-label="Tồn kho"
                        className="w-full rounded-full border border-zinc-300 px-3 py-1.5 text-center text-xs font-bold outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10"
                      />
                    </td>

                    <td className="py-2.5 pr-2 text-right">
                      {v.id === null && (
                        <button
                          type="button"
                          onClick={function () {
                            handleRemoveVariant(v.keyId)
                          }}
                          aria-label="Xóa biến thể mới thêm"
                          title="Xóa biến thể mới thêm"
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/15"
                        >
                          <Trash size={14} weight="bold" />
                        </button>
                      )}
                      {v.id !== null && (
                        <span className="text-[10px] font-medium text-zinc-400">Đã lưu</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 4: Thuộc tính thời trang & Thông số kiện hàng */}
      <section id="edit-sec-shipping" className={cn(PANEL_CLASS, 'scroll-mt-36 p-6')}>
        <h3 className="border-b border-zinc-100 pb-3 text-sm font-bold tracking-wider text-zinc-900 uppercase dark:border-white/10 dark:text-white">
          4. Thuộc tính thời trang & Thông số kiện hàng
        </h3>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="editProductMaterial"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Chất liệu sản phẩm
            </label>
            <input
              id="editProductMaterial"
              type="text"
              value={material}
              onChange={function (e) {
                setMaterial(e.target.value)
              }}
              placeholder="VD: 100% Cotton Organic, Lụa Satin, Kaki..."
              className="mt-1.5 w-full rounded-full border border-zinc-300 bg-white/85 px-4 py-2.5 text-xs outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="editProductOrigin"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Xuất xứ sản phẩm
            </label>
            <input
              id="editProductOrigin"
              type="text"
              value={origin}
              onChange={function (e) {
                setOrigin(e.target.value)
              }}
              placeholder="VD: Việt Nam, Hàn Quốc, Nhật Bản..."
              className="mt-1.5 w-full rounded-full border border-zinc-300 bg-white/85 px-4 py-2.5 text-xs outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10 dark:text-white"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="editProductCare"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Hướng dẫn bảo quản
            </label>
            <textarea
              id="editProductCare"
              rows={3}
              value={careInstructions}
              onChange={function (e) {
                setCareInstructions(e.target.value)
              }}
              placeholder="Cách giặt, nhiệt độ là ủi, lưu ý bảo quản..."
              className="mt-1.5 w-full rounded-2xl border border-zinc-300 p-3 text-xs outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="editProductSizeGuide"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Bảng hướng dẫn chọn size
            </label>
            <textarea
              id="editProductSizeGuide"
              rows={3}
              value={sizeGuide}
              onChange={function (e) {
                setSizeGuide(e.target.value)
              }}
              placeholder="Quy đổi chiều cao, cân nặng, số đo các vòng..."
              className="mt-1.5 w-full rounded-2xl border border-zinc-300 p-3 text-xs outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10 dark:text-white"
            />
          </div>
        </div>

        {/* Thông số kiện hàng */}
        <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-white/10">
          <h4 className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
            Thông số kiện hàng đóng gói (Dùng tính phí vận chuyển):
          </h4>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label
                htmlFor="editProductWeight"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400"
              >
                Cân nặng (grams)
              </label>
              <input
                id="editProductWeight"
                type="number"
                min="1"
                value={weightGrams}
                onChange={function (e) {
                  setWeightGrams(Number(e.target.value))
                }}
                className="mt-1 w-full rounded-full border border-zinc-300 px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10"
              />
            </div>
            <div>
              <label
                htmlFor="editProductLength"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400"
              >
                Dài (cm)
              </label>
              <input
                id="editProductLength"
                type="number"
                min="1"
                value={lengthCm}
                onChange={function (e) {
                  setLengthCm(Number(e.target.value))
                }}
                className="mt-1 w-full rounded-full border border-zinc-300 px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10"
              />
            </div>
            <div>
              <label
                htmlFor="editProductWidth"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400"
              >
                Rộng (cm)
              </label>
              <input
                id="editProductWidth"
                type="number"
                min="1"
                value={widthCm}
                onChange={function (e) {
                  setWidthCm(Number(e.target.value))
                }}
                className="mt-1 w-full rounded-full border border-zinc-300 px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10"
              />
            </div>
            <div>
              <label
                htmlFor="editProductHeight"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400"
              >
                Cao (cm)
              </label>
              <input
                id="editProductHeight"
                type="number"
                min="1"
                value={heightCm}
                onChange={function (e) {
                  setHeightCm(Number(e.target.value))
                }}
                className="mt-1 w-full rounded-full border border-zinc-300 px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-white/15 dark:bg-white/10"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Floating Save Actions at bottom */}
      <div className="sticky bottom-6 flex items-center justify-between rounded-3xl border border-zinc-200/90 bg-white/95 p-4 shadow-xl backdrop-blur-md dark:border-white/10 dark:bg-[#11182a]/95">
        <button
          type="button"
          onClick={onBack}
          className={cn(secondaryButtonClass(), 'px-4 py-2.5 text-xs')}
        >
          <ArrowLeft size={16} weight="bold" />
          Hủy & Quay lại
        </button>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className={cn(
              primaryButtonClass(),
              'flex items-center gap-2 rounded-full px-6 py-2.5 text-xs font-bold shadow-md disabled:opacity-50',
            )}
          >
            {isSaving && <SpinnerGap size={16} weight="bold" className="animate-spin" />}
            {!isSaving && <FloppyDisk size={16} weight="bold" />}
            <span>Lưu tất cả thay đổi</span>
          </button>
        </div>
      </div>

      {/* Audit Log Modal */}
      {showAuditModal && (
        <Modal
          title="Lịch sử chỉnh sửa sản phẩm (Audit Log)"
          onClose={function () {
            setShowAuditModal(false)
          }}
          widthClass="max-w-2xl"
        >
          <p className="mt-1 text-[11px] text-zinc-400">
            Ghi nhận mọi lần cập nhật thông tin, thay đổi giá, tồn kho và trạng thái.
          </p>

          {auditLogsQuery.isPending && (
            <div className="mt-4 py-12 text-center text-zinc-400">
              <SpinnerGap size={24} weight="bold" className="mx-auto animate-spin" />
              <p className="mt-2 text-xs">Đang tải lịch sử chỉnh sửa...</p>
            </div>
          )}

          {!auditLogsQuery.isPending && auditLogs.length === 0 && (
            <div className="mt-4 py-12 text-center text-zinc-400">
              <Info size={32} weight="bold" className="mx-auto mb-2 text-zinc-300" />
              <p className="text-xs">Chưa có lịch sử chỉnh sửa nào được ghi nhận.</p>
            </div>
          )}

          {!auditLogsQuery.isPending && auditLogs.length > 0 && (
            <div className="relative mt-4 space-y-6 border-l-2 border-zinc-200 pl-4 dark:border-white/10">
              {auditLogs.map(function (log) {
                return (
                  <div key={log.id} className="group relative">
                    {/* Dot on timeline */}
                    <div className="absolute top-1 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-white bg-blue-600 dark:border-[#11182a] dark:bg-sky-400" />

                    <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-3.5 dark:border-white/10 dark:bg-white/5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {renderActionBadge(log.action ?? '')}
                          <span className="text-[11px] font-bold text-zinc-900 dark:text-zinc-200">
                            {log.changesSummary ?? 'Thay đổi sản phẩm'}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-zinc-400">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>

                      {/* Old values / New values snippet if present */}
                      {(log.oldValues !== null || log.newValues !== null) && (
                        <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-zinc-100 pt-2 sm:grid-cols-2 dark:border-white/10">
                          {log.oldValues !== null && log.oldValues !== '' && (
                            <div className="rounded-xl bg-red-50/50 p-2 text-[11px] text-red-900 dark:bg-red-950/20 dark:text-red-300">
                              <span className="block text-[10px] font-bold text-red-600 uppercase dark:text-red-400">
                                Giá trị cũ:
                              </span>
                              <pre className="mt-0.5 font-mono text-[10px] leading-tight whitespace-pre-wrap">
                                {log.oldValues}
                              </pre>
                            </div>
                          )}
                          {log.newValues !== null && log.newValues !== '' && (
                            <div className="rounded-xl bg-emerald-50/50 p-2 text-[11px] text-emerald-900 dark:bg-emerald-950/20 dark:text-emerald-300">
                              <span className="block text-[10px] font-bold text-emerald-600 uppercase dark:text-emerald-400">
                                Giá trị mới:
                              </span>
                              <pre className="mt-0.5 font-mono text-[10px] leading-tight whitespace-pre-wrap">
                                {log.newValues}
                              </pre>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
