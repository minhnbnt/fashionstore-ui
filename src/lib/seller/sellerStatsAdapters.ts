import type {
  CustomerAnalyticsData,
  OrderStatusSummaryData,
  PerformanceData,
  ProductAnalyticsItem,
  RevenueCategoryItem,
  RevenueChartPoint,
  TopCustomerItem,
} from '@/types/seller'
import type { CustomerStatsResponse } from '@generated/model/customerStatsResponse'
import type { DailyRevenueResponse } from '@generated/model/dailyRevenueResponse'
import type { OrderStatusSummaryResponse } from '@generated/model/orderStatusSummaryResponse'
import type { Point } from '@generated/model/point'
import type { ProductStatsResponse } from '@generated/model/productStatsResponse'
import type { RevenueByCategoryResponse } from '@generated/model/revenueByCategoryResponse'
import type { ShopPerformanceResponse } from '@generated/model/shopPerformanceResponse'
import type { TopCustomerResponse } from '@generated/model/topCustomerResponse'

function clamp(value: number, min: number, max: number): number {
  if (value < min) {
    return min
  }
  if (value > max) {
    return max
  }
  return value
}

export function performanceData(res?: ShopPerformanceResponse | null): PerformanceData {
  return {
    chatResponseRate: clamp(res?.chatResponseRate ?? 0, 0, 1),
    cancelRate: clamp(res?.cancelRate ?? 0, 0, 1),
    onTimeDeliveryRate: clamp(res?.onTimeDeliveryRate ?? 0, 0, 1),
    avgRating: clamp(res?.avgRating ?? 0, 0, 5),
  }
}

export function revenueChartPoints(
  list?: Array<DailyRevenueResponse | Point> | null,
): RevenueChartPoint[] {
  if (list === null || list === undefined) {
    return []
  }
  return list.map((item) => {
    let label = ''
    if ('label' in item && typeof item.label === 'string' && item.label !== '') {
      label = item.label
    } else if ('date' in item && typeof item.date === 'string' && item.date !== '') {
      label = item.date
    }

    let orders = 0
    if ('orders' in item && typeof item.orders === 'number') {
      orders = item.orders
    } else if ('orderCount' in item && typeof item.orderCount === 'number') {
      orders = item.orderCount
    }

    return {
      label,
      value: item.revenue ?? 0,
      orders,
    }
  })
}

export function revenueCategoryItems(
  list?: RevenueByCategoryResponse[] | null,
): RevenueCategoryItem[] {
  if (list === null || list === undefined) {
    return []
  }
  let totalRevenue = 0
  for (const item of list) {
    totalRevenue += item.revenue ?? 0
  }
  return list.map((item) => {
    let percentage = 0
    if (totalRevenue > 0) {
      const rev = item.revenue ?? 0
      percentage = Math.round((rev / totalRevenue) * 100 * 10) / 10
    }
    return {
      categoryId: item.categoryId ?? '',
      categoryName: item.categoryName ?? '',
      revenue: item.revenue ?? 0,
      quantity: item.quantity ?? 0,
      percentage,
    }
  })
}

export function orderStatusSummaryData(
  res?: OrderStatusSummaryResponse | null,
): OrderStatusSummaryData {
  return {
    completedOrders: res?.completedOrders ?? 0,
    completedValue: res?.completedValue ?? 0,
    cancelledOrders: res?.cancelledOrders ?? 0,
    cancelledValue: res?.cancelledValue ?? 0,
    returnedOrders: res?.returnedOrders ?? 0,
    returnedValue: res?.returnedValue ?? 0,
  }
}

export function productAnalyticsItems(
  list?: ProductStatsResponse[] | null,
): ProductAnalyticsItem[] {
  if (list === null || list === undefined) {
    return []
  }
  return list.map((item) => ({
    productId: item.productId ?? '',
    productName: item.productName ?? '',
    imageUrl: item.imageUrl ?? null,
    totalSold: item.totalSold ?? 0,
    totalRevenue: item.totalRevenue ?? 0,
    viewCount: item.viewCount ?? 0,
    conversionRate: item.conversionRate ?? 0,
    currentStock: item.currentStock ?? 0,
  }))
}

export function customerAnalyticsData(res?: CustomerStatsResponse | null): CustomerAnalyticsData {
  return {
    totalCustomers: res?.totalCustomers ?? 0,
    newCustomers: res?.newCustomers ?? 0,
    returningCustomers: res?.returningCustomers ?? 0,
    retentionRate: res?.retentionRate ?? 0,
    avgOrderValue: res?.avgOrderValue ?? 0,
    totalFollowers: res?.totalFollowers ?? 0,
    followerChange: res?.followerChange ?? 0,
  }
}

export function topCustomerItems(list?: TopCustomerResponse[] | null): TopCustomerItem[] {
  if (list === null || list === undefined) {
    return []
  }
  return list.map((item) => ({
    buyerId: item.buyerId ?? '',
    buyerName: item.buyerName ?? '',
    totalSpent: item.totalSpent ?? 0,
    orderCount: item.orderCount ?? 0,
    lastOrderAt: item.lastOrderAt ?? '',
  }))
}
