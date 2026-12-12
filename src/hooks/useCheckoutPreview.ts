import { getViewQueryKey, previewCheckout } from '@generated/endpoints/cart/cart'
import { queryOptions, useQuery } from '@tanstack/react-query'

import { takeData } from '@/lib/api/apiAdapters'

import type { CheckoutPreviewRequest } from '@generated/model/checkoutPreviewRequest'
import type { CheckoutPreviewResponse } from '@generated/model/checkoutPreviewResponse'

function normalizeVoucherMap(raw?: Record<string, string>): Record<string, string> | undefined {
  if (raw === undefined) {
    return undefined
  }
  const cleaned: Record<string, string> = {}
  let hasEntry = false
  for (const [shopId, code] of Object.entries(raw)) {
    const trimmedShopId = shopId.trim()
    const trimmedCode = code.trim()
    if (trimmedShopId !== '' && trimmedCode !== '') {
      cleaned[trimmedShopId] = trimmedCode
      hasEntry = true
    }
  }
  if (!hasEntry) {
    return undefined
  }
  return cleaned
}

/**
 * Xem trước tiền từng đơn (mỗi shop 1 đơn) với phí ship do server tính.
 * Key nằm dưới key giỏ hàng nên mọi mutation giỏ (đổi số lượng, xoá món) tự làm mới bản xem trước.
 * `variantIds` rỗng = cả giỏ (giống checkout); muốn tắt thì truyền `enabled = false`.
 */
export function useCheckoutPreview(
  variantIds: string[],
  enabled: boolean,
  shopVouchers?: Record<string, string>,
  adminVouchers?: Record<string, string>,
) {
  const normalizedVouchers = normalizeVoucherMap(shopVouchers)
  const normalizedAdminVouchers = normalizeVoucherMap(adminVouchers)
  const query = useQuery(
    queryOptions({
      queryKey: [
        ...getViewQueryKey(),
        'checkout-preview',
        variantIds,
        normalizedVouchers ?? {},
        normalizedAdminVouchers ?? {},
      ],
      queryFn: function ({ signal }) {
        const request: CheckoutPreviewRequest = { variantIds }
        if (normalizedVouchers !== undefined) {
          request.shopVouchers = normalizedVouchers
        }
        if (normalizedAdminVouchers !== undefined) {
          request.adminVouchers = normalizedAdminVouchers
        }
        return previewCheckout(request, { signal })
      },
      enabled,
    }),
  )

  let preview: CheckoutPreviewResponse | null = null
  if (query.data !== undefined) {
    preview = takeData(query.data)
  }

  return {
    preview,
    isLoading: query.isLoading,
    isError: query.isError,
  }
}
