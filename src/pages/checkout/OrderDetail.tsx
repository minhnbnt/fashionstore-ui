import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import {
  getMine2QueryKey as getMyReturnsQueryKey,
  useCreate2 as useCreateReturn,
  useMine2 as useMyReturns,
} from '@generated/endpoints/buyer-returns/buyer-returns'
import { getViewQueryKey, useReorder } from '@generated/endpoints/cart/cart'
import {
  getDetail2QueryKey,
  getMine3QueryKey,
  getTimeline1QueryKey,
  getTracking1QueryKey,
  useCancel1,
  useConfirmReceipt,
  useDetail2,
  useRetryVietQrPayment,
  useTimeline1,
  useTracking1,
} from '@generated/endpoints/orders/orders'
import {
  getList1QueryKey as getProductReviewsQueryKey,
  getMine1QueryKey as getMyReviewsQueryKey,
  getSummary2QueryKey as getProductReviewSummaryQueryKey,
  useCreate1 as useCreateReview,
  useMine1 as useMyReviews,
  useUpdate3 as useUpdateReview,
} from '@generated/endpoints/reviews/reviews'
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ChatCircleDots,
  CheckCircle,
  MapPin,
  QrCode,
  Star,
  Storefront,
} from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'

import AccountLayout from '@/components/account/AccountLayout'
import CancelOrderModal from '@/components/order/CancelOrderModal'
import OrderProgressStepper from '@/components/order/OrderProgressStepper'
import { PlatformVoucherDiscountRow } from '@/components/order/PlatformVoucherDiscountRow'
import ReorderResultModal from '@/components/order/ReorderResultModal'
import ReturnRequestModal from '@/components/order/ReturnRequestModal'
import ReviewModal, { type ReviewSubmitPayload } from '@/components/order/ReviewModal'
import ReviewProductPickerModal from '@/components/order/ReviewProductPickerModal'
import ShipmentTrackingCard from '@/components/order/ShipmentTrackingCard'
import StatePanel from '@/components/ui/StatePanel'
import { formatCountdown, usePaymentExpiry } from '@/hooks/usePaymentExpiry'
import {
  fallbackImageOnError,
  hookErrorMessage,
  urlOrPlaceholder,
  PLACEHOLDER_IMAGE,
  takeData,
} from '@/lib/api/apiAdapters'
import { formatDateTime, formatVnd } from '@/lib/format'
import { notify } from '@/lib/notifications'
import { actorLabel, cancelReasonLabel } from '@/lib/order/orderMonitoring'
import {
  canCancel,
  canConfirmReceipt,
  orderStatusMeta,
  paymentMethodLabel,
  paymentStatusLabel,
  returnStatusMeta,
} from '@/lib/order/orderStatus'
import {
  buildOrderReviewLookup,
  findOrderProductReview,
  groupOrderReviewProducts,
  resolveOrderReviewAction,
} from '@/lib/review/reviewOrderHelpers'

import type { BuyerOrderTimelineResponse } from '@generated/model/buyerOrderTimelineResponse'
import type { OrderResponse } from '@generated/model/orderResponse'
import type { OrderTrackingEventResponse } from '@generated/model/orderTrackingEventResponse'
import type { ReorderResponse } from '@generated/model/reorderResponse'
import type { ReviewResponse } from '@generated/model/reviewResponse'

function isBlockingReturn(status: string | null | undefined): boolean {
  return status === 'REQUESTED' || status === 'APPROVED' || status === 'COMPLETED'
}

function returnReasonLabel(reason: string | null | undefined): string {
  if (reason === 'DAMAGED') {
    return 'Sản phẩm bị hư hỏng / lỗi'
  }
  if (reason === 'WRONG_ITEM') {
    return 'Giao sai sản phẩm / size / màu'
  }
  if (reason === 'NOT_AS_DESCRIBED') {
    return 'Không đúng mô tả'
  }
  if (reason === 'CHANGE_MIND') {
    return 'Đổi ý / không còn nhu cầu'
  }
  if (reason === 'OTHER') {
    return 'Lý do khác'
  }
  return reason ?? 'Không rõ'
}

