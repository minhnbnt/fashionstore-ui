import { Link } from 'react-router'

import { cn, FOCUS_RING_CLASS } from '@/lib/ui/styles'

interface Props {
  /** Đi tới route khác (admin dùng URL có bộ lọc). */
  to?: string
  /** Đổi tab tại chỗ (kênh người bán điều hướng bằng tab, không bằng URL). */
  onSelect?: () => void
  className: string
  /** Lớp chỉ thêm khi phần tử bấm được (hover, cursor). */
  interactiveClassName: string
  children: React.ReactNode
}

/**
 * Một hàng/ô trong panel dashboard: là link khi có `to`, là nút khi có `onSelect`,
 * còn không thì chỉ là khối tĩnh (span, để đặt được cả trong tiêu đề). Giữ cho các panel dùng
 * chung được giữa admin và shop.
 */
export default function ActionTarget({
  to,
  onSelect,
  className,
  interactiveClassName,
  children,
}: Props) {
  if (to !== undefined) {
    return (
      <Link to={to} className={cn(className, interactiveClassName, FOCUS_RING_CLASS)}>
        {children}
      </Link>
    )
  }

  if (onSelect !== undefined) {
    return (
      <button
        type="button"
        onClick={onSelect}
        className={cn(className, interactiveClassName, 'w-full text-left', FOCUS_RING_CLASS)}
      >
        {children}
      </button>
    )
  }

  return <span className={className}>{children}</span>
}
