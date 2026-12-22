import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  Bell, CalendarClock, ChartNoAxesCombined, ChevronDown, ChevronLeft, ChevronRight,
  CircleUserRound, LayoutDashboard, LogOut, Menu, Scissors, Settings,
  Sparkles, Store, UserRoundCog, Users, X,
} from 'lucide-react'
import { useAuth } from '../AuthContext'

const ownerLinks = [
  { to: '/owner', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/owner/queue', label: 'Live Queue', icon: CalendarClock },
  { to: '/owner/customers', label: 'Customers', icon: CircleUserRound },
  { to: '/owner/staff', label: 'Staff & Chairs', icon: Users },
  { to: '/owner/services', label: 'Services', icon: Scissors },
  { to: '/owner/reports', label: 'Analytics', icon: ChartNoAxesCombined },
  { to: '/owner/salon', label: 'Salon Profile', icon: Store },
  { to: '/owner/settings', label: 'Settings', icon: Settings },
]

const barberLinks = [
  { to: '/barber', label: 'My Chair', icon: Scissors, end: true },
  { to: '/barber/settings', label: 'Settings', icon: Settings },
]

export function Layout({ children, role = 'OWNER' }) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const { session, logout } = useAuth()
  const navigate = useNavigate()
  const links = role === 'BARBER' ? barberLinks : ownerLinks
  const settingsPath = role === 'BARBER' ? '/barber/settings' : '/owner/settings'
  const roleLabel = role === 'BARBER' ? 'Barber' : 'Salon Owner'
  const badgeText = role === 'BARBER' ? 'BARBER CHAIR' : 'OWNER STUDIO'

  const signOut = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-pale text-charcoal">
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="anim-fade-in fixed inset-0 z-40 bg-deep/55 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-midnight text-white shadow-[8px_0_32px_rgba(28,26,43,0.16)] transition-all duration-250 ease-out ${
          collapsed ? 'w-[80px]' : 'w-[244px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex h-[68px] items-center gap-3 border-b border-white/10 px-4">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo to-darkindigo text-sm font-extrabold shadow-[0_6px_16px_-4px_rgba(98,91,145,0.7)]">
            T
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="font-heading text-base font-extrabold leading-none tracking-tight">THRYVE</div>
              <div className="mt-1 text-[9px] font-semibold tracking-[0.2em] text-softlavender/80">{badgeText}</div>
            </div>
          )}
          <button
            type="button"
            className="ml-auto rounded-lg p-1 text-softlavender hover:bg-white/10 lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <X size={19} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                `group relative flex h-10 items-center gap-3 rounded-xl px-3 text-[13px] font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-indigo text-white shadow-[0_8px_18px_-8px_rgba(98,91,145,0.85)]'
                    : 'text-softlavender/85 hover:bg-white/[0.06] hover:text-white'
                }`
              }
            >
              <Icon size={18} className="shrink-0 transition-transform duration-150 group-hover:scale-105" />
              {!collapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </nav>

        {!collapsed && (
          <div className="mx-3 mb-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Sparkles size={13} className="text-softlavender" />
              Live sync active
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-softlavender/70">
              Queue and chair states update automatically in real time.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="mx-auto mb-4 hidden h-8 w-8 place-items-center rounded-lg border border-white/10 text-softlavender/80 transition hover:bg-white/10 hover:text-white lg:grid"
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </aside>

      <div className={`min-h-screen transition-all duration-250 ease-out ${collapsed ? 'lg:pl-[80px]' : 'lg:pl-[244px]'}`}>
        <header className="sticky top-0 z-30 flex h-[64px] items-center gap-3 border-b border-border/80 bg-white/85 px-4 backdrop-blur-md md:px-6">
          <button
            type="button"
            aria-label="Open menu"
            className="grid h-9 w-9 place-items-center rounded-xl border border-border bg-white text-charcoal lg:hidden"
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={18} />
          </button>

          <div className="flex items-center gap-2 rounded-full border border-success/20 bg-success/10 px-3 py-1 text-[11px] font-semibold text-success">
            <span className="live-dot h-2 w-2 rounded-full bg-success" />
            <span>{role === 'BARBER' ? 'Barber Workstation' : 'Live Operations'}</span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {role === 'OWNER' && (
              <NavLink
                to="/owner/notifications"
                className="relative grid h-9 w-9 place-items-center rounded-xl border border-border/80 bg-white text-muted transition hover:bg-pale hover:text-midnight"
              >
                <Bell size={17} />
                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-error" />
              </NavLink>
            )}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((value) => !value)}
                className="flex items-center gap-2 rounded-xl border border-transparent px-2 py-1 transition hover:border-border hover:bg-pale/70"
              >
                <div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-softlavender to-lavender text-xs font-extrabold text-darkindigo">
                  {session?.user?.firstName?.[0] || 'T'}
                </div>
                <div className="hidden text-left sm:block">
                  <div className="text-xs font-bold leading-tight text-midnight">
                    {session?.user?.firstName || 'Account'} {session?.user?.lastName || ''}
                  </div>
                  <div className="text-[10px] font-medium text-muted">{roleLabel}</div>
                </div>
                <ChevronDown size={14} className={`text-muted transition-transform ${profileOpen ? 'rotate-180' : ''}`} />
              </button>
              {profileOpen && (
                <>
                  <button
                    type="button"
                    aria-label="Close menu"
                    className="fixed inset-0 z-10 cursor-default"
                    onClick={() => setProfileOpen(false)}
                  />
                  <div className="anim-scale-in absolute right-0 z-20 mt-2 w-48 overflow-hidden rounded-2xl border border-border bg-white p-1.5 shadow-[0_16px_40px_-10px_rgba(39,36,58,0.2)]">
                    <button
                      type="button"
                      onClick={() => { setProfileOpen(false); navigate(settingsPath) }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-charcoal transition hover:bg-pale"
                    >
                      <UserRoundCog size={15} className="text-indigo" />
                      Account settings
                    </button>
                    <button
                      type="button"
                      onClick={signOut}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-error transition hover:bg-rosemist"
                    >
                      <LogOut size={15} />
                      Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] p-4 md:p-6">{children}</main>
      </div>
    </div>
  )
}

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="anim-fade-up mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-heading text-2xl font-extrabold tracking-tight text-midnight md:text-[26px]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-xs font-medium text-muted md:text-[13px]">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  )
}
