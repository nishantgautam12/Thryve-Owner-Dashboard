import { useEffect } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

export function StatCard({ title, value, hint, icon: Icon, tone = 'indigo', delay = 0, onClick }) {
  const tones = {
    indigo: 'bg-indigo/10 text-indigo ring-indigo/15',
    green: 'bg-success/10 text-success ring-success/15',
    rose: 'bg-rose/35 text-darkindigo ring-rose/50',
    blue: 'bg-information/10 text-information ring-information/15',
    amber: 'bg-warning/15 text-warning ring-warning/20',
  }
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`card card-hover anim-fade-up flex min-h-[108px] w-full items-start justify-between gap-3 p-4 text-left ${delay ? `anim-stagger-${delay}` : ''}`}
    >
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{title}</p>
        <p className="mt-2 font-heading text-[28px] font-extrabold leading-none tracking-tight text-midnight tabular-nums">
          {value}
        </p>
        {hint && <p className="mt-2 truncate text-[11px] font-medium text-muted">{hint}</p>}
      </div>
      {Icon && (
        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 transition-transform duration-200 ${tones[tone] || tones.indigo}`}>
          <Icon size={19} />
        </div>
      )}
    </Tag>
  )
}

export function StatusBadge({ status }) {
  const s = (status || '').toUpperCase()
  const config = {
    ACTIVE: { cls: 'bg-success/10 text-success', dot: 'bg-success', label: 'Active' },
    AVAILABLE: { cls: 'bg-success/10 text-success', dot: 'bg-success live-dot', label: 'Available' },
    COMPLETED: { cls: 'bg-success/10 text-success', dot: 'bg-success', label: 'Completed' },
    APPROVED: { cls: 'bg-success/10 text-success', dot: 'bg-success', label: 'Approved' },
    OPEN: { cls: 'bg-success/10 text-success', dot: 'bg-success live-dot', label: 'Open' },
    IN_PROGRESS: { cls: 'bg-information/10 text-information', dot: 'bg-information live-dot', label: 'In Service' },
    ASSIGNED: { cls: 'bg-indigo/10 text-indigo', dot: 'bg-indigo live-dot', label: 'Assigned' },
    BUSY: { cls: 'bg-warning/15 text-warning', dot: 'bg-warning', label: 'Busy' },
    WAITING: { cls: 'bg-warning/15 text-warning', dot: 'bg-warning', label: 'Waiting' },
    PENDING: { cls: 'bg-warning/15 text-warning', dot: 'bg-warning', label: 'Pending' },
    SKIPPED: { cls: 'bg-error/10 text-error', dot: 'bg-error', label: 'Skipped' },
    SUSPENDED: { cls: 'bg-error/10 text-error', dot: 'bg-error', label: 'Suspended' },
    OFFLINE: { cls: 'bg-border/70 text-muted', dot: 'bg-muted', label: 'Offline' },
    INACTIVE: { cls: 'bg-border/70 text-muted', dot: 'bg-muted', label: 'Inactive' },
    OWNER: { cls: 'bg-indigo/10 text-indigo', dot: 'bg-indigo', label: 'Owner' },
    BARBER: { cls: 'bg-rose/40 text-darkindigo', dot: 'bg-darkindigo', label: 'Barber' },
  }
  const c = config[s] || { cls: 'bg-border/70 text-muted', dot: 'bg-muted', label: status || 'Unknown' }
  return (
    <span className={`status ${c.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} />
      {c.label}
    </span>
  )
}

export function EmptyState({ title = 'No records yet', text = 'Data will appear here when it is available.', action }) {
  return (
    <div className="anim-fade-in grid min-h-40 place-items-center rounded-2xl border border-dashed border-border bg-pale/55 p-7 text-center">
      <div>
        <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-cloud text-indigo">
          <AlertCircle size={22} />
        </div>
        <p className="font-heading text-base font-bold text-midnight">{title}</p>
        <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">{text}</p>
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  )
}

export function Skeleton({ rows = 3, className = '' }) {
  return (
    <div className={`space-y-3 ${className}`}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton-shimmer h-16 rounded-2xl" />
      ))}
    </div>
  )
}

export function Modal({ title, subtitle, children, onClose, maxWidth = 'max-w-xl' }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="anim-fade-in fixed inset-0 z-[80] grid place-items-center bg-deep/55 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.() }}
    >
      <div className={`anim-scale-in max-h-[90vh] w-full overflow-y-auto ${maxWidth} rounded-2xl border border-border/60 bg-white shadow-[0_24px_60px_-15px_rgba(28,26,43,0.4)]`}>
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border/80 bg-white/95 px-5 py-4 backdrop-blur">
          <div>
            <h2 className="font-heading text-lg font-extrabold text-midnight">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-pale hover:text-midnight"
          >
            <X size={17} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

export function Toast({ message, tone = 'success', onClose }) {
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => onClose?.(), 3600)
    return () => window.clearTimeout(timer)
  }, [message, onClose])

  if (!message) return null
  const styles = {
    success: 'border-success/25 bg-midnight text-white',
    error: 'border-error/40 bg-error text-white',
    info: 'border-indigo/30 bg-darkindigo text-white',
  }
  const Icon = tone === 'error' ? AlertCircle : tone === 'info' ? Info : CheckCircle2
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[100]">
      <div className={`anim-toast pointer-events-auto flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-2xl ${styles[tone] || styles.success}`}>
        <Icon size={17} className="shrink-0" />
        <span>{message}</span>
        <button type="button" onClick={onClose} className="ml-2 opacity-75 hover:opacity-100">
          <X size={15} />
        </button>
      </div>
    </div>
  )
}
