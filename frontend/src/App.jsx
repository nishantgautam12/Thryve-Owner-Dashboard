import { useMemo, useState } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  ArrowRight, CalendarClock, Check, CircleDollarSign, Clock3, Copy,
  Plus, Scissors, Search, SkipForward, Sparkles, Store, TrendingUp,
  UserPlus, Users,
} from 'lucide-react'
import { api, unwrap } from './api'
import { useAuth } from './AuthContext'
import { Layout, PageHeader } from './components/Layout'
import { EmptyState, Modal, Skeleton, StatCard, StatusBadge, Toast } from './components/ui'
import { BarberWorkspace } from './pages/BarberWorkspace'
import { ImageUploader } from './components/ImageUploader'

const inr = (v) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0)

const ownerSalonIdFrom = (session) => {
  const m = session?.memberships?.find((x) => x.role === 'OWNER')
  return m?.salonId?.id || m?.salonId?._id || m?.salonId
}
const barberSalonIdFrom = (session) => {
  const m = session?.memberships?.find((x) => x.role === 'BARBER' && x.status === 'ACTIVE')
    || session?.memberships?.find((x) => x.role === 'BARBER')
  return m?.salonId?.id || m?.salonId?._id || m?.salonId
}
const omitBlank = (values) =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== '' && value !== undefined))
const useSalonId = () => ownerSalonIdFrom(useAuth().session)

function ProtectedOwner() {
  const { session, loading } = useAuth()
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-pale">
        <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-indigo border-t-transparent" />
      </div>
    )
  }
  if (!session || session.user?.platformRole === 'SUPER_ADMIN') return <Navigate to="/login" replace />
  if (!ownerSalonIdFrom(session)) {
    if (barberSalonIdFrom(session)) return <Navigate to="/barber" replace />
    return <Navigate to="/login" replace />
  }
  return <Layout role="OWNER"><Outlet /></Layout>
}

function ProtectedBarber() {
  const { session, loading } = useAuth()
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-pale">
        <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-indigo border-t-transparent" />
      </div>
    )
  }
  if (!session || session.user?.platformRole === 'SUPER_ADMIN') return <Navigate to="/login" replace />
  if (!barberSalonIdFrom(session)) {
    if (ownerSalonIdFrom(session)) return <Navigate to="/owner" replace />
    return <Navigate to="/login" replace />
  }
  return <Layout role="BARBER"><Outlet /></Layout>
}

