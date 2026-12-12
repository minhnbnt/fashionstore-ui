import { useMyConversations } from '@generated/endpoints/chat/chat'

import { useSessionQuery } from '@/hooks/useSession'
import { takeData } from '@/lib/api/apiAdapters'

export default function ChatUnreadBadge(props: { placement?: 'overlay' | 'inline' }) {
  const { data: session } = useSessionQuery()
  const isLoggedIn = session !== null && session !== undefined

  const convQuery = useMyConversations({
    query: {
      enabled: isLoggedIn,
    },
  })

  if (!isLoggedIn) {
    return null
  }

  let totalUnread = 0
  if (convQuery.data !== undefined) {
    const convList = takeData(convQuery.data)
    if (Array.isArray(convList)) {
      totalUnread = convList.reduce(function (sum, conv) {
        return sum + (conv.unreadCount ?? 0)
      }, 0)
    }
  }

  if (totalUnread === 0) {
    return null
  }

  let badgeText = String(totalUnread)
  if (totalUnread > 99) {
    badgeText = '99+'
  }

  if (props.placement === 'inline') {
    return (
      <span className="ml-auto rounded-full bg-rose-500 px-2 py-0.5 text-xs font-bold text-white tabular-nums">
        {badgeText}
      </span>
    )
  }

  return (
    <span
      id="header-messages-badge"
      data-testid="header-messages-badge"
      className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-extrabold text-white tabular-nums shadow"
    >
      {badgeText}
    </span>
  )
}
