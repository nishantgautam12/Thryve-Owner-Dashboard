import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  Bell, CalendarClock, ChartNoAxesCombined, ChevronDown, ChevronLeft, ChevronRight,
  CircleUserRound, LayoutDashboard, LogOut, Menu, Search, Scissors, Settings,
  Users, UserRoundCog, X,
} from 'lucide-react'
import { useAuth } from '../AuthContext'

const ownerLinks = [
  { to: '/owner', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/owner/queue', label: 'Queue', icon: CalendarClock },
  { to: '/owner/customers', label: 'Customers', icon: CircleUserRound },
  { to: '/owner/staff', label: 'Staff', icon: Users },
  { to: '/owner/services', label: 'Services', icon: Scissors },
  { to: '/owner/reports', label: 'Reports', icon: ChartNoAxesCombined },
  { to: '/owner/settings', label: 'Settings', icon: Settings },
]

export function Layout({ children }) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const { session, logout } = useAuth()
  const navigate = useNavigate()
  const links = ownerLinks

  const signOut = async () => { await logout(); navigate('/login') }

  return (
    <div className="min-h-screen bg-pale text-charcoal">
      {mobileOpen && <button aria-label="Close navigation" className="fixed inset-0 z-40 bg-deep/50 lg:hidden" onClick={() => setMobileOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-midnight text-white transition-all ${collapsed ? 'w-[84px]' : 'w-[248px]'} ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="flex h-[72px] items-center gap-3 border-b border-white/10 px-5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo text-sm font-bold">T</div>
          {!collapsed && <div><div className="font-heading text-lg font-bold leading-none">THRYVE</div><div className="mt-1 text-[10px] tracking-[0.18em] text-softlavender">OWNER DASHBOARD</div></div>}
          <button className="ml-auto text-softlavender lg:hidden" onClick={() => setMobileOpen(false)}><X size={20} /></button>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-5">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={() => setMobileOpen(false)}
              className={({ isActive }) => `group flex h-11 items-center gap-3 rounded-lg px-3 text-sm transition ${isActive ? 'bg-indigo text-white' : 'text-softlavender hover:bg-white/5 hover:text-white'}`}>
              <Icon size={19} className="shrink-0" /><span className={collapsed ? 'hidden' : ''}>{label}</span>
            </NavLink>
          ))}
        </nav>
        <button onClick={() => setCollapsed((value) => !value)} className="mx-auto mb-5 hidden h-9 w-9 place-items-center rounded-lg border border-white/10 text-softlavender hover:bg-white/5 lg:grid">
          {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
        </button>
      </aside>

      <div className={`transition-all ${collapsed ? 'lg:pl-[84px]' : 'lg:pl-[248px]'}`}>
        <header className="sticky top-0 z-30 flex h-[72px] items-center gap-3 border-b border-border bg-white/95 px-4 backdrop-blur md:px-7">
          <button className="grid h-10 w-10 place-items-center rounded-lg border border-border lg:hidden" onClick={() => setMobileOpen(true)}><Menu size={20} /></button>
          <div className="hidden max-w-md flex-1 items-center gap-2 rounded-lg bg-pale px-3 md:flex">
            <Search size={17} className="text-muted" /><input className="h-10 w-full bg-transparent text-sm outline-none" placeholder="Search Thryve..." />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <NavLink to="/owner/notifications" className="relative grid h-10 w-10 place-items-center rounded-lg border border-border text-muted hover:bg-pale">
              <Bell size={18} /><span className="absolute right-2 top-2 h-2 w-2 rounded-full border-2 border-white bg-error" />
            </NavLink>
            <div className="relative">
              <button onClick={() => setProfileOpen((value) => !value)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-pale">
                <div className="grid h-9 w-9 place-items-center rounded-full bg-softlavender text-sm font-bold text-darkindigo">{session?.user?.firstName?.[0] || 'A'}</div>
                <div className="hidden text-left sm:block"><div className="text-sm font-semibold">{session?.user?.firstName || 'Account'} {session?.user?.lastName || ''}</div><div className="text-xs text-muted">Salon owner</div></div>
                <ChevronDown size={15} className="text-muted" />
              </button>
              {profileOpen && <div className="absolute right-0 mt-2 w-48 rounded-xl border border-border bg-white p-2 shadow-card">
                <button onClick={() => navigate('/owner/settings')} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-pale"><UserRoundCog size={16}/>Profile settings</button>
                <button onClick={signOut} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-error hover:bg-rosemist"><LogOut size={16}/>Sign out</button>
              </div>}
            </div>
          </div>
        </header>
        <main className="p-4 md:p-7">{children}</main>
      </div>
    </div>
  )
}

export function PageHeader({ title, subtitle, action }) {
  return <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><h1 className="font-heading text-2xl font-bold text-midnight md:text-[28px]">{title}</h1>{subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}</div>{action}</div>
}
