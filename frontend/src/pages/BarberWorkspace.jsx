import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2, Clock3, Play, Plus, Power, Scissors, SkipForward, UserCheck, Users,
} from 'lucide-react'
import { api, unwrap } from '../api'
import { useAuth } from '../AuthContext'
import { PageHeader } from '../components/Layout'
import { EmptyState, Modal, Skeleton, StatCard, StatusBadge, Toast } from '../components/ui'

const inr = (v) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0)

export function BarberWorkspace() {
  const { session } = useAuth()
  const qc = useQueryClient()
  const membership = session?.memberships?.find((m) => m.role === 'BARBER' && m.status === 'ACTIVE')
    || session?.memberships?.find((m) => m.role === 'BARBER')
  const salonId = membership?.salonId?.id || membership?.salonId?._id || membership?.salonId

  const [addServiceOpen, setAddServiceOpen] = useState(false)
  const [walkInOpen, setWalkInOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const [walkForm, setWalkForm] = useState({ customerName: '', phone: '', serviceIds: [] })

  const showToast = (message, tone = 'success') => setToast({ message, tone })

  const profileQuery = useQuery({
    queryKey: ['barber-profile', salonId],
    enabled: !!salonId,
    refetchInterval: 10000,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/barber/profile`)).profile,
  })

  const summaryQuery = useQuery({
    queryKey: ['barber-summary', salonId],
    enabled: !!salonId,
    refetchInterval: 15000,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/barber/summary`)).summary,
  })

  const completedQuery = useQuery({
    queryKey: ['barber-completed', salonId],
    enabled: !!salonId,
    refetchInterval: 20000,
    queryFn: async () =>
      unwrap(await api.get(`/salons/${salonId}/visits`, { params: { status: 'COMPLETED', page: 1, pageSize: 20 } })).visits || [],
  })

  const queueQuery = useQuery({
    queryKey: ['barber-queue', salonId],
    enabled: !!salonId,
    refetchInterval: 8000,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/queue`)).queue,
  })

  const visitsQuery = useQuery({
    queryKey: ['barber-visits', salonId],
    enabled: !!salonId,
    refetchInterval: 8000,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/visits`, { params: { page: 1, pageSize: 50 } })).visits || [],
  })

  const servicesQuery = useQuery({
    queryKey: ['barber-services', salonId],
    enabled: !!salonId,
    queryFn: async () => unwrap(await api.get(`/salons/${salonId}/services`, { params: { page: 1, pageSize: 100 } })).services || [],
  })

  const visits = visitsQuery.data || []
  const completedVisits = completedQuery.data || []
  const barberProfile = profileQuery.data
  const summary = summaryQuery.data
  const currentVisit = visits.find((v) => v.status === 'IN_PROGRESS') || visits.find((v) => v.status === 'ASSIGNED')
  const waitingVisits = visits.filter((v) => v.status === 'WAITING')
  const queue = queueQuery.data
  const actualAvailability = barberProfile?.availability || summary?.availability || (currentVisit ? 'BUSY' : 'OFFLINE')

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['barber-profile', salonId] })
    qc.invalidateQueries({ queryKey: ['barber-summary', salonId] })
    qc.invalidateQueries({ queryKey: ['barber-completed', salonId] })
    qc.invalidateQueries({ queryKey: ['barber-queue', salonId] })
    qc.invalidateQueries({ queryKey: ['barber-visits', salonId] })
  }

  const setAvailability = useMutation({
    mutationFn: (availability) => api.patch(`/salons/${salonId}/barber/availability`, { availability }),
    onSuccess: (_, availability) => {
      invalidateAll()
      showToast(`You are now ${availability === 'AVAILABLE' ? 'Available for customers' : 'Offline'}.`)
    },
    onError: (e) => showToast(e.response?.data?.error?.message || 'Unable to update availability.', 'error'),
  })

  const startVisit = useMutation({
    mutationFn: (visitId) => api.post(`/salons/${salonId}/visits/${visitId}/start`),
    onSuccess: () => {
      invalidateAll()
      showToast('Service started!')
    },
    onError: (e) => showToast(e.response?.data?.error?.message || 'Unable to start service.', 'error'),
  })

  const completeVisit = useMutation({
    mutationFn: (visitId) => api.post(`/salons/${salonId}/visits/${visitId}/complete`),
    onSuccess: () => {
      invalidateAll()
      showToast('Service completed! Customer notified.')
    },
    onError: (e) => showToast(e.response?.data?.error?.message || 'Unable to complete service.', 'error'),
  })

  const skipVisit = useMutation({
    mutationFn: (visitId) => api.post(`/salons/${salonId}/visits/${visitId}/skip`),
    onSuccess: () => {
      invalidateAll()
      showToast('Visit marked as skipped / no-show.', 'info')
    },
    onError: (e) => showToast(e.response?.data?.error?.message || 'Unable to skip visit.', 'error'),
  })

  const addService = useMutation({
    mutationFn: ({ visitId, serviceId }) => api.post(`/salons/${salonId}/visits/${visitId}/services`, { serviceId }),
    onSuccess: () => {
      invalidateAll()
      setAddServiceOpen(false)
      showToast('Extra service added to visit.')
    },
    onError: (e) => showToast(e.response?.data?.error?.message || 'Unable to add service.', 'error'),
  })

  const createWalkIn = useMutation({
    mutationFn: () =>
      api.post(
        `/salons/${salonId}/walk-ins`,
        walkForm,
        { headers: { 'Idempotency-Key': crypto.randomUUID() } },
      ),
    onSuccess: () => {
      invalidateAll()
      setWalkInOpen(false)
      setWalkForm({ customerName: '', phone: '', serviceIds: [] })
      showToast('Walk-in added to the queue.')
    },
    onError: (e) => showToast(e.response?.data?.error?.message || 'Unable to add walk-in.', 'error'),
  })

  const allServices = (servicesQuery.data || []).filter((s) => s.active !== false)
  const existingServiceIds = new Set((currentVisit?.services || []).map((s) => s.serviceId))
  const addableServices = allServices.filter((s) => !existingServiceIds.has(s.id || s._id))

  if (visitsQuery.isLoading && !visits.length) return <Skeleton rows={5} />

  return (
    <>
      <PageHeader
        title={barberProfile?.name ? `${barberProfile.name}'s Chair` : 'My Chair'}
        subtitle="Manage your availability, active customer, daily earnings, and completed history"
        action={
          <>
            <StatusBadge status={actualAvailability} />
            <button
              type="button"
              className="btn-secondary"
              disabled={Boolean(currentVisit) || actualAvailability === 'OFFLINE' || setAvailability.isPending}
              onClick={() => setAvailability.mutate('OFFLINE')}
              title={currentVisit ? 'Finish active customer first' : 'Go offline'}
            >
              <Power size={15} />
              Go Offline
            </button>
            <button
              type="button"
              className="btn-success"
              disabled={Boolean(currentVisit) || actualAvailability === 'AVAILABLE' || setAvailability.isPending}
              onClick={() => setAvailability.mutate('AVAILABLE')}
              title={currentVisit ? 'Finish active customer first' : 'Go available'}
            >
              <UserCheck size={15} />
              Go Available
            </button>
            <button type="button" className="btn-primary" onClick={() => setWalkInOpen(true)}>
              <Plus size={16} />
              Walk-in
            </button>
          </>
        }
      />

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Waiting Queue" value={summary?.waitingCount ?? queue?.waitingCount ?? waitingVisits.length} hint="Ready for next chair" icon={Users} tone="indigo" delay={1} />
        <StatCard title="Completed Today" value={summary?.completedToday ?? 0} hint={`${summary?.skippedToday ?? 0} skipped today`} icon={CheckCircle2} tone="green" delay={2} />
        <StatCard title="Today's Service Value" value={inr(summary?.completedServiceValueToday ?? 0)} hint="Not payment confirmation" icon={Clock3} tone="blue" delay={3} />
        <StatCard title="Available Barbers" value={queue?.availableBarbers ?? 0} hint="Across the salon" icon={Scissors} tone="rose" delay={4} />
      </div>

      {/* Active Assigned Customer Card */}
      <section className="anim-fade-up anim-stagger-2 mt-5">
        <h2 className="mb-3 font-heading text-sm font-extrabold uppercase tracking-wider text-muted">
          Current Assigned Customer
        </h2>
        {currentVisit ? (
          <div className="card overflow-hidden border-indigo/30">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-midnight to-darkindigo px-5 py-4 text-white">
              <div className="flex items-center gap-4">
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/15 font-heading text-xl font-extrabold backdrop-blur">
                  #{currentVisit.tokenNumber}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-heading text-xl font-extrabold">
                      {currentVisit.customerName || 'Assigned Customer'}
                    </h3>
                    <StatusBadge status={currentVisit.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-softlavender">
                    Source: {currentVisit.source} · {currentVisit.services?.length || 0} service(s)
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-wider text-softlavender">Total Amount</p>
                <p className="font-heading text-2xl font-extrabold tabular-nums">{inr(currentVisit.serviceTotal)}</p>
              </div>
            </div>

            <div className="p-5">
              <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {(currentVisit.services || []).map((svc, idx) => (
                  <div
                    key={`${svc.serviceId}-${idx}`}
                    className="flex items-center justify-between rounded-xl border border-border/80 bg-pale/55 px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-midnight">{svc.name}</p>
                      <p className="text-[11px] text-muted">
                        {svc.durationMinutes} min{svc.kind === 'ADDITIONAL' ? ' · Added' : ''}
                      </p>
                    </div>
                    <span className="font-heading text-sm font-bold text-indigo tabular-nums">{inr(svc.price)}</span>
                  </div>
                ))}
              </div>

              {currentVisit.notes && (
                <div className="mb-4 rounded-xl bg-warning/10 px-3.5 py-2.5 text-xs font-medium text-warning">
                  Note: {currentVisit.notes}
                </div>
              )}

              <div className="flex flex-wrap gap-2.5">
                {currentVisit.status === 'ASSIGNED' && (
                  <>
                    <button
                      type="button"
                      className="btn-primary flex-1 sm:flex-none"
                      disabled={startVisit.isPending}
                      onClick={() => startVisit.mutate(currentVisit.id)}
                    >
                      <Play size={16} />
                      {startVisit.isPending ? 'Starting…' : 'Start Service'}
                    </button>
                    <button
                      type="button"
                      className="btn-danger"
                      disabled={skipVisit.isPending}
                      onClick={() => skipVisit.mutate(currentVisit.id)}
                    >
                      <SkipForward size={16} />
                      Mark No-Show
                    </button>
                  </>
                )}

                {currentVisit.status === 'IN_PROGRESS' && (
                  <button
                    type="button"
                    className="btn-success flex-1 sm:flex-none"
                    disabled={completeVisit.isPending}
                    onClick={() => completeVisit.mutate(currentVisit.id)}
                  >
                    <CheckCircle2 size={17} />
                    {completeVisit.isPending ? 'Completing…' : 'Complete Service'}
                  </button>
                )}

                <button
                  type="button"
                  className="btn-secondary"
                  disabled={!addableServices.length}
                  onClick={() => setAddServiceOpen(true)}
                >
                  <Plus size={16} />
                  Add Extra Service
                </button>
              </div>
            </div>
          </div>
        ) : (
          <EmptyState
            title="No customer assigned right now"
            text="Make sure your status is set to Available so the queue automatically assigns the next waiting customer to your chair."
          />
        )}
      </section>

      {/* Waiting Queue List */}
      <section className="anim-fade-up anim-stagger-3 mt-5">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-border/80 px-5 py-3.5">
            <h2 className="font-heading text-base font-bold text-midnight">Waiting Queue</h2>
            <span className="status bg-indigo/10 text-indigo">{waitingVisits.length} waiting</span>
          </div>
          {waitingVisits.length ? (
            <div className="divide-y divide-border/70">
              {waitingVisits.map((v) => (
                <div key={v.id} className="flex items-center gap-3.5 px-5 py-3.5 transition hover:bg-pale/50">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-pale font-heading text-sm font-extrabold text-indigo">
                    #{v.tokenNumber}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-midnight">
                      {v.customerName ? `${v.customerName} — ` : ''}
                      {(v.services || []).map((s) => s.name).join(', ') || 'Service visit'}
                    </p>
                    <p className="text-[11px] text-muted">
                      {v.source} · Est. total {inr(v.serviceTotal)}
                    </p>
                  </div>
                  <StatusBadge status={v.status} />
                </div>
              ))}
            </div>
          ) : (
            <div className="p-5">
              <EmptyState title="Queue is clear" text="New QR and walk-in customers will appear here automatically." />
            </div>
          )}
        </div>
      </section>

      {/* Completed Visit History */}
      <section className="anim-fade-up anim-stagger-4 mt-5">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-border/80 px-5 py-3.5">
            <h2 className="font-heading text-base font-bold text-midnight">Recent Completed Visits</h2>
            <span className="status bg-success/10 text-success">{completedVisits.length} records</span>
          </div>
          {completedVisits.length ? (
            <div className="divide-y divide-border/70">
              {completedVisits.map((v) => (
                <div key={v.id} className="flex items-center gap-3.5 px-5 py-3.5 transition hover:bg-pale/50">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success/10 font-heading text-xs font-extrabold text-success">
                    #{v.tokenNumber}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-midnight">
                      {v.customerName || 'Customer'}
                    </p>
                    <p className="truncate text-[11px] text-muted">
                      {(v.services || []).map((s) => s.name).join(', ') || 'Service'} ·{' '}
                      {v.completedAt ? new Date(v.completedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                    </p>
                  </div>
                  <span className="font-heading text-sm font-extrabold text-indigo tabular-nums">
                    {inr(v.serviceTotal)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-5">
              <EmptyState title="No completed visits yet" text="Visits you complete will appear here with customer names and service values." />
            </div>
          )}
        </div>
      </section>

      {/* Add Extra Service Modal */}
      {addServiceOpen && currentVisit && (
        <Modal
          title="Add Extra Service"
          subtitle={`Adding to Token #${currentVisit.tokenNumber}`}
          onClose={() => setAddServiceOpen(false)}
        >
          <div className="space-y-2">
            {addableServices.map((s) => {
              const id = s.id || s._id
              return (
                <button
                  key={id}
                  type="button"
                  disabled={addService.isPending}
                  onClick={() => addService.mutate({ visitId: currentVisit.id, serviceId: id })}
                  className="flex w-full items-center justify-between rounded-xl border border-border/80 px-4 py-3 text-left transition hover:border-indigo hover:bg-pale/60"
                >
                  <div>
                    <p className="text-sm font-bold text-midnight">{s.name}</p>
                    <p className="text-xs text-muted">{s.estimatedDuration} min · {s.category}</p>
                  </div>
                  <span className="font-heading text-sm font-extrabold text-indigo">{inr(s.price)}</span>
                </button>
              )
            })}
            {!addableServices.length && (
              <p className="py-4 text-center text-sm text-muted">All active salon services are already added.</p>
            )}
          </div>
        </Modal>
      )}

      {/* Quick Walk-in Modal */}
      {walkInOpen && (
        <Modal title="Add Walk-in Customer" onClose={() => setWalkInOpen(false)}>
          <div className="space-y-3.5">
            <div>
              <label className="label">Customer Name</label>
              <input
                className="input"
                placeholder="e.g. Rohan Sharma"
                value={walkForm.customerName}
                onChange={(e) => setWalkForm({ ...walkForm, customerName: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Phone Number</label>
              <input
                className="input"
                placeholder="10-digit mobile number"
                value={walkForm.phone}
                onChange={(e) => setWalkForm({ ...walkForm, phone: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Select Services</label>
              <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-border p-2">
                {allServices.map((s) => {
                  const id = s.id || s._id
                  const checked = walkForm.serviceIds.includes(id)
                  return (
                    <label
                      key={id}
                      className={`flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm transition ${
                        checked ? 'bg-indigo/10 text-indigo font-semibold' : 'hover:bg-pale'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setWalkForm({
                              ...walkForm,
                              serviceIds: e.target.checked
                                ? [...walkForm.serviceIds, id]
                                : walkForm.serviceIds.filter((x) => x !== id),
                            })
                          }
                        />
                        {s.name}
                      </span>
                      <span className="text-xs font-bold">{inr(s.price)}</span>
                    </label>
                  )
                })}
              </div>
            </div>
            <button
              type="button"
              className="btn-primary w-full"
              disabled={!walkForm.customerName || walkForm.phone.length < 8 || !walkForm.serviceIds.length || createWalkIn.isPending}
              onClick={() => createWalkIn.mutate()}
            >
              {createWalkIn.isPending ? 'Adding…' : 'Add to Queue'}
            </button>
          </div>
        </Modal>
      )}

      <Toast message={toast?.message} tone={toast?.tone} onClose={() => setToast(null)} />
    </>
  )
}
