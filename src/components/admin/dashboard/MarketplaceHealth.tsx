import HealthPanel, { RatingValue } from '@/components/ui/dashboard/HealthPanel'
import { formatCompactVnd, formatPercent, safeRatio } from '@/lib/admin/adminStats'

import type { HealthMetric } from '@/components/ui/dashboard/HealthPanel'

interface Props {
  averageRating: number
  totalReviews: number
  activeBuyers: number
  repeatBuyers: number
  collectedRevenue: number
  grossMerchandiseValue: number
  /** Đơn chưa hủy, mẫu số của giá trị trung bình mỗi đơn. */
  liveOrders: number
}

export default function MarketplaceHealth(props: Props) {
  const repeatRate = safeRatio(props.repeatBuyers, props.activeBuyers)
  const collectedRate = safeRatio(props.collectedRevenue, props.grossMerchandiseValue)
  const averageOrderValue = Math.round(safeRatio(props.grossMerchandiseValue, props.liveOrders))

  let ratingDetail = 'Chưa có đánh giá nào'
  if (props.totalReviews > 0) {
    ratingDetail = `${props.totalReviews.toLocaleString('vi-VN')} đánh giá`
  }

  const metrics: HealthMetric[] = [
    {
      label: 'Điểm đánh giá trung bình',
      value: <RatingValue average={props.averageRating} total={props.totalReviews} />,
      detail: ratingDetail,
      ratio: safeRatio(props.averageRating, 5),
    },
    {
      label: 'Khách quay lại mua trong 30 ngày',
      value: formatPercent(repeatRate),
      detail: `${props.repeatBuyers.toLocaleString('vi-VN')} / ${props.activeBuyers.toLocaleString('vi-VN')} người mua`,
      ratio: repeatRate,
    },
    {
      label: 'Tiền đã thu (COD + VietQR) trên GMV',
      value: formatPercent(collectedRate),
      detail: `${formatCompactVnd(props.collectedRevenue)} / ${formatCompactVnd(props.grossMerchandiseValue)}`,
      ratio: collectedRate,
    },
    {
      label: 'Giá trị trung bình mỗi đơn',
      value: formatCompactVnd(averageOrderValue),
      detail: `${props.liveOrders.toLocaleString('vi-VN')} đơn chưa hủy`,
    },
  ]

  return <HealthPanel title="Chất lượng và giữ chân" metrics={metrics} />
}
