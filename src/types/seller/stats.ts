export interface PerformanceData {
  chatResponseRate: number
  cancelRate: number
  onTimeDeliveryRate: number
  avgRating: number
}

export interface RevenueChartPoint {
  label: string
  value: number
  orders: number
}

export interface RevenueCategoryItem {
  categoryId: string
  categoryName: string
  revenue: number
  quantity: number
  percentage: number
}

export interface OrderStatusSummaryData {
  completedOrders: number
  completedValue: number
  cancelledOrders: number
  cancelledValue: number
  returnedOrders: number
  returnedValue: number
}

export interface ProductAnalyticsItem {
  productId: string
  productName: string
  imageUrl: string | null
  totalSold: number
  totalRevenue: number
  viewCount: number
  conversionRate: number
  currentStock: number
}

export interface CustomerAnalyticsData {
  totalCustomers: number
  newCustomers: number
  returningCustomers: number
  retentionRate: number
  avgOrderValue: number
  totalFollowers: number
  followerChange: number
}

export interface TopCustomerItem {
  buyerId: string
  buyerName: string
  totalSpent: number
  orderCount: number
  lastOrderAt: string
}

/** Chỉ số theo ngày của trang tổng quan shop, trùng tên trường trong `ShopDailyStatResponse`. */
export type ShopTrendMetric = 'orderValue' | 'orders' | 'visits' | 'newFollowers'