export default function OrderDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const detailQuery = useDetail2(id, {
    query: {
      enabled: id !== '',
      staleTime: 0,
      refetchOnMount: 'always',
      refetchInterval: (query) => {
        const res = query.state.data
        if (res !== undefined && res.status === 200 && res.data.status === 'AWAITING_PAYMENT') {
          return 15_000
        }
        return false
      },
    },
  })
  const trackingQuery = useTracking1(id, { query: { enabled: id !== '' } })
  const timelineQuery = useTimeline1(id, { query: { enabled: id !== '' } })
  const returnsQuery = useMyReturns({ query: { enabled: id !== '' } })
  const reviewsQuery = useMyReviews({ query: { enabled: id !== '' } })

  const cancelMutation = useCancel1()
  const confirmReceiptMutation = useConfirmReceipt()
  const retryVietQrMutation = useRetryVietQrPayment()
  const createReturnMutation = useCreateReturn()
  const createReviewMutation = useCreateReview()
  const updateReviewMutation = useUpdateReview()
  const reorderMutation = useReorder()

  const [cancelOpen, setCancelOpen] = useState(false)
  const [returnOpen, setReturnOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [reviewContext, setReviewContext] = useState<{
    orderId: string
    productId: string
    productName: string
    variantLabel?: string
    reviewerName?: string
    existing?: ReviewResponse
  } | null>(null)
  const [reorderResult, setReorderResult] = useState<ReorderResponse | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  let order: OrderResponse | undefined
  if (detailQuery.data !== undefined) {
    order = takeData(detailQuery.data)
  }
  const awaitingPaymentExpiresAt =
    order?.status === 'AWAITING_PAYMENT' ? (order.paymentExpiresAt ?? null) : null
  const paymentExpiry = usePaymentExpiry([awaitingPaymentExpiresAt], () => {
    void detailQuery.refetch()
  })
  let trackingEvents: OrderTrackingEventResponse[] = []
  if (trackingQuery.data !== undefined) {
    trackingEvents = takeData(trackingQuery.data)
  }
  let timeline: BuyerOrderTimelineResponse[] = []
  if (timelineQuery.data !== undefined) {
    timeline = takeData(timelineQuery.data)
  }
  const allReturns = useMemo(() => {
    if (returnsQuery.data === undefined) {
      return []
    }
    return takeData(returnsQuery.data)
  }, [returnsQuery.data])
  const myReviews = useMemo(() => {
    if (reviewsQuery.data === undefined) {
      return []
    }
    return takeData(reviewsQuery.data)
  }, [reviewsQuery.data])

  const orderReturns = useMemo(() => {
    return allReturns
      .filter((r) => r.orderId === id)
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
  }, [allReturns, id])

  const reviewLookup = useMemo(() => buildOrderReviewLookup(myReviews), [myReviews])

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: getMine3QueryKey() })
    void queryClient.invalidateQueries({ queryKey: getMyReturnsQueryKey() })
    if (id !== '') {
      void queryClient.invalidateQueries({ queryKey: getDetail2QueryKey(id) })
      void queryClient.invalidateQueries({ queryKey: getTimeline1QueryKey(id) })
      void queryClient.invalidateQueries({ queryKey: getTracking1QueryKey(id) })
    }
  }

  let body = <StatePanel title="Đang tải đơn hàng" description="Chi tiết đơn đang được tải…" />

  if (detailQuery.isError) {
    body = (
      <StatePanel
        title="Không mở được đơn hàng"
        description={hookErrorMessage('orderDetail', detailQuery.error)}
      />
    )
  } else if (order !== undefined) {
    const status = orderStatusMeta(order.status)
    const isPaymentExpired =
      order.status === 'AWAITING_PAYMENT' && paymentExpiry.isExpired(order.paymentExpiresAt)
    const paymentRemainingMs =
      order.status === 'AWAITING_PAYMENT' ? paymentExpiry.remainingMs(order.paymentExpiresAt) : null
    const latestReturn = orderReturns[0]
    const effectiveReturnStatus = latestReturn?.status ?? order.returnStatus ?? null
    const retMeta = returnStatusMeta(effectiveReturnStatus)
    const showReceipt = canConfirmReceipt(order.status, order.receivedAt, effectiveReturnStatus)
    const blockedByReturn =
      order.status === 'DELIVERED' && !order.receivedAt && isBlockingReturn(effectiveReturnStatus)
    const canReturn =
      order.status === 'DELIVERED' && !order.receivedAt && !isBlockingReturn(effectiveReturnStatus)
    const canReorder = order.status === 'DELIVERED' || order.status === 'CANCELLED'
    const reviewBtn = resolveOrderReviewAction(order, reviewLookup)

    function handleCancel(reason: string, note: string | null) {
      setActionError(null)
      cancelMutation.mutate(
        { id, data: { reason, note } },
        {
          onSuccess: () => {
            setCancelOpen(false)
            setActionError(null)
            notify.success('Đã hủy đơn hàng thành công')
            invalidateAll()
          },
          onError: (err) => {
            setActionError(notify.safeErrorMessage(err, 'cancelOrder', 'Không thể hủy đơn hàng'))
            notify.fromError(err, 'cancelOrder', 'Không thể hủy đơn hàng')
          },
        },
      )
    }

    function handleConfirmReceipt() {
      confirmReceiptMutation.mutate(
        { id },
        {
          onSuccess: () => {
            notify.success('Đã xác nhận nhận hàng thành công')
            invalidateAll()
          },
          onError: (err) => {
            notify.fromError(err, 'confirmReceipt', 'Không thể xác nhận nhận hàng')
          },
        },
      )
    }

    function handleRetryVietQr() {
      const fallbackRef = order?.paymentTxnRef
      retryVietQrMutation.mutate(
        { id },
        {
          onSuccess: (res) => {
            const sessionData = takeData(res)
            const targetTxnRef = sessionData.txnRef || fallbackRef
            if (targetTxnRef) {
              void navigate('/payment/qr/' + targetTxnRef)
            }
          },
          onError: (err) => {
            notify.fromError(
              err,
              'retryVietQrPayment',
              'Không thể khởi tạo phiên thanh toán VietQR',
            )
            invalidateAll()
          },
        },
      )
    }

    function handleSubmitReturn(payload: {
      reason: string
      description: string
      evidenceUploadIds: string[]
    }) {
      setActionError(null)
      createReturnMutation.mutate(
        {
          id,
          data: {
            reason: payload.reason,
            description: payload.description || null,
            evidenceUploadIds: payload.evidenceUploadIds,
          },
        },
        {
          onSuccess: () => {
            setReturnOpen(false)
            setActionError(null)
            notify.success('Đã gửi yêu cầu đổi trả cho shop')
            invalidateAll()
          },
          onError: (err) => {
            setActionError(
              notify.safeErrorMessage(err, 'createReturn', 'Không thể gửi yêu cầu đổi trả'),
            )
            notify.fromError(err, 'createReturn', 'Không thể gửi yêu cầu đổi trả')
          },
        },
      )
    }

    function openReview() {
      if (!order?.id) {
        return
      }
      const grouped = groupOrderReviewProducts(order.items)
      if (grouped.length === 0) {
        return
      }
      if (grouped.length === 1 && grouped[0].item.productId) {
        const productId = grouped[0].item.productId
        setActionError(null)
        setReviewContext({
          orderId: order.id,
          productId,
          productName: grouped[0].item.productName ?? 'Sản phẩm',
          variantLabel: grouped[0].variantLabel,
          reviewerName: order.shippingName ?? undefined,
          existing: findOrderProductReview(order.id, productId, reviewLookup),
        })
        return
      }
      setActionError(null)
      setPickerOpen(true)
    }

    function handleSubmitReview(payload: ReviewSubmitPayload) {
      if (!reviewContext) {
        return
      }
      const { orderId, productId, existing } = reviewContext
      setActionError(null)
      const isEditing = existing !== undefined && existing.id !== undefined && existing.id !== ''
      const onSuccess = () => {
        setReviewContext(null)
        setActionError(null)
        let successTitle = 'Đã gửi đánh giá của bạn'
        if (isEditing) {
          successTitle = 'Đã cập nhật đánh giá của bạn'
        }
        notify.success(successTitle)
        void queryClient.invalidateQueries({ queryKey: getMyReviewsQueryKey() })
        void queryClient.invalidateQueries({ queryKey: getProductReviewsQueryKey(productId) })
        void queryClient.invalidateQueries({ queryKey: getProductReviewSummaryQueryKey(productId) })
      }
      const onError = (err: unknown) => {
        setActionError(notify.safeErrorMessage(err, 'review', 'Không thể lưu đánh giá'))
        notify.fromError(err, 'review', 'Không thể lưu đánh giá')
      }

      if (existing !== undefined && existing.id) {
        updateReviewMutation.mutate(
          { reviewId: existing.id, data: payload },
          { onSuccess, onError },
        )
        return
      }
      createReviewMutation.mutate(
        { productId, data: { orderId, ...payload } },
        { onSuccess, onError },
      )
    }

    async function handleReorder() {
      try {
        const res = await reorderMutation.mutateAsync({ orderId: id })
        const data = takeData(res)
        void queryClient.invalidateQueries({ queryKey: getViewQueryKey() })
        const adjusted = data.adjustedCount ?? 0
        const skipped = data.skippedCount ?? 0
        const added = data.addedCount ?? 0
        if (adjusted === 0 && skipped === 0 && added > 0) {
          notify.success('Đã thêm sản phẩm vào giỏ hàng')
          void navigate('/cart')
          return
        }
        setReorderResult(data)
      } catch (err) {
        notify.fromError(err, 'reorder', 'Không thể mua lại đơn hàng')
      }
    }

    body = (
      <div className="space-y-6">
        <section className="glass space-y-5 rounded-3xl p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-sky-100 pb-4 dark:border-white/10">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-mono text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                  {order.code}
                </h1>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    isPaymentExpired
                      ? 'bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-200'
                      : status.className
                  }`}
                >
                  {isPaymentExpired ? 'Quá hạn thanh toán' : status.label}
                </span>
                {order.status === 'AWAITING_PAYMENT' &&
                  !isPaymentExpired &&
                  paymentRemainingMs !== null && (
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-800 tabular-nums dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
                      Còn lại {formatCountdown(paymentRemainingMs)}
                    </span>
                  )}
                {retMeta !== null && (
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${retMeta.className}`}>
                    {retMeta.label}
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-700 dark:text-zinc-200">
                  <Storefront size={15} />
                  {Boolean(order.shopSlug) && (
                    <Link to={`/shops/${order.shopSlug}`} className="hover:underline">
                      {order.shopName ?? 'Cửa hàng'}
                    </Link>
                  )}
                  {!order.shopSlug && <span>{order.shopName ?? 'Cửa hàng'}</span>}
                </span>
                {Boolean(order.createdAt) && <span>Đặt lúc {formatDateTime(order.createdAt)}</span>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {Boolean(order.shopId) && (
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(
                      new CustomEvent('fashionstore:open-chat', {
                        detail: { shopId: order.shopId, shopName: order.shopName },
                      }),
                    )
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50/80 px-4 py-2 text-xs font-bold text-blue-700 transition hover:bg-sky-100 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25"
                >
                  <ChatCircleDots size={15} weight="bold" />
                  <span>Chat với Shop</span>
                </button>
              )}

              {order.status === 'AWAITING_PAYMENT' && (
                <button
                  type="button"
                  disabled={retryVietQrMutation.isPending || isPaymentExpired}
                  onClick={handleRetryVietQr}
                  className="btn-primary inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <QrCode size={15} weight="bold" />
                  <span>Thanh toán ngay (Mã QR)</span>
                </button>
              )}

              {canCancel(order.status) && (
                <button
                  type="button"
                  onClick={() => setCancelOpen(true)}
                  className="cursor-pointer rounded-full border border-rose-300 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/15"
                >
                  Hủy đơn hàng
                </button>
              )}

              {showReceipt && (
                <button
                  type="button"
                  disabled={confirmReceiptMutation.isPending}
                  onClick={handleConfirmReceipt}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle size={15} weight="bold" />
                  <span>Đã nhận hàng</span>
                </button>
              )}

              {canReturn && (
                <button
                  type="button"
                  onClick={() => setReturnOpen(true)}
                  className="rounded-full border border-zinc-300 px-4 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  Yêu cầu đổi trả
                </button>
              )}

              {reviewBtn.visible && (
                <button
                  type="button"
                  disabled={reviewBtn.disabled}
                  onClick={openReview}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 px-4 py-2 text-xs font-bold text-amber-700 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-400/30 dark:text-amber-300 dark:hover:bg-amber-500/15"
                >
                  <Star size={14} weight="bold" />
                  <span>{reviewBtn.label}</span>
                </button>
              )}

              {canReorder && (
                <button
                  type="button"
                  disabled={reorderMutation.isPending}
                  onClick={() => void handleReorder()}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold disabled:opacity-50"
                >
                  <ArrowCounterClockwise size={15} weight="bold" />
                  <span>Mua lại</span>
                </button>
              )}
            </div>
          </div>

          <OrderProgressStepper
            status={order.status}
            createdAt={order.createdAt}
            confirmedAt={order.confirmedAt}
            shippedAt={order.shippedAt}
            deliveredAt={order.deliveredAt}
            receivedAt={order.receivedAt}
            cancelledAt={order.cancelledAt}
            returnStatus={effectiveReturnStatus}
          />

          {blockedByReturn && (
            <p className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              Đơn hàng đang có yêu cầu đổi trả đang xử lý nên nút xác nhận đã nhận hàng tạm thời bị
              khóa.
            </p>
          )}

          {order.status === 'DELIVERED' &&
            !order.receivedAt &&
            !isBlockingReturn(effectiveReturnStatus) &&
            Boolean(order.autoCompleteAt) && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Nếu không có khiếu nại hoặc đổi trả, hệ thống sẽ tự động hoàn thành đơn vào{' '}
                {formatDateTime(order.autoCompleteAt)}.
              </p>
            )}

          {order.status === 'CANCELLED' && Boolean(order.cancelReason) && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
              <p className="font-bold">
                Lý do hủy ({actorLabel(order.cancelledBy)}):{' '}
                {cancelReasonLabel(order.cancelReason, order.cancelledBy)}
              </p>
              {Boolean(order.cancelNote) && <p className="mt-1">Ghi chú: {order.cancelNote}</p>}
            </div>
          )}
        </section>

        <ShipmentTrackingCard
          shippingCarrier={order.shippingCarrier}
          trackingCode={order.trackingCode}
          events={trackingEvents}
          timeline={timeline}
          isLoading={trackingQuery.isLoading || timelineQuery.isLoading}
        />

        <div className="grid gap-6 lg:grid-cols-3">
          <section className="glass space-y-3 rounded-3xl p-5 lg:col-span-2">
            <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
              Sản phẩm trong đơn ({order.items?.length ?? 0})
            </h2>
            <div className="divide-y divide-sky-100 dark:divide-white/5">
              {(order.items ?? []).map((item, idx) => {
                let thumb = PLACEHOLDER_IMAGE
                if (item.imageUrl) {
                  thumb = urlOrPlaceholder(item.imageUrl)
                }
                const canVisit = Boolean(item.productId) && item.productAvailable !== false
                return (
                  <div key={item.id ?? `${idx}`} className="flex items-center gap-3 py-3">
                    <img
                      src={thumb}
                      alt={item.productName ?? 'Sản phẩm'}
                      loading="lazy"
                      onError={fallbackImageOnError}
                      className="h-16 w-16 shrink-0 rounded-2xl border border-sky-100 object-cover dark:border-white/10"
                    />
                    <div className="min-w-0 flex-1">
                      {canVisit && (
                        <Link
                          to={`/product/${item.productId}`}
                          className="text-sm font-bold text-zinc-900 hover:underline dark:text-white"
                        >
                          {item.productName}
                        </Link>
                      )}
                      {!canVisit && (
                        <p className="text-sm font-bold text-zinc-500 dark:text-zinc-400">
                          {item.productName}
                        </p>
                      )}
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {item.variantLabel} • x{item.quantity ?? 1}
                      </p>
                      <p className="text-xs text-zinc-400">
                        Đơn giá: {formatVnd(item.unitPrice ?? 0)}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-extrabold text-zinc-900 tabular-nums dark:text-white">
                      {formatVnd(item.lineTotal ?? (item.unitPrice ?? 0) * (item.quantity ?? 1))}
                    </span>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="glass space-y-4 rounded-3xl p-5">
            <div className="space-y-1.5">
              <h2 className="flex items-center gap-1.5 text-base font-extrabold text-zinc-900 dark:text-white">
                <MapPin size={16} weight="bold" />
                <span>Thông tin nhận hàng</span>
              </h2>
              <p className="text-sm font-bold text-zinc-800 dark:text-zinc-100">
                {order.shippingName}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{order.shippingPhone}</p>
              <p className="text-xs text-zinc-600 dark:text-zinc-300">{order.shippingAddress}</p>
              {Boolean(order.note) && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Ghi chú: {order.note}</p>
              )}
            </div>

            <div className="space-y-2 border-t border-sky-100 pt-4 text-sm dark:border-white/10">
              <div className="flex items-center justify-between gap-2 text-zinc-600 dark:text-zinc-300">
                <span className="whitespace-nowrap">Tạm tính</span>
                <span className="shrink-0 whitespace-nowrap tabular-nums">
                  {formatVnd(order.subtotal ?? 0)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-zinc-600 dark:text-zinc-300">
                <span className="whitespace-nowrap">Phí vận chuyển</span>
                <span className="shrink-0 whitespace-nowrap tabular-nums">
                  {formatVnd(order.shippingFee ?? 0)}
                </span>
              </div>
              {(order.discountAmount ?? 0) > 0 && (
                <div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-300">
                  <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="whitespace-nowrap">Voucher Shop</span>
                    {Boolean(order.voucherCode) && (
                      <span className="truncate rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] leading-none font-bold dark:border-emerald-500/30 dark:bg-emerald-500/15">
                        {order.voucherCode}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 font-bold whitespace-nowrap tabular-nums">
                    -{formatVnd(order.discountAmount ?? 0)}
                  </span>
                </div>
              )}
              <PlatformVoucherDiscountRow
                code={order.adminVoucherCode}
                amount={order.adminDiscountAmount}
              />
              <div className="flex items-center justify-between gap-2 border-t border-sky-100 pt-2 text-base font-extrabold text-zinc-900 dark:border-white/10 dark:text-white">
                <span className="whitespace-nowrap">Tổng cộng</span>
                <span className="shrink-0 whitespace-nowrap tabular-nums">
                  {formatVnd(order.total ?? 0)}
                </span>
              </div>
              {Boolean(order.paymentStatus) && (
                <div className="space-y-1.5">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Thanh toán: {paymentMethodLabel(order.paymentMethod)} —{' '}
                    {paymentStatusLabel(order.paymentStatus)}
                  </p>
                  {order.paymentStatus === 'REFUND_PENDING' && (
                    <Link
                      to="/account/wallet"
                      className="inline-flex items-center rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
                    >
                      Khoản hoàn tiền đang chờ Admin duyệt về Ví của tôi →
                    </Link>
                  )}
                  {order.paymentStatus === 'REFUNDED' && (
                    <Link
                      to="/account/wallet"
                      className="inline-flex items-center rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25"
                    >
                      Đã hoàn tiền →
                    </Link>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        {orderReturns.length > 0 && (
          <section className="glass space-y-3 rounded-3xl p-5">
            <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
              Lịch sử yêu cầu đổi trả ({orderReturns.length})
            </h2>
            <div className="space-y-3">
              {orderReturns.map((ret) => {
                const badge = returnStatusMeta(ret.status)
                return (
                  <div
                    key={ret.id ?? ret.createdAt}
                    className="space-y-2 rounded-2xl border border-sky-100 bg-white/70 p-4 text-xs dark:border-white/10 dark:bg-white/5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-zinc-900 dark:text-white">
                        Lý do: {returnReasonLabel(ret.reason)}
                      </span>
                      {badge !== null && (
                        <span className={`rounded-full px-2.5 py-0.5 font-bold ${badge.className}`}>
                          {badge.label}
                        </span>
                      )}
                    </div>
                    {Boolean(ret.description) && (
                      <p className="text-zinc-600 dark:text-zinc-300">{ret.description}</p>
                    )}
                    {Boolean(ret.sellerNote) && (
                      <p className="font-medium text-amber-700 dark:text-amber-300">
                        Phản hồi shop: {ret.sellerNote}
                      </p>
                    )}
                    {Boolean(ret.createdAt) && (
                      <p className="text-[11px] text-zinc-400">{formatDateTime(ret.createdAt)}</p>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )}

        <CancelOrderModal
          open={cancelOpen}
          orderCode={order.code}
          isPending={cancelMutation.isPending}
          error={actionError}
          onClose={() => {
            setActionError(null)
            setCancelOpen(false)
          }}
          onConfirm={handleCancel}
        />

        <ReturnRequestModal
          open={returnOpen}
          orderCode={order.code}
          isPending={createReturnMutation.isPending}
          error={actionError}
          onClose={() => {
            setActionError(null)
            setReturnOpen(false)
          }}
          onSubmit={handleSubmitReturn}
        />

        <ReviewProductPickerModal
          open={pickerOpen}
          orderId={order.id}
          orderCode={order.code}
          items={order.items ?? []}
          reviewLookup={reviewLookup}
          onClose={() => setPickerOpen(false)}
          onSelectProduct={(item, variantLabel, existing) => {
            setPickerOpen(false)
            if (order.id && item.productId) {
              setReviewContext({
                orderId: order.id,
                productId: item.productId,
                productName: item.productName ?? 'Sản phẩm',
                variantLabel,
                reviewerName: order.shippingName ?? undefined,
                existing,
              })
            }
          }}
        />

        <ReviewModal
          key={
            (reviewContext?.orderId ?? 'none') +
            ':' +
            (reviewContext?.productId ?? 'review-modal-detail')
          }
          open={reviewContext !== null}
          productName={reviewContext?.productName ?? ''}
          variantLabel={reviewContext?.variantLabel}
          reviewerName={reviewContext?.reviewerName}
          existingReview={reviewContext?.existing}
          isPending={createReviewMutation.isPending || updateReviewMutation.isPending}
          error={actionError}
          onClose={() => {
            setActionError(null)
            setReviewContext(null)
          }}
          onSubmit={handleSubmitReview}
        />

        <ReorderResultModal
          result={reorderResult}
          onClose={() => setReorderResult(null)}
          onGoToCart={() => {
            setReorderResult(null)
            void navigate('/cart')
          }}
        />
      </div>
    )
  }

  return (
    <AccountLayout
      breadcrumbs={[
        { label: 'Trang chủ', to: '/' },
        { label: 'Tài khoản', to: '/account' },
        { label: 'Đơn hàng của tôi', to: '/account/orders' },
        { label: 'Chi tiết đơn hàng' },
      ]}
    >
      <Link
        to="/account/orders"
        className="mb-5 inline-flex items-center gap-2 text-sm font-bold text-blue-700 hover:underline dark:text-sky-300"
      >
        <ArrowLeft size={16} weight="bold" />
        Quay lại danh sách đơn
      </Link>
      {body}
    </AccountLayout>
  )
}
