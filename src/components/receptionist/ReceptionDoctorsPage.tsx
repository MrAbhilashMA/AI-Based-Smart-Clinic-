import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  Stethoscope,
  X,
} from 'lucide-react';
import type { ReceptionDoctorStat, ReceptionOverviewResponse } from '../../services/apiClient';
import { DEPARTMENTS } from '../../data/seedData';
import type { Department, LanguageCode } from '../../types/clinic';
import { DoctorAvatar } from '../shared/DoctorAvatar';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { CardSkeleton, KpiSkeleton } from '../shared/LoadingSkeleton';

const LANG_LABEL: Record<LanguageCode, string> = {
  en: 'English',
  kn: 'Kannada',
  hi: 'Hindi',
};

export interface ReceptionDoctorsPageProps {
  data: ReceptionOverviewResponse | null;
  loading: boolean;
  error: string | null;
  busyDoctorId: string | null;
  onRetry: () => void;
  onToggleAvailability: (doctor: ReceptionDoctorStat, nextAvailable: boolean) => Promise<void>;
}

export function ReceptionDoctorsPage({
  data,
  loading,
  error,
  busyDoctorId,
  onRetry,
  onToggleAvailability,
}: ReceptionDoctorsPageProps) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<'All' | Department>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'unavailable'>('all');
  const [confirmTarget, setConfirmTarget] = useState<{
    doctor: ReceptionDoctorStat;
    nextAvailable: boolean;
  } | null>(null);

  const hasActiveFilters =
    search.trim().length > 0 || deptFilter !== 'All' || statusFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setDeptFilter('All');
    setStatusFilter('all');
  };

  const filteredDoctors = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.doctors.filter((doc) => {
      if (deptFilter !== 'All' && doc.department !== deptFilter) return false;
      if (statusFilter === 'available' && !doc.available) return false;
      if (statusFilter === 'unavailable' && doc.available) return false;
      if (!q) return true;
      return (
        doc.name.toLowerCase().includes(q) ||
        doc.department.toLowerCase().includes(q) ||
        doc.room.toLowerCase().includes(q) ||
        doc.qualification.toLowerCase().includes(q)
      );
    });
  }, [data, search, deptFilter, statusFilter]);

  const totals = useMemo(() => {
    if (!data) return { available: 0, unavailable: 0, activeToday: 0, scheduled: 0 };
    return {
      available: data.doctors.filter((d) => d.available).length,
      unavailable: data.doctors.filter((d) => !d.available).length,
      activeToday: data.doctors.reduce((acc, d) => acc + d.activeCount, 0),
      scheduled: data.doctors.reduce((acc, d) => acc + (d.scheduledCount ?? 0), 0),
    };
  }, [data]);

  return (
    <div className="space-y-6 animate-subtle-enter">
      <div>
        <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0F1F38] tracking-tight">
          Doctor Availability & Workload
        </h1>
        <p className="mt-1 text-sm text-[#52637A]">
          Monitor today’s active consultation workload separately from scheduled future appointments.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 flex flex-wrap items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-900 bg-white border border-red-300 hover:bg-red-100 rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="space-y-5">
          <KpiSkeleton count={4} />
          <CardSkeleton count={4} className="grid-cols-1 md:grid-cols-2" />
        </div>
      ) : data ? (
        <>
          {/* Summary KPIs */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <p className="text-xs text-[#52637A]">Available for Assignment</p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                {totals.available}
              </p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <p className="text-xs text-[#52637A]">Paused / Unavailable</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#52637A] tabular-nums">
                {totals.unavailable}
              </p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <p className="text-xs text-[#52637A]">Current Workload (Today)</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#0F1F38] tabular-nums">
                {totals.activeToday}
              </p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
              <p className="text-xs text-[#52637A]">Scheduled Appointments</p>
              <p className="mt-1 font-mono text-2xl font-bold text-sky-700 tabular-nums">
                {totals.scheduled}
              </p>
            </div>
          </section>

          {/* Filters */}
          <section className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search doctor, room, specialty…"
                    aria-label="Search doctors"
                    className="h-9 w-60 sm:w-72 pl-9 pr-3 text-sm bg-[#F5F7FA] border border-[#E2E8F0] rounded-lg focus:bg-white focus:border-[#0F1F38] focus:outline-none"
                  />
                </div>
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value as 'All' | Department)}
                  aria-label="Filter doctors by department"
                  className="h-9 px-3 text-xs font-medium bg-white border border-[#E2E8F0] rounded-lg"
                >
                  <option value="All">All Departments</option>
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <div
                  className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg"
                  role="group"
                  aria-label="Filter doctors by availability"
                >
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'available', label: 'Available' },
                      { id: 'unavailable', label: 'Unavailable' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatusFilter(opt.id)}
                      className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                        statusFilter === opt.id
                          ? 'bg-white text-[#0F1F38] shadow-xs'
                          : 'text-[#52637A] hover:text-[#0F1F38]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 h-9 px-3 text-xs font-medium text-[#52637A] hover:text-[#0F1F38] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {filteredDoctors.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Stethoscope className="w-8 h-8 text-[#94A3B8] mx-auto" />
                <p className="text-sm font-semibold text-[#0F1F38]">No doctors match your filter</p>
                <p className="text-xs text-[#52637A]">
                  Try clearing the search query or selecting a different department.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-2 px-4 py-2 text-xs font-semibold text-[#0F1F38] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg cursor-pointer"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredDoctors.map((doc) => {
                  const inConsultCount = doc.inConsultationCount ?? 0;
                  const calledCount = doc.calledCount ?? 0;
                  const scheduledCount = doc.scheduledCount ?? 0;
                  const cannotPause = doc.available && inConsultCount > 0;
                  const isBusy = busyDoctorId === doc.id;

                  return (
                    <article
                      key={doc.id}
                      className="rounded-xl border border-[#E2E8F0] bg-[#FAFCFE] p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <DoctorAvatar doctor={doc} size="md" />
                            <div className="min-w-0">
                              <h2 className="font-display font-bold text-base text-[#0F1F38] truncate">
                                {doc.name}
                              </h2>
                              <p className="text-xs font-medium text-[#0D7A75]">
                                {doc.department} · {doc.room}
                              </p>
                              <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                                {doc.qualification} · {doc.experienceYears} yrs ·{' '}
                                {doc.avgConsultMinutes} min/visit
                              </p>
                            </div>
                          </div>

                          <span
                            className={`px-2.5 py-1 text-[11px] font-semibold rounded-full whitespace-nowrap shrink-0 ${
                              doc.available
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-slate-100 text-[#52637A] border border-slate-200'
                            }`}
                          >
                            {doc.available ? 'Available' : 'Unavailable'}
                          </span>
                        </div>

                        {/* Separate Current Workload vs Scheduled Appointments */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="rounded-xl bg-white border border-[#E2E8F0] p-3 space-y-2">
                            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#0F1F38]">
                              <Clock className="w-3.5 h-3.5 text-[#0D7A75]" />
                              <span>Current Workload</span>
                            </p>
                            <div className="grid grid-cols-2 gap-y-1.5 text-xs tabular-nums">
                              <span className="text-[#52637A]">In Consult</span>
                              <span className="text-right font-mono font-semibold text-[#1D63B8]">
                                {inConsultCount}
                              </span>
                              <span className="text-[#52637A]">Waiting / Called</span>
                              <span className="text-right font-mono font-semibold text-[#0D7A75]">
                                {doc.waitingCount + calledCount}
                              </span>
                              <span className="text-[#52637A]">Active Total</span>
                              <span className="text-right font-mono font-semibold text-[#0F1F38]">
                                {doc.activeCount}
                              </span>
                              <span className="text-[#52637A]">Done Today</span>
                              <span className="text-right font-mono font-semibold text-emerald-700">
                                {doc.completedCount}
                              </span>
                            </div>
                          </div>

                          <div className="rounded-xl bg-white border border-[#E2E8F0] p-3 flex flex-col justify-between gap-2">
                            <div>
                              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-sky-800">
                                <CalendarClock className="w-3.5 h-3.5 text-sky-700" />
                                <span>Scheduled Ahead</span>
                              </p>
                              <p className="mt-2 font-mono text-3xl font-bold text-sky-700 tabular-nums">
                                {scheduledCount}
                              </p>
                              <p className="text-[11px] text-[#64748B] mt-0.5">
                                Verified / future awaiting check-in
                              </p>
                            </div>
                            <p className="text-[11px] text-[#52637A]">
                              Languages: {doc.languages.map((l) => LANG_LABEL[l]).join(', ')}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {cannotPause && (
                          <p className="inline-flex items-center gap-1.5 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 w-full">
                            <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            <span>
                              Complete the active consultation before pausing availability.
                            </span>
                          </p>
                        )}
                        <button
                          type="button"
                          disabled={cannotPause || isBusy}
                          onClick={() =>
                            setConfirmTarget({ doctor: doc, nextAvailable: !doc.available })
                          }
                          className={`w-full py-2.5 px-4 text-xs font-semibold rounded-xl border inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            doc.available
                              ? 'border-amber-300 bg-white text-amber-900 hover:bg-amber-50'
                              : 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                          }`}
                        >
                          {doc.available ? (
                            <>
                              <PauseCircle className="w-4 h-4" />
                              <span>{isBusy ? 'Updating…' : 'Pause Availability'}</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-4 h-4" />
                              <span>{isBusy ? 'Updating…' : 'Enable Availability'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.nextAvailable
            ? `Enable ${confirmTarget.doctor.name}?`
            : `Pause ${confirmTarget?.doctor.name}?`
        }
        description={
          confirmTarget?.nextAvailable
            ? `${confirmTarget.doctor.name} will immediately become eligible for new assignments in ${confirmTarget.doctor.department}.`
            : `New bookings will be blocked from assigning to ${confirmTarget?.doctor.name}. Existing assigned patients remain linked until reassigned.`
        }
        confirmLabel={confirmTarget?.nextAvailable ? 'Enable Doctor' : 'Pause Doctor'}
        tone={confirmTarget?.nextAvailable ? 'default' : 'danger'}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={() => {
          if (!confirmTarget) return;
          const target = confirmTarget;
          setConfirmTarget(null);
          void onToggleAvailability(target.doctor, target.nextAvailable);
        }}
      >
        {confirmTarget && !confirmTarget.nextAvailable && (
          <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#293E5C] flex items-center justify-between gap-2 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#0D7A75]" />
              Current Waiting / Called: <strong>{confirmTarget.doctor.waitingCount + (confirmTarget.doctor.calledCount ?? 0)}</strong>
            </span>
            <span>
              Scheduled: <strong>{confirmTarget.doctor.scheduledCount ?? 0}</strong>
            </span>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
