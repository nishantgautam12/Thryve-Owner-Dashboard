import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck, Trash2, Volume2, VolumeX } from 'lucide-react'
import { api, unwrap } from '../api'
import {
  isNotificationSoundEnabled,
  playThryveNotificationSound,
  setNotificationSoundEnabled,
} from '../lib/sound'

export function NotificationBell() {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [soundOn, setSoundOn] = useState(() => isNotificationSoundEnabled())

  const listQuery = useQuery({
    queryKey: ['notifications'],
    refetchInterval: 20_000,
    queryFn: async () => unwrap(await api.get('/notifications', { params: { limit: 25 } })),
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

  const toggleSound = () => {
    const next = !soundOn
    setSoundOn(next)
    setNotificationSoundEnabled(next)
    if (next) playThryveNotificationSound(true)
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Notifications"
        onClick={() => setOpen((v) => !v)}
        className="relative grid h-9 w-9 place-items-center rounded-xl border border-border/80 bg-white text-muted transition hover:bg-pale hover:text-midnight"
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 grid min-w-[18px] h-[18px] place-items-center rounded-full bg-error px-1 text-[10px] font-bold text-white shadow">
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
          <div className="anim-scale-in absolute right-0 z-20 mt-2 w-[340px] max-w-[92vw] overflow-hidden rounded-2xl border border-border bg-white shadow-[0_20px_50px_-14px_rgba(39,36,58,0.28)]">
            <div className="flex items-center justify-between border-b border-border/80 px-4 py-3">
              <div>
                <p className="font-heading text-sm font-extrabold text-midnight">Notifications</p>
                <p className="text-[10px] text-muted">{unreadCount} unread</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleSound}
                  title={soundOn ? 'Mute notification sound' : 'Enable notification sound'}
                  className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-pale hover:text-indigo"
                >
                  {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
                </button>
                <button
                  type="button"
                  onClick={() => playThryveNotificationSound(true)}
                  className="rounded-lg bg-pale px-2 py-1 text-[10px] font-bold text-indigo hover:bg-cloud"
                >
                  Test
                </button>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllRead.mutate()}
                    title="Mark all read"
                    className="grid h-8 w-8 place-items-center rounded-lg text-indigo hover:bg-pale"
                  >
                    <CheckCheck size={15} />
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-[360px] divide-y divide-border/70 overflow-y-auto">
              {listQuery.isLoading ? (
                <p className="p-5 text-center text-xs text-muted">Loading notifications…</p>
              ) : listQuery.isError ? (
                <p className="p-5 text-center text-xs text-error">Unable to load notifications.</p>
              ) : notifications.length === 0 ? (
                <p className="p-6 text-center text-xs text-muted">You’re all caught up! No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`flex items-start gap-2.5 px-4 py-3 transition ${n.read ? 'bg-white' : 'bg-indigo/[0.04]'}`}
                  >
                    <button
                      type="button"
                      onClick={() => { if (!n.read) markRead.mutate(n.id) }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-indigo" />}
                        <p className="truncate text-xs font-bold text-midnight">{n.title}</p>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{n.body}</p>
                      <p className="mt-1 text-[10px] text-muted/75">
                        {new Date(n.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete notification"
                      onClick={() => remove.mutate(n.id)}
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted hover:bg-rosemist hover:text-error"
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
