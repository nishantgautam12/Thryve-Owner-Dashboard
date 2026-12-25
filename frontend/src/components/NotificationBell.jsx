import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck, Trash2, Volume2, VolumeX } from 'lucide-react'
import { api, unwrap } from '../api'
import {
  isNotificationSoundEnabled,
  playThryveNotificationSound,
  setNotificationSoundEnabled,
} from '../lib/sound'

function resolveRoute(deepLink, role) {
  if (!deepLink) return null
  if (role === 'BARBER') {
    if (deepLink.startsWith('/barber')) return deepLink
    return '/barber'
  }
  if (deepLink === '/queue') return '/owner/queue'
  if (deepLink === '/staff') return '/owner/staff'
  if (deepLink === '/reports') return '/owner/reports'
  if (deepLink === '/customers') return '/owner/customers'
  if (deepLink.startsWith('/owner')) return deepLink
  return '/owner'
}

export function NotificationBell({ role = 'OWNER' }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('all')
  const [soundOn, setSoundOn] = useState(() => isNotificationSoundEnabled())
  const seenIdsRef = useRef(null)

  const listQuery = useQuery({
    queryKey: ['notifications', filter],
    refetchInterval: 15_000,
    queryFn: async () =>
      unwrap(await api.get('/notifications', { params: { limit: 30, filter } })),
  })

  const markRead = useMutation({
    mutationFn: (id) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const markAllRead = useMutation({
    mutationFn: () => api.post('/notifications/read-all'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const remove = useMutation({
    mutationFn: (id) => api.delete(`/notifications/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const notifications = listQuery.data?.notifications || []
  const unreadCount = listQuery.data?.unreadCount || 0

  // Play foreground scissors chime once when a brand-new unread notification arrives
  useEffect(() => {
    if (!listQuery.data) return
    const currentIds = new Set(notifications.map((n) => n.id))
    if (seenIdsRef.current === null) {
      seenIdsRef.current = currentIds
      return
    }
    const hasNewUnread = notifications.some((n) => !n.read && !seenIdsRef.current.has(n.id))
    seenIdsRef.current = currentIds
    if (hasNewUnread && soundOn) {
      playThryveNotificationSound(false)
    }
  }, [listQuery.data, notifications, soundOn])

  const toggleSound = () => {
    const next = !soundOn
    setSoundOn(next)
    setNotificationSoundEnabled(next)
    if (next) playThryveNotificationSound(true)
  }

  const handleOpenItem = (n) => {
    if (!n.read) markRead.mutate(n.id)
    const target = resolveRoute(n.deepLink, role)
    if (target) {
      setOpen(false)
      navigate(target)
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative grid h-9 w-9 place-items-center rounded-xl border border-border/80 bg-white text-muted transition hover:border-lavender hover:bg-pale hover:text-midnight"
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-error px-1 text-[10px] font-bold text-white shadow">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close notifications"
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="anim-scale-in absolute right-0 z-20 mt-2 w-[360px] max-w-[92vw] overflow-hidden rounded-2xl border border-border bg-white shadow-[0_20px_50px_-14px_rgba(39,36,58,0.28)]">
            <div className="flex items-center justify-between border-b border-border/80 px-4 py-3">
              <div>
                <p className="font-heading text-sm font-extrabold text-midnight">Notifications</p>
                <p className="text-[10px] font-medium text-muted">
                  {unreadCount > 0 ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}` : 'All caught up'}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleSound}
                  title={soundOn ? 'Mute notification sound' : 'Enable notification sound'}
                  className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-pale hover:text-indigo"
                >
                  {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
                </button>
                <button
                  type="button"
                  onClick={() => playThryveNotificationSound(true)}
                  title="Test notification sound"
                  className="rounded-lg bg-pale px-2 py-1 text-[10px] font-bold text-indigo transition hover:bg-cloud"
                >
                  Test
                </button>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllRead.mutate()}
                    disabled={markAllRead.isPending}
                    title="Mark all as read"
                    className="grid h-8 w-8 place-items-center rounded-lg text-indigo transition hover:bg-pale disabled:opacity-50"
                  >
                    <CheckCheck size={15} />
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 border-b border-border/70 bg-pale/50 px-3 py-2">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  filter === 'all' ? 'bg-white text-midnight shadow-sm' : 'text-muted hover:text-midnight'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  filter === 'unread' ? 'bg-white text-midnight shadow-sm' : 'text-muted hover:text-midnight'
                }`}
              >
                Unread{unreadCount > 0 ? ` (${unreadCount})` : ''}
              </button>
            </div>

            <div className="max-h-[360px] divide-y divide-border/70 overflow-y-auto">
              {listQuery.isLoading ? (
                <div className="space-y-2 p-4">
                  <div className="skeleton-shimmer h-12 rounded-xl" />
                  <div className="skeleton-shimmer h-12 rounded-xl" />
                </div>
              ) : listQuery.isError ? (
                <div className="p-6 text-center">
                  <p className="text-xs font-semibold text-error">Unable to load notifications.</p>
                  <button
                    type="button"
                    onClick={() => listQuery.refetch()}
                    className="mt-2 rounded-lg bg-pale px-3 py-1.5 text-[11px] font-semibold text-indigo hover:bg-cloud"
                  >
                    Retry
                  </button>
                </div>
              ) : notifications.length === 0 ? (
                <div className="p-8 text-center">
                  <div className="mx-auto mb-2.5 grid h-10 w-10 place-items-center rounded-2xl bg-pale text-indigo">
                    <Bell size={18} />
                  </div>
                  <p className="text-xs font-bold text-midnight">
                    {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
                  </p>
                  <p className="mt-1 text-[11px] text-muted">
                    {filter === 'unread'
                      ? 'Switch to All to review past salon activity.'
                      : 'Queue joins, assignments, and staff updates will appear here.'}
                  </p>
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`flex items-start gap-2.5 px-4 py-3 transition ${
                      n.read ? 'bg-white hover:bg-pale/40' : 'bg-indigo/[0.045] hover:bg-indigo/[0.07]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenItem(n)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-indigo" />}
                        <p className={`truncate text-xs ${n.read ? 'font-semibold text-charcoal' : 'font-bold text-midnight'}`}>
                          {n.title}
                        </p>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{n.body}</p>
                      <p className="mt-1 text-[10px] text-muted/75">
                        {new Date(n.createdAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete notification"
                      onClick={() => remove.mutate(n.id)}
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-rosemist hover:text-error"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
