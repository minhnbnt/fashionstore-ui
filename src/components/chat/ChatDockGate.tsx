import { Suspense, lazy } from 'react'
import { useLocation } from 'react-router'

// ChatDock gộp cả trợ lý và chat shop; gate tĩnh này giữ điều kiện ẩn/hiện
// theo route để không tải chunk chat vô ích ở vùng seller/admin.
const ChatDock = lazy(() => import('./ChatDock'))

/** Điều kiện hiện ChatDock — chỉ ẩn theo route: vùng seller/admin và /messages.
 *  Admin đăng nhập vẫn thấy dock ở các trang thường như customer.
 *  Khách chưa đăng nhập vẫn thấy dock (chỉ có tab Trợ lý, tab Tin nhắn ẩn trong dock). */
export default function ChatDockGate() {
  const location = useLocation()

  const isSellerDashboard = location.pathname === '/shop' || location.pathname.startsWith('/shop/')
  if (
    isSellerDashboard ||
    location.pathname.startsWith('/admin') ||
    location.pathname === '/messages'
  ) {
    return null
  }

  return (
    <Suspense fallback={null}>
      <ChatDock />
    </Suspense>
  )
}