function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { login, logout } = useAuth()
  const navigate = useNavigate()

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const s = await login(email, password)
      if (s.user?.platformRole === 'SUPER_ADMIN') {
        await logout()
        setError('Super Admin accounts should sign in on the Super Admin portal.')
        return
      }
      if (ownerSalonIdFrom(s)) {
        navigate('/owner', { replace: true })
        return
      }
      if (barberSalonIdFrom(s)) {
        navigate('/barber', { replace: true })
        return
      }
      await logout()
      setError('No active salon membership found for this account.')
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Unable to sign in.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen bg-pale lg:grid-cols-[1.1fr_460px]">
      <div
        className="relative hidden overflow-hidden lg:block"
        style={{
          backgroundImage:
            "linear-gradient(135deg, rgba(28,26,43,0.92) 0%, rgba(73,67,111,0.55) 100%), url('https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1600&q=85')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="anim-fade-up absolute left-10 top-9 flex items-center gap-3 text-white">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-indigo font-heading text-base font-extrabold shadow-lg">T</div>
          <div>
            <div className="font-heading text-xl font-extrabold leading-none">THRYVE</div>
            <div className="mt-1 text-[10px] tracking-[0.2em] text-softlavender">SALON WORKSPACE</div>
          </div>
        </div>
        <div className="anim-fade-up anim-stagger-2 absolute bottom-12 left-10 max-w-md text-white">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-softlavender backdrop-blur">
            <Sparkles size={13} />
            Real-time queue & chair management
          </div>
          <h2 className="font-heading text-4xl font-extrabold leading-tight">
            Run every chair with clarity and speed.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-softlavender/90">
            Built for salon owners and barbers — live queue tracking, instant walk-ins, team availability, and real-time analytics in one place.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="anim-scale-in w-full max-w-[380px] rounded-3xl border border-border/80 bg-white p-7 shadow-[0_20px_50px_-20px_rgba(39,36,58,0.18)]">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-indigo">Thryve Workspace</p>
          <h1 className="mt-1.5 font-heading text-3xl font-extrabold text-midnight">Welcome back</h1>
          <p className="mt-1.5 text-sm text-muted">Sign in as a Salon Owner or Barber.</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label className="label">Email address</label>
              <input
                className="input"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@salon.com"
              />
            </div>
            <div>
              <label className="label">Password</label>
              <input
                className="input"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
              />
            </div>
            {error && (
              <div className="anim-fade-in rounded-xl border border-error/20 bg-rosemist px-3.5 py-2.5 text-xs font-medium text-error">
                {error}
              </div>
            )}
            <button className="btn-primary h-11 w-full" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
              <ArrowRight size={17} />
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}

function OwnerOverview() {
  const salonId = useSalonId()
  const navigate = useNavigate()
  const end = useMemo(() => new Date().toISOString().slice(0, 10), [])
  const start = useMemo(() => new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10), [])

  const q = useQuery({
    queryKey: ['owner-dashboard', salonId],
    enabled: !!salonId,
    refetchInterval: 15_000,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/owner/dashboard`)).dashboard,
  })
  const salon = useQuery({
    queryKey: ['owner-salon', salonId],
    enabled: !!salonId,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}`)).salon,
  })
  const staff = useQuery({
    queryKey: ['memberships', salonId],
    enabled: !!salonId,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/memberships`)).memberships || [],
  })
  const analytics = useQuery({
    queryKey: ['analytics-7d', salonId, start, end],
    enabled: !!salonId,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/owner/analytics`, { params: { from: start, to: end } })).analytics,
  })
  const visitsQ = useQuery({
    queryKey: ['visits', salonId, 'ACTIVE_PREVIEW'],
    enabled: !!salonId,
    refetchInterval: 15_000,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/visits`, { params: { page: 1, pageSize: 8 } })).visits || [],
  })

  if (q.isLoading) {
    return (
      <div className="space-y-4">
        <div className="skeleton-shimmer h-32 rounded-2xl" />
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="skeleton-shimmer h-28 rounded-2xl" />
          <div className="skeleton-shimmer h-28 rounded-2xl" />
          <div className="skeleton-shimmer h-28 rounded-2xl" />
          <div className="skeleton-shimmer h-28 rounded-2xl" />
        </div>
        <Skeleton rows={3} />
      </div>
    )
  }

  if (q.isError) {
    return (
      <EmptyState
        title="Dashboard unavailable"
        text={q.error?.response?.data?.error?.message || 'The owner dashboard endpoint could not be reached.'}
      />
    )
  }

  const data = q.data
  const queue = data?.queue
  const chartData = (analytics.data?.daily || []).map((d) => ({
    day: d.date?.slice(5),
    revenue: d.completedServiceValue || 0,
    visits: d.completedVisits || 0,
  }))
  const liveVisits = (visitsQ.data || []).filter((v) => ['WAITING', 'ASSIGNED', 'IN_PROGRESS'].includes(v.status))
  const barbers = (staff.data || []).filter((m) => m.role === 'BARBER')

  return (
    <div className="space-y-4">
      {/* Compact Premium Hero Strip */}
      <section
        className="anim-fade-up relative overflow-hidden rounded-2xl bg-midnight text-white shadow-[0_14px_34px_-14px_rgba(39,36,58,0.45)]"
        style={{
          backgroundImage:
            "linear-gradient(100deg, rgba(28,26,43,0.94) 0%, rgba(73,67,111,0.72) 55%, rgba(98,91,145,0.28) 100%), url('https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1400&q=80')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between md:px-7">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/12 px-2.5 py-0.5 text-[11px] font-semibold text-white/95 backdrop-blur">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {salon.data?.queueIntakeEnabled ? 'Accepting Queue Entries' : 'Queue Intake Paused'}
            </div>
            <h1 className="font-heading text-2xl font-extrabold tracking-tight md:text-[26px]">
              {salon.data?.name || 'Thryve Salon'}
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-softlavender">
              <Store size={13} />
              {[salon.data?.address?.city, salon.data?.address?.state].filter(Boolean).join(', ') || salon.data?.timezone || 'Live operations dashboard'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/owner/queue?walkin=1" className="btn-primary bg-white text-midnight shadow-none hover:bg-softlavender hover:text-midnight">
              <Plus size={16} />
              Add Walk-in
            </Link>
            <Link to="/owner/queue" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20">
              Live Queue
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      {/* Real-Data KPI Row */}
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="In Queue Now"
          value={(queue?.waitingCount || 0) + (queue?.activeCount || 0)}
          hint={`${queue?.waitingCount || 0} waiting · ${queue?.activeCount || 0} in chair`}
          icon={Users}
          tone="indigo"
          delay={1}
          onClick={() => navigate('/owner/queue')}
        />
        <StatCard
          title="Completed Today"
          value={data?.completedVisitsToday || 0}
          hint={`${analytics.data?.completedVisits || 0} in last 7 days`}
          icon={Scissors}
          tone="rose"
          delay={2}
          onClick={() => navigate('/owner/reports')}
        />
        <StatCard
          title="Today's Revenue"
          value={inr(data?.completedServiceValueToday)}
          hint={`${inr(analytics.data?.completedServiceValue)} last 7 days`}
          icon={CircleDollarSign}
          tone="green"
          delay={3}
          onClick={() => navigate('/owner/reports')}
        />
        <StatCard
          title="Available Barbers"
          value={`${data?.availableBarbers ?? queue?.availableBarbers ?? 0} / ${barbers.length || queue?.totalBarbers || 0}`}
          hint={`${queue?.activeBarbers || 0} active on shift`}
          icon={CalendarClock}
          tone="blue"
          delay={4}
          onClick={() => navigate('/owner/staff')}
        />
      </div>

      {/* Main Bento Grid */}
      <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        {/* Real 7-Day Trend Chart */}
        <section className="card anim-fade-up anim-stagger-2 p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-base font-extrabold text-midnight">7-Day Revenue Trend</h2>
              <p className="text-[11px] text-muted">Completed service value over the past week</p>
            </div>
            <Link to="/owner/reports" className="inline-flex items-center gap-1 rounded-lg bg-pale px-2.5 py-1.5 text-xs font-semibold text-indigo transition hover:bg-cloud">
              <TrendingUp size={13} />
              Full Report
            </Link>
          </div>
          {chartData.length ? (
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#625B91" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#625B91" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#EAE8F2" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#777583' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#777583' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val, name) => [name === 'revenue' ? inr(val) : val, name === 'revenue' ? 'Service Value' : 'Visits']}
                    contentStyle={{ borderRadius: 12, border: '1px solid #DDD9E7', boxShadow: '0 8px 24px rgba(39,36,58,0.12)', fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="revenue" stroke="#625B91" strokeWidth={2.5} fill="url(#revGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState title="No completed services yet" text="As barbers complete services, your daily trend will appear here." />
          )}
        </section>

        {/* Live Queue Snapshot */}
        <section className="card anim-fade-up anim-stagger-3 flex flex-col p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-heading text-base font-extrabold text-midnight">Live Queue</h2>
              <p className="text-[11px] text-muted">Active and waiting customers</p>
            </div>
            <Link to="/owner/queue" className="text-xs font-bold text-indigo hover:underline">View all →</Link>
          </div>
          {liveVisits.length ? (
            <div className="divide-y divide-border/70">
              {liveVisits.slice(0, 5).map((v) => (
                <Link
                  key={v.id}
                  to="/owner/queue"
                  className="flex items-center gap-3 py-2.5 transition hover:translate-x-0.5"
                >
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-pale font-heading text-xs font-extrabold text-indigo">
                    #{v.tokenNumber}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-midnight">
                      {(v.services || []).map((s) => s.name).join(', ') || 'Walk-in visit'}
                    </p>
                    <p className="text-[10px] text-muted">{v.source} · {inr(v.serviceTotal)}</p>
                  </div>
                  <StatusBadge status={v.status} />
                </Link>
              ))}
            </div>
          ) : (
            <div className="grid flex-1 place-items-center py-8 text-center">
              <div>
                <Check className="mx-auto mb-2 text-success" size={24} />
                <p className="text-sm font-bold text-midnight">Queue is clear</p>
                <p className="text-xs text-muted">No customers currently waiting.</p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Bento Row: Team Status + Top Services */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card anim-fade-up anim-stagger-4 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-heading text-base font-extrabold text-midnight">Chair & Barber Status</h2>
            <Link to="/owner/staff" className="text-xs font-bold text-indigo hover:underline">Manage →</Link>
          </div>
          {barbers.length ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {barbers.slice(0, 6).map((m, i) => {
                const u = m.userId || m.user || {}
                return (
                  <div key={m.id || m._id || i} className="flex items-center gap-3 rounded-xl border border-border/70 bg-pale/45 p-3">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-softlavender font-heading text-xs font-extrabold text-darkindigo">
                      {u.firstName?.[0] || 'B'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-midnight">{u.firstName || 'Barber'} {u.lastName || ''}</p>
                      <p className="text-[10px] text-muted">{m.status === 'ACTIVE' ? 'Active shift' : 'Inactive'}</p>
                    </div>
                    <StatusBadge status={m.barberAvailability || m.status} />
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState title="No barbers yet" text="Add barbers in Staff & Chairs to start taking queue visits." />
          )}
        </section>

        <section className="card anim-fade-up anim-stagger-5 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-heading text-base font-extrabold text-midnight">Top Services (7d)</h2>
            <Link to="/owner/services" className="text-xs font-bold text-indigo hover:underline">Catalog →</Link>
          </div>
          {analytics.data?.topServices?.length ? (
            <div className="space-y-2.5">
              {analytics.data.topServices.slice(0, 4).map((s) => {
                const maxCount = analytics.data.topServices[0]?.visitCount || 1
                const pct = Math.max(8, Math.round((s.visitCount / maxCount) * 100))
                return (
                  <div key={s.serviceName} className="rounded-xl bg-pale/60 px-3.5 py-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-midnight">{s.serviceName}</span>
                      <span className="font-heading font-extrabold text-indigo tabular-nums">{inr(s.serviceValue)}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-cloud">
                        <div className="h-full rounded-full bg-gradient-to-r from-indigo to-lavender transition-all duration-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-[10px] font-semibold text-muted">{s.visitCount} visits</span>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState title="No service data yet" text="Top services will rank here as visits are completed." />
          )}
        </section>
      </div>
    </div>
  )
}

function OwnerQueue() {
  const salonId = useSalonId()
  const qc = useQueryClient()
  const [filter, setFilter] = useState('ALL')
  const [search, setSearch] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [ids, setIds] = useState([])
  const [selected, setSelected] = useState(() => new URLSearchParams(window.location.search).get('walkin') ? 'walk-in' : null)
  const [trackingToken, setTrackingToken] = useState(null)
  const [toast, setToast] = useState(null)

  const queue = useQuery({
    queryKey: ['queue', salonId],
    enabled: !!salonId,
    refetchInterval: 8000,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/queue`)).queue,
  })
  const visits = useQuery({
    queryKey: ['visits', salonId],
    enabled: !!salonId,
    refetchInterval: 8000,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/visits`, { params: { page: 1, pageSize: 50 } })).visits || [],
  })
  const services = useQuery({
    queryKey: ['queue-services', salonId],
    enabled: !!salonId,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/services`, { params: { page: 1, pageSize: 100 } })).services || [],
  })

  const walk = useMutation({
    mutationFn: () =>
      api.post(`/salons/${salonId}/walk-ins`, { customerName: name, phone, serviceIds: ids }, { headers: { 'Idempotency-Key': crypto.randomUUID() } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['queue', salonId] })
      qc.invalidateQueries({ queryKey: ['visits', salonId] })
      qc.invalidateQueries({ queryKey: ['owner-dashboard', salonId] })
      setName('')
      setPhone('')
      setIds([])
      setSelected(null)
      setToast({ message: 'Walk-in added to queue!', tone: 'success' })
    },
    onError: (e) => setToast({ message: e.response?.data?.error?.message || 'Unable to add walk-in.', tone: 'error' }),
  })
  const skip = useMutation({
    mutationFn: (id) => api.post(`/salons/${salonId}/visits/${id}/skip`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['visits', salonId] })
      qc.invalidateQueries({ queryKey: ['queue', salonId] })
      setToast({ message: 'Visit marked as skipped.', tone: 'info' })
    },
    onError: (e) => setToast({ message: e.response?.data?.error?.message || 'Cannot skip this visit.', tone: 'error' }),
  })
  const rotateTracking = useMutation({
    mutationFn: (id) => api.post(`/salons/${salonId}/visits/${id}/tracking-token`),
    onSuccess: (response) => {
      setTrackingToken(unwrap(response))
      setToast({ message: 'New tracking token generated.', tone: 'success' })
    },
  })

  const activeServices = (services.data || []).filter((s) => s.active !== false)
  const selectedTotal = activeServices.filter((s) => ids.includes(s.id || s._id)).reduce((sum, s) => sum + (s.price || 0), 0)
  const selectedDuration = activeServices.filter((s) => ids.includes(s.id || s._id)).reduce((sum, s) => sum + (s.estimatedDuration || 0), 0)

  const filteredVisits = useMemo(() => {
    const list = visits.data || []
    return list.filter((v) => {
      const matchStatus = filter === 'ALL' || v.status === filter
      const q = search.trim().toLowerCase()
      const matchSearch = !q ||
        String(v.tokenNumber).includes(q) ||
        (v.services || []).some((s) => s.name?.toLowerCase().includes(q))
      return matchStatus && matchSearch
    })
  }, [visits.data, filter, search])

  const tabs = [
    { key: 'ALL', label: 'All' },
    { key: 'WAITING', label: 'Waiting' },
    { key: 'ASSIGNED', label: 'Assigned' },
    { key: 'IN_PROGRESS', label: 'In Service' },
    { key: 'COMPLETED', label: 'Completed' },
    { key: 'SKIPPED', label: 'Skipped' },
  ]

  return (
    <>
      <PageHeader
        title="Live Queue"
        subtitle="Real-time customer flow and walk-in management"
        action={
          <button type="button" className="btn-primary" onClick={() => setSelected('walk-in')}>
            <Plus size={17} />
            Add walk-in
          </button>
        }
      />

      <div className="grid gap-3.5 sm:grid-cols-3">
        <StatCard title="Waiting" value={queue.data?.waitingCount || 0} hint="In queue now" icon={Users} tone="indigo" delay={1} />
        <StatCard title="In Service" value={queue.data?.activeCount || 0} hint="Currently in chairs" icon={Clock3} tone="blue" delay={2} />
        <StatCard title="Available Barbers" value={queue.data?.availableBarbers || 0} hint="Ready to take next" icon={Check} tone="green" delay={3} />
      </div>

      <div className="card anim-fade-up anim-stagger-2 mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 px-4 py-3.5 md:px-5">
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setFilter(t.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  filter === t.key
                    ? 'bg-indigo text-white shadow-sm'
                    : 'bg-pale text-muted hover:bg-cloud hover:text-midnight'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex items-center rounded-xl border border-border bg-pale/50 px-3 focus-within:border-indigo focus-within:bg-white">
            <Search size={14} className="text-muted" />
            <input
              className="h-9 w-44 bg-transparent px-2 text-xs outline-none"
              placeholder="Search token or service"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="divide-y divide-border/70">
          {filteredVisits.length ? (
            filteredVisits.map((v) => {
              const id = v.id || v._id
              const canSkip = v.status === 'WAITING' || v.status === 'ASSIGNED'
              return (
                <div
                  key={id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelected(v)}
                  onKeyDown={(e) => { if (e.key === 'Enter') setSelected(v) }}
                  className="flex w-full cursor-pointer items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-pale/60 md:px-5"
                >
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-pale to-cloud font-heading text-sm font-extrabold text-indigo">
                    #{v.tokenNumber}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-midnight">
                      {(v.services || []).map((s) => s.name).join(', ') || v.customerSnapshot?.name || 'Visit'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {v.source || 'Walk-in'} · {inr(v.serviceTotal)} · {v.createdAt ? new Date(v.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </p>
                  </div>
                  <StatusBadge status={v.status} />
                  {canSkip && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); skip.mutate(id) }}
                      className="btn-secondary h-8 px-3 text-xs"
                    >
                      <SkipForward size={13} />
                      Skip
                    </button>
                  )}
                </div>
              )
            })
          ) : (
            <div className="p-5">
              <EmptyState title="No matching visits" text="No queue entries match the current filter." />
            </div>
          )}
        </div>
      </div>

      {selected && (
        <Modal
          title={selected === 'walk-in' ? 'Add Walk-in Customer' : `Token #${selected.tokenNumber}`}
          subtitle={selected === 'walk-in' ? 'Instantly queue a customer at the desk' : `Source: ${selected.source || 'Walk-in'}`}
          onClose={() => { setSelected(null); setTrackingToken(null) }}
        >
          {selected === 'walk-in' ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">Customer Name</label>
                  <input className="input" placeholder="e.g. Arjun Mehta" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div>
                  <label className="label">Phone Number</label>
                  <input className="input" placeholder="10-digit number" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="label">Services</label>
                <div className="max-h-48 space-y-1.5 overflow-auto rounded-xl border border-border p-2">
                  {activeServices.map((s) => {
                    const id = s.id || s._id
                    const checked = ids.includes(id)
                    return (
                      <label
                        key={id}
                        className={`flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm transition ${
                          checked ? 'bg-indigo/10 font-semibold text-indigo' : 'hover:bg-pale'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => setIds(e.target.checked ? [...ids, id] : ids.filter((x) => x !== id))}
                          />
                          {s.name}
                        </span>
                        <span className="text-xs font-bold">{s.estimatedDuration}m · {inr(s.price)}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
              {ids.length > 0 && (
                <div className="flex items-center justify-between rounded-xl bg-pale px-4 py-2.5 text-xs font-semibold">
                  <span className="text-muted">{ids.length} service(s) · ~{selectedDuration} min</span>
                  <span className="font-heading text-sm font-extrabold text-indigo">{inr(selectedTotal)}</span>
                </div>
              )}
              <button
                type="button"
                className="btn-primary w-full"
                disabled={!name || phone.length < 8 || !ids.length || walk.isPending}
                onClick={() => walk.mutate()}
              >
                {walk.isPending ? 'Adding…' : 'Add to Queue'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-pale/60 p-4 text-sm">
                <div>
                  <p className="text-[11px] uppercase text-muted">Status</p>
                  <div className="mt-1"><StatusBadge status={selected.status} /></div>
                </div>
                <div>
                  <p className="text-[11px] uppercase text-muted">Total Amount</p>
                  <p className="mt-1 font-heading text-lg font-extrabold text-indigo">{inr(selected.serviceTotal)}</p>
                </div>
              </div>
              {(selected.services || []).length > 0 && (
                <div>
                  <p className="label">Services</p>
                  <div className="space-y-1.5">
                    {selected.services.map((s, idx) => (
                      <div key={idx} className="flex items-center justify-between rounded-xl border border-border/70 px-3.5 py-2 text-sm">
                        <span className="font-medium text-midnight">{s.name}</span>
                        <span className="font-heading text-xs font-bold text-indigo">{inr(s.price)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <button
                type="button"
                className="btn-secondary w-full"
                disabled={rotateTracking.isPending}
                onClick={() => rotateTracking.mutate(selected.id || selected._id)}
              >
                {rotateTracking.isPending ? 'Generating…' : 'Generate new tracking token'}
              </button>
              {trackingToken && (
                <div className="rounded-xl bg-pale p-3.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-muted">Tracking token</p>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-xs font-bold text-indigo"
                      onClick={() => {
                        navigator.clipboard?.writeText(trackingToken.token)
                        setToast({ message: 'Tracking token copied!', tone: 'info' })
                      }}
                    >
                      <Copy size={12} /> Copy
                    </button>
                  </div>
                  <code className="mt-1 block break-all text-xs text-midnight">{trackingToken.token}</code>
                </div>
              )}
            </div>
          )}
        </Modal>
      )}
      <Toast message={toast?.message} tone={toast?.tone} onClose={() => setToast(null)} />
    </>
  )
}

function StaffPage() {
  const salonId = useSalonId()
  const qc = useQueryClient()
  const [modal, setModal] = useState(null)
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState(null)
  const [form, setForm] = useState({ email: '', password: '', firstName: '', lastName: '', phone: '' })
  const [attachForm, setAttachForm] = useState({ userId: '', role: 'BARBER' })

  const q = useQuery({
    queryKey: ['memberships', salonId],
    enabled: !!salonId,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/memberships`)).memberships || [],
  })

  const create = useMutation({
    mutationFn: () => api.post(`/salons/${salonId}/memberships`, omitBlank(form)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['memberships', salonId] })
      setModal(null)
      setForm({ email: '', password: '', firstName: '', lastName: '', phone: '' })
      setToast({ message: 'Barber account created successfully!', tone: 'success' })
    },
    onError: (e) => setToast({ message: e.response?.data?.error?.message || 'Unable to create barber.', tone: 'error' }),
  })
  const attach = useMutation({
    mutationFn: () => api.post(`/salons/${salonId}/memberships/attach`, attachForm),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['memberships', salonId] })
      setModal(null)
      setAttachForm({ userId: '', role: 'BARBER' })
      setToast({ message: 'User attached to salon!', tone: 'success' })
    },
    onError: (e) => setToast({ message: e.response?.data?.error?.message || 'Unable to attach user.', tone: 'error' }),
  })
  const toggle = useMutation({
    mutationFn: (m) =>
      api.patch(`/salons/${salonId}/memberships/${m.id || m._id}`, {
        status: m.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['memberships', salonId] })
      setToast({ message: 'Barber status updated.', tone: 'success' })
    },
    onError: (e) => setToast({ message: e.response?.data?.error?.message || 'Unable to update status.', tone: 'error' }),
  })

  const filtered = (q.data || []).filter((m) => {
    const u = m.userId || m.user || {}
    const str = `${u.firstName || ''} ${u.lastName || ''} ${u.email || ''} ${m.role || ''}`.toLowerCase()
    return !search.trim() || str.includes(search.toLowerCase())
  })

  return (
    <>
      <PageHeader
        title="Staff & Chairs"
        subtitle="Manage barbers, shift status, and salon access"
        action={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModal('attach')}>Attach existing user</button>
            <button type="button" className="btn-primary" onClick={() => setModal('add')}>
              <UserPlus size={16} />
              Add barber
            </button>
          </>
        }
      />

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-border bg-white px-3.5 md:max-w-sm">
        <Search size={15} className="text-muted" />
        <input
          className="h-10 w-full bg-transparent text-sm outline-none"
          placeholder="Search staff by name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="card anim-fade-up overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-pale/80 text-[11px] font-bold uppercase tracking-wider text-muted">
              <tr>
                <th className="px-5 py-3">Team member</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Chair Status</th>
                <th className="px-5 py-3">Account</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {filtered.map((m, i) => {
                const u = m.userId || m.user || {}
                const isBarber = m.role === 'BARBER'
                return (
                  <tr key={m.id || m._id || i} className="transition hover:bg-pale/45">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-softlavender to-lavender text-xs font-extrabold text-darkindigo">
                          {u.firstName?.[0] || 'S'}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-midnight">{u.firstName || 'Staff'} {u.lastName || ''}</p>
                          <p className="text-xs text-muted">{u.email || ''}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5"><StatusBadge status={m.role} /></td>
                    <td className="px-5 py-3.5">
                      {isBarber ? <StatusBadge status={m.barberAvailability || 'OFFLINE'} /> : <span className="text-xs text-muted">—</span>}
                    </td>
                    <td className="px-5 py-3.5"><StatusBadge status={m.status} /></td>
                    <td className="px-5 py-3.5 text-right">
                      {isBarber ? (
                        <button
                          type="button"
                          className="btn-secondary h-8 px-3 text-xs"
                          disabled={toggle.isPending || m.hasActiveVisit}
                          title={m.hasActiveVisit ? 'Complete active visit first' : 'Toggle barber status'}
                          onClick={() => toggle.mutate(m)}
                        >
                          {m.status === 'ACTIVE' ? 'Set Inactive' : 'Activate'}
                        </button>
                      ) : (
                        <span className="text-xs text-muted">Primary owner</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {!filtered.length && (
          <div className="p-5">
            <EmptyState title="No staff found" text="Add a barber to start managing chairs and queue assignments." />
          </div>
        )}
      </div>

      {modal === 'add' && (
        <Modal title="Add Barber Account" subtitle="They can sign in directly to manage their chair" onClose={() => setModal(null)}>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="label">First name</label>
              <input className="input" placeholder="e.g. Kabir" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
            </div>
            <div>
              <label className="label">Last name</label>
              <input className="input" placeholder="e.g. Verma" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
            </div>
            <div className="md:col-span-2">
              <label className="label">Email address</label>
              <input className="input" type="email" placeholder="barber@salon.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="label">Password (8+ chars)</label>
              <input className="input" type="password" placeholder="Min. 8 characters" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div>
              <label className="label">Phone (optional)</label>
              <input className="input" placeholder="Mobile number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <button
            type="button"
            className="btn-primary mt-5 w-full"
            disabled={create.isPending || form.password.length < 8 || !form.firstName || !form.lastName || !form.email}
            onClick={() => create.mutate()}
          >
            {create.isPending ? 'Creating…' : 'Create Barber Account'}
          </button>
        </Modal>
      )}

      {modal === 'attach' && (
        <Modal title="Attach Existing User" onClose={() => setModal(null)}>
          <div className="space-y-3">
            <div>
              <label className="label">User ID</label>
              <input className="input" placeholder="24-char MongoDB User ID" value={attachForm.userId} onChange={(e) => setAttachForm({ ...attachForm, userId: e.target.value })} />
            </div>
            <div>
              <label className="label">Role</label>
              <select className="input" value={attachForm.role} onChange={(e) => setAttachForm({ ...attachForm, role: e.target.value })}>
                <option value="BARBER">Barber</option>
                <option value="OWNER">Owner</option>
              </select>
            </div>
            <button
              type="button"
              className="btn-primary w-full"
              disabled={!attachForm.userId || attach.isPending}
              onClick={() => attach.mutate()}
            >
              {attach.isPending ? 'Attaching…' : 'Attach User'}
            </button>
          </div>
        </Modal>
      )}

      <Toast message={toast?.message} tone={toast?.tone} onClose={() => setToast(null)} />
    </>
  )
}

function ServicesPage() {
  const salonId = useSalonId()
  const qc = useQueryClient()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)
  const [toast, setToast] = useState(null)
  const [form, setForm] = useState({ name: '', description: '', price: '', estimatedDuration: '30', category: '', imageUrl: '', imagePublicId: '' })

  const q = useQuery({
    queryKey: ['services-page', salonId, query],
    enabled: !!salonId,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/services`, { params: { query: query || undefined, page: 1, pageSize: 100 } })),
  })

  const save = useMutation({
    mutationFn: () =>
      editing?.id || editing?._id
        ? api.patch(`/salons/${salonId}/services/${editing.id || editing._id}`, {
            ...form,
            price: Number(form.price),
            estimatedDuration: Number(form.estimatedDuration),
          })
        : api.post(`/salons/${salonId}/services`, {
            ...form,
            price: Number(form.price),
            estimatedDuration: Number(form.estimatedDuration),
          }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['services-page', salonId] })
      setEditing(null)
      setToast({ message: 'Service saved!', tone: 'success' })
    },
    onError: (e) => setToast({ message: e.response?.data?.error?.message || 'Unable to save service.', tone: 'error' }),
  })

  const open = (service = null) => {
    setEditing(service || { new: true })
    setForm(
      service
        ? {
            name: service.name || '',
            description: service.description || '',
            price: String(service.price ?? ''),
            estimatedDuration: String(service.estimatedDuration || 30),
            category: service.category || '',
            imageUrl: service.imageUrl || '',
            imagePublicId: service.imagePublicId || '',
          }
        : { name: '', description: '', price: '', estimatedDuration: '30', category: 'Hair', imageUrl: '', imagePublicId: '' },
    )
  }

  const services = q.data?.services || []
  const categoryCards = useMemo(() => [...new Set(services.map((s) => s.category).filter(Boolean))], [services])

  return (
    <>
      <PageHeader
        title="Services"
        subtitle="Manage your service catalog, pricing, and durations"
        action={
          <button type="button" className="btn-primary" onClick={() => open()}>
            <Plus size={16} />
            Add service
          </button>
        }
      />

      {categoryCards.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setQuery('')}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${!query ? 'bg-indigo text-white' : 'bg-white border border-border text-charcoal hover:bg-pale'}`}
          >
            All ({services.length})
          </button>
          {categoryCards.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setQuery(c)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${query === c ? 'bg-indigo text-white' : 'bg-white border border-border text-charcoal hover:bg-pale'}`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-border bg-white px-3.5 md:w-72">
        <Search size={15} className="text-muted" />
        <input
          className="h-10 w-full bg-transparent text-sm outline-none"
          placeholder="Search services"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {services.map((s, i) => {
          const images = ['1521590832167-7bcbfaa6381f', '1503951914875-452162b0f3f1', '1522337360788-8b13dee7a37e']
          return (
            <div key={s.id || s._id} className={`card card-hover anim-fade-up overflow-hidden anim-stagger-${(i % 4) + 1}`}>
              <div
                className="h-32 bg-cover bg-center"
                style={{ backgroundImage: `linear-gradient(to top, rgba(28,26,43,0.4), transparent), url('${s.imageUrl || `https://images.unsplash.com/photo-${images[i % 3]}?auto=format&fit=crop&w=700&q=78`}')` }}
              />
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-heading text-base font-extrabold text-midnight">{s.name}</p>
                    <p className="text-[11px] font-medium text-muted">{s.category}</p>
                  </div>
                  <StatusBadge status={s.active ? 'ACTIVE' : 'INACTIVE'} />
                </div>
                {s.description && <p className="mt-2 line-clamp-2 text-xs text-muted">{s.description}</p>}
                <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-3">
                  <span className="font-heading text-lg font-extrabold text-indigo">{inr(s.price)}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-medium text-muted">{s.estimatedDuration} min</span>
                    <button
                      type="button"
                      onClick={() => open(s)}
                      className="rounded-lg bg-pale px-2.5 py-1 text-xs font-bold text-indigo transition hover:bg-indigo hover:text-white"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>
      {!services.length && <EmptyState title="No services yet" text="Add your first service so customers can book from QR." />}

      {editing && (
        <Modal title={editing.new ? 'Add Service' : 'Edit Service'} onClose={() => setEditing(null)}>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="label">Service name</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Category</label>
              <input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            </div>
            <div>
              <label className="label">Price (INR)</label>
              <input className="input" type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </div>
            <div>
              <label className="label">Duration (min)</label>
              <input className="input" type="number" min="1" value={form.estimatedDuration} onChange={(e) => setForm({ ...form, estimatedDuration: e.target.value })} />
            </div>
            <div className="md:col-span-2">
              <label className="label">Description (optional)</label>
              <textarea className="input h-20 py-2.5" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="md:col-span-2">
              <ImageUploader
                salonId={salonId}
                resourceType="service"
                entityId={editing?.id || editing?._id}
                value={form.imageUrl}
                aspect="aspect-[16/7]"
                label="Service image"
                onChange={(url, publicId) => setForm((current) => ({ ...current, imageUrl: url, imagePublicId: publicId }))}
              />
            </div>
          </div>
          <button
            type="button"
            className="btn-primary mt-5 w-full"
            disabled={!form.name || !form.category || form.price === '' || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? 'Saving…' : 'Save Service'}
          </button>
        </Modal>
      )}
      <Toast message={toast?.message} tone={toast?.tone} onClose={() => setToast(null)} />
    </>
  )
}

function CustomersPage() {
  const salonId = useSalonId()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const q = useQuery({
    queryKey: ['customers', salonId, query],
    enabled: !!salonId,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/customers`, { params: { query: query || undefined, page: 1, pageSize: 30 } })).customers || [],
  })

  return (
    <>
      <PageHeader title="Customers" subtitle="Profiles, visit counts, and service history" />
      <div className="mb-4 flex items-center gap-2 rounded-xl border border-border bg-white px-3.5 md:max-w-sm">
        <Search size={15} className="text-muted" />
        <input className="h-10 w-full bg-transparent text-sm outline-none" placeholder="Search name or phone" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="card anim-fade-up overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-pale/80 text-[11px] font-bold uppercase tracking-wider text-muted">
              <tr>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Phone</th>
                <th className="px-5 py-3">Visits</th>
                <th className="px-5 py-3">Last visit</th>
                <th className="px-5 py-3 text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {(q.data || []).map((c) => (
                <tr key={c.id} className="transition hover:bg-pale/50">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="grid h-9 w-9 place-items-center rounded-full bg-softlavender font-bold text-darkindigo">
                        {c.name?.[0] || 'C'}
                      </div>
                      <span className="text-sm font-bold text-midnight">{c.name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-sm text-muted">{c.phone}</td>
                  <td className="px-5 py-3.5 text-sm font-bold text-indigo tabular-nums">{c.visitCount}</td>
                  <td className="px-5 py-3.5 text-sm text-muted">{c.lastVisitAt ? new Date(c.lastVisitAt).toLocaleDateString() : '—'}</td>
                  <td className="px-5 py-3.5 text-right">
                    <button type="button" className="btn-secondary h-8 px-3 text-xs" onClick={() => navigate(`/owner/customers/${c.id}`)}>
                      View profile
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!q.data?.length && <div className="p-5"><EmptyState title="No customers yet" text="Customers appear automatically when visits are booked." /></div>}
      </div>
    </>
  )
}

function CustomerProfile() {
  const { id } = useParams()
  const salonId = useSalonId()
  const c = useQuery({ queryKey: ['customer', salonId, id], enabled: !!salonId && !!id, queryFn: async () => unwrap(await api.get(`/salons/${salonId}/customers/${id}`)).customer })
  const h = useQuery({ queryKey: ['customer-history', salonId, id], enabled: !!salonId && !!id, queryFn: async () => unwrap(await api.get(`/salons/${salonId}/customers/${id}/visits`, { params: { page: 1, pageSize: 20 } })).visits || [] })
  return (
    <>
      <PageHeader title={c.data?.name || 'Customer profile'} subtitle="Customer profile and visit history" />
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <div className="card anim-fade-up p-5 text-center">
          <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-softlavender to-lavender font-heading text-2xl font-extrabold text-darkindigo">
            {c.data?.name?.[0] || 'C'}
          </div>
          <h2 className="mt-3 font-heading text-lg font-extrabold text-midnight">{c.data?.name || 'Customer'}</h2>
          <p className="mt-1 text-xs text-muted">{c.data?.phone || '—'}</p>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-pale p-3">
              <p className="font-heading text-lg font-extrabold text-indigo">{c.data?.visitCount || 0}</p>
              <p className="text-[10px] font-semibold uppercase text-muted">Visits</p>
            </div>
            <div className="rounded-xl bg-pale p-3">
              <p className="font-heading text-xs font-extrabold text-midnight">{c.data?.lastVisitAt ? new Date(c.data.lastVisitAt).toLocaleDateString() : '—'}</p>
              <p className="mt-1 text-[10px] font-semibold uppercase text-muted">Last visit</p>
            </div>
          </div>
        </div>
        <div className="card anim-fade-up anim-stagger-2 p-5">
          <h2 className="mb-3 font-heading text-base font-extrabold text-midnight">Visit History</h2>
          {h.data?.length ? (
            <div className="divide-y divide-border/70">
              {h.data.map((v) => (
                <div key={v.id || v._id} className="flex items-center justify-between py-3.5">
                  <div>
                    <p className="text-sm font-bold text-midnight">Token #{v.tokenNumber}</p>
                    <p className="mt-0.5 text-xs text-muted">{v.createdAt ? new Date(v.createdAt).toLocaleString() : ''}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-heading text-sm font-extrabold text-indigo">{inr(v.serviceTotal)}</p>
                    <div className="mt-1"><StatusBadge status={v.status} /></div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState />
          )}
        </div>
      </div>
    </>
  )
}

function ReportsPage() {
  const salonId = useSalonId()
  const end = new Date().toISOString().slice(0, 10)
  const start = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10)
  const q = useQuery({
    queryKey: ['analytics', salonId, start, end],
    enabled: !!salonId,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/owner/analytics`, { params: { from: start, to: end } })).analytics,
  })
  const data = q.data
  const line = (data?.daily || []).map((d) => ({ date: d.date?.slice(5), visits: d.completedVisits, value: d.completedServiceValue }))

  return (
    <>
      <PageHeader
        title="Reports & Analytics"
        subtitle="Revenue, completed visits, and service performance (30 days)"
        action={<button type="button" className="btn-secondary" onClick={() => window.print()}>Export report</button>}
      />
      <div className="grid gap-3.5 md:grid-cols-3">
        <StatCard title="Completed visits" value={data?.completedVisits || 0} icon={Check} tone="indigo" delay={1} />
        <StatCard title="Service value" value={inr(data?.completedServiceValue)} icon={CircleDollarSign} tone="green" delay={2} />
        <StatCard title="Reporting window" value="30 days" icon={Clock3} tone="blue" delay={3} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <div className="card anim-fade-up anim-stagger-2 p-5">
          <h2 className="mb-4 font-heading text-base font-extrabold text-midnight">Daily Activity</h2>
          {line.length ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={line}>
                  <defs>
                    <linearGradient id="reportGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#625B91" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#625B91" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#EAE8F2" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#777583' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#777583' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #DDD9E7', fontSize: 12 }} />
                  <Area type="monotone" dataKey="value" name="Revenue (INR)" stroke="#625B91" strokeWidth={2.5} fill="url(#reportGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState title="No analytics for this range" />
          )}
        </div>
        <div className="card anim-fade-up anim-stagger-3 p-5">
          <h2 className="mb-4 font-heading text-base font-extrabold text-midnight">Top Services</h2>
          {data?.topServices?.length ? (
            <div className="space-y-2.5">
              {data.topServices.map((s) => (
                <div key={s.serviceName} className="flex items-center justify-between rounded-xl bg-pale px-3.5 py-3">
                  <div>
                    <p className="text-sm font-bold text-midnight">{s.serviceName}</p>
                    <p className="text-xs text-muted">{s.visitCount} visits</p>
                  </div>
                  <p className="font-heading text-sm font-extrabold text-indigo">{inr(s.serviceValue)}</p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No service performance" />
          )}
        </div>
      </div>
    </>
  )
}

function SalonPage({ tab = 'profile' }) {
  const salonId = useSalonId()
  const qc = useQueryClient()
  const [form, setForm] = useState(null)
  const [toast, setToast] = useState(null)
  const q = useQuery({ queryKey: ['salon', salonId], enabled: !!salonId, queryFn: async () => unwrap(await api.get(`/salons/${salonId}`)).salon })
  const mutation = useMutation({
    mutationFn: () => api.patch(`/salons/${salonId}`, tab === 'hours' ? { operatingHours: form.operatingHours } : omitBlank(form)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['salon', salonId] })
      qc.invalidateQueries({ queryKey: ['owner-salon', salonId] })
      setForm(null)
      setToast({ message: 'Salon settings updated!', tone: 'success' })
    },
    onError: (e) => setToast({ message: e.response?.data?.error?.message || 'Unable to update settings.', tone: 'error' }),
  })
  const salon = q.data
  const edit = () =>
    setForm({
      name: salon?.name || '',
      timezone: salon?.timezone || 'Asia/Kolkata',
      contactEmail: salon?.contactEmail || '',
      phone: salon?.phone || '',
      logoUrl: salon?.logoUrl || '',
      logoPublicId: salon?.logoPublicId || '',
      coverImageUrl: salon?.coverImageUrl || '',
      coverImagePublicId: salon?.coverImagePublicId || '',
      queueIntakeEnabled: !!salon?.queueIntakeEnabled,
      operatingHours: Object.fromEntries(
        ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((day) => [
          day,
          {
            open: salon?.operatingHours?.[day]?.open || '09:00',
            close: salon?.operatingHours?.[day]?.close || '20:00',
            closed: salon?.operatingHours?.[day]?.closed ?? false,
          },
        ]),
      ),
    })

  return (
    <>
      <PageHeader
        title={tab === 'hours' ? 'Operating Hours' : tab === 'queue' ? 'Queue Settings' : 'Salon Profile'}
        subtitle="Manage your salon identity, hours, and queue intake"
        action={<button type="button" className="btn-primary" onClick={edit}>Edit settings</button>}
      />
      {form && (
        <Modal title="Update Salon Settings" onClose={() => setForm(null)}>
          {tab === 'hours' ? (
            <div className="divide-y divide-border/70">
              {Object.entries(form.operatingHours).map(([day, hours]) => (
                <div key={day} className="grid items-center gap-2 py-2.5 sm:grid-cols-[100px_1fr_1fr_auto]">
                  <span className="text-sm font-bold capitalize">{day}</span>
                  <input className="input" type="time" value={hours.open} disabled={hours.closed} onChange={(e) => setForm({ ...form, operatingHours: { ...form.operatingHours, [day]: { ...hours, open: e.target.value } } })} />
                  <input className="input" type="time" value={hours.close} disabled={hours.closed} onChange={(e) => setForm({ ...form, operatingHours: { ...form.operatingHours, [day]: { ...hours, close: e.target.value } } })} />
                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <input type="checkbox" checked={hours.closed} onChange={(e) => setForm({ ...form, operatingHours: { ...form.operatingHours, [day]: { ...hours, closed: e.target.checked } } })} />
                    Closed
                  </label>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="md:col-span-2 grid gap-3 md:grid-cols-2">
                  <ImageUploader
                    salonId={salonId}
                    resourceType="salon-logo"
                    value={form.logoUrl}
                    aspect="aspect-square"
                    label="Salon logo"
                    onChange={(url, publicId) => setForm((current) => ({ ...current, logoUrl: url, logoPublicId: publicId }))}
                  />
                  <ImageUploader
                    salonId={salonId}
                    resourceType="salon-cover"
                    value={form.coverImageUrl}
                    label="Cover image"
                    onChange={(url, publicId) => setForm((current) => ({ ...current, coverImageUrl: url, coverImagePublicId: publicId }))}
                  />
                </div>
                <div>
                  <label className="label">Salon name</label>
                  <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <label className="label">Timezone</label>
                  <input className="input" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} />
                </div>
                <div>
                  <label className="label">Contact email</label>
                  <input className="input" type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
                </div>
                <div>
                  <label className="label">Phone</label>
                  <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
              </div>
              <label className="flex items-center gap-2.5 pt-2 text-sm font-semibold text-midnight">
                <input type="checkbox" checked={!!form.queueIntakeEnabled} onChange={(e) => setForm({ ...form, queueIntakeEnabled: e.target.checked })} />
                Accepting live queue entries
              </label>
            </div>
          )}
          <button type="button" className="btn-primary mt-5 w-full" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
            {mutation.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </Modal>
      )}
      <div className="card anim-fade-up overflow-hidden">
        <div
          className="h-40 bg-cover bg-center"
          style={{ backgroundImage: `linear-gradient(90deg, rgba(39,36,58,0.82), rgba(39,36,58,0.18)), url('${salon?.coverImageUrl || salon?.coverUrl || ''}')` }}
        />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div><p className="text-[11px] uppercase text-muted">Salon</p><p className="mt-1 font-heading text-lg font-extrabold">{salon?.name || 'Thryve Salon'}</p></div>
          <div><p className="text-[11px] uppercase text-muted">Status</p><div className="mt-1"><StatusBadge status={salon?.status} /></div></div>
          <div><p className="text-[11px] uppercase text-muted">Timezone</p><p className="mt-1 text-sm font-bold">{salon?.timezone || '—'}</p></div>
          <div><p className="text-[11px] uppercase text-muted">Queue intake</p><p className="mt-1 text-sm font-bold">{salon?.queueIntakeEnabled ? 'Enabled' : 'Paused'}</p></div>
        </div>
      </div>
      <Toast message={toast?.message} tone={toast?.tone} onClose={() => setToast(null)} />
    </>
  )
}

function SettingsPage() {
  const { session, logout, logoutAll } = useAuth()
  const navigate = useNavigate()
  const [toast, setToast] = useState(null)
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' })
  const change = useMutation({
    mutationFn: (v) => api.post('/auth/change-password', v),
    onSuccess: () => {
      setPw({ currentPassword: '', newPassword: '' })
      setToast({ message: 'Password updated successfully!', tone: 'success' })
    },
    onError: (e) => setToast({ message: e.response?.data?.error?.message || 'Unable to update password.', tone: 'error' }),
  })
  const sign = async () => { try { await logout() } finally { navigate('/login') } }
  const signOutAll = async () => { try { await logoutAll() } finally { navigate('/login') } }

  return (
    <>
      <PageHeader title="Account Settings" subtitle="Profile and security preferences" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card anim-fade-up p-5">
          <h2 className="font-heading text-base font-extrabold text-midnight">Profile</h2>
          <div className="mt-4 space-y-3.5">
            <div><p className="text-[11px] uppercase text-muted">Name</p><p className="mt-0.5 text-sm font-bold">{session?.user?.firstName} {session?.user?.lastName}</p></div>
            <div><p className="text-[11px] uppercase text-muted">Email</p><p className="mt-0.5 text-sm font-bold">{session?.user?.email}</p></div>
            <div>
              <p className="text-[11px] uppercase text-muted">Role</p>
              <div className="mt-1">
                <StatusBadge status={ownerSalonIdFrom(session) ? 'OWNER' : 'BARBER'} />
              </div>
            </div>
          </div>
        </div>
        <div className="card anim-fade-up anim-stagger-2 p-5">
          <h2 className="font-heading text-base font-extrabold text-midnight">Change Password</h2>
          <div className="mt-4 space-y-3">
            <input className="input" type="password" placeholder="Current password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
            <input className="input" type="password" placeholder="New password (8+ characters)" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
            <button
              type="button"
              className="btn-primary w-full"
              disabled={pw.newPassword.length < 8 || !pw.currentPassword || change.isPending}
              onClick={() => change.mutate(pw)}
            >
              {change.isPending ? 'Updating…' : 'Update password'}
            </button>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-border/70 pt-4">
            <button type="button" className="btn-secondary" onClick={sign}>Sign out</button>
            <button type="button" className="btn-secondary text-error hover:bg-rosemist" onClick={signOutAll}>Sign out all</button>
          </div>
        </div>
      </div>
      <Toast message={toast?.message} tone={toast?.tone} onClose={() => setToast(null)} />
    </>
  )
}

function DependencyPage({ title, subtitle, text }) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <div className="card p-5"><EmptyState title="Coming soon" text={text} /></div>
    </>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/owner" element={<ProtectedOwner />}>
        <Route index element={<OwnerOverview />} />
        <Route path="queue" element={<OwnerQueue />} />
        <Route path="queue/:visitId" element={<OwnerQueue />} />
        <Route path="staff" element={<StaffPage />} />
        <Route path="services" element={<ServicesPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/:id" element={<CustomerProfile />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="salon" element={<SalonPage tab="profile" />} />
        <Route path="salon/hours" element={<SalonPage tab="hours" />} />
        <Route path="salon/queue" element={<SalonPage tab="queue" />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="notifications" element={<DependencyPage title="Notifications" subtitle="Operational alerts and updates" text="Live alerts will appear here once notification delivery is configured." />} />
      </Route>
      <Route path="/barber" element={<ProtectedBarber />}>
        <Route index element={<BarberWorkspace />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}
