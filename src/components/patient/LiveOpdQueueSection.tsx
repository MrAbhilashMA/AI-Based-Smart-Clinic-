import { useState } from 'react';
import {
  BellRing,
  Clock,
  Radio,
  RefreshCw,
  Stethoscope,
  Users,
  WifiOff,
} from 'lucide-react';
import { DEPARTMENTS } from '../../data/seedData';
import { useLiveOpdQueue } from '../../hooks/useLiveOpdQueue';
import { formatTimeShort } from '../../services/clinicStorage';
import type { Department } from '../../types/clinic';
import { formatWaitDuration } from '../../utils/waitTimeEstimator';
import { CardSkeleton } from '../shared/LoadingSkeleton';

interface LiveOpdQueueSectionProps {
  onBookDepartment: (dept: Department) => void;
}

export function LiveOpdQueueSection({ onBookDepartment }: LiveOpdQueueSectionProps) {
  const { data, loading, error, connectionMode, refresh } = useLiveOpdQueue();
  const [selectedDept, setSelectedDept] = useState<Department>('General Medicine');
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const handleManualRefresh = async () => {
    setManualRefreshing(true);
    try {
      await refresh();
    } finally {
      setManualRefreshing(false);
    }
  };

  const deptQueue = data?.departments[selectedDept] ?? null;
  const hasAnyActiveInDept = Boolean(
    deptQueue &&
      (deptQueue.consulting.length > 0 ||
        deptQueue.called.length > 0 ||
        deptQueue.waitingCount > 0)
  );

  const statusBadge = (() => {
    if (connectionMode === 'live') {
      return {
        label: 'LIVE',
        cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dotCls: 'bg-emerald-600',
      };
    }
    if (connectionMode === 'offline') {
      return {
        label: 'OFFLINE',
        cls: 'bg-red-50 text-red-800 border-red-200',
        dotCls: 'bg-red-600',
      };
    }
    if (connectionMode === 'polling') {
      return {
        label: 'SYNCING (5s)',
        cls: 'bg-amber-50 text-amber-900 border-amber-200',
        dotCls: 'bg-amber-500',
      };
    }
    return {
      label: 'CONNECTING',
      cls: 'bg-slate-100 text-[#334155] border-[#CBD5E1]',
      dotCls: 'bg-slate-500',
    };
  })();

  return (
    <section
      id="live-queue"
      aria-labelledby="live-opd-heading"
      className="py-16 sm:py-20 px-6 bg-[#F5F7FA] border-t border-[#E2E8F0]"
    >
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header + Connection Indicator */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D7A75]">
              Live OPD Queue
            </p>
            <h2
              id="live-opd-heading"
              className="mt-2 font-display font-bold text-3xl sm:text-4xl text-[#0F1F38] tracking-tight"
            >
              Real-time consultation queue by department.
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-[#52637A]">
              Only token numbers, room details, and approximate wait estimates are shown publicly to
              protect patient privacy.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span
              data-testid="opd-connection-badge"
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-mono font-semibold rounded-full border ${statusBadge.cls}`}
            >
              {connectionMode === 'offline' ? (
                <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{statusBadge.label}</span>
            </span>

            {data?.updatedAt && (
              <span className="text-xs font-mono text-[#52637A] tabular-nums">
                Updated {formatTimeShort(data.updatedAt)}
              </span>
            )}

            <button
              type="button"
              disabled={manualRefreshing || connectionMode === 'offline'}
              onClick={() => void handleManualRefresh()}
              aria-label="Refresh live OPD queue"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F1F38] bg-white border border-[#CBD5E1] hover:bg-[#EDF7F6] disabled:opacity-50 rounded-xl cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${manualRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Offline / Error Notices */}
        {connectionMode === 'offline' && (
          <div
            role="status"
            className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-900 flex items-center gap-2.5"
          >
            <WifiOff className="w-4 h-4 text-red-700 shrink-0" />
            <span>
              Network connection is unavailable. Live updates will resume automatically once you are
              back online.
            </span>
          </div>
        )}

        {error && connectionMode !== 'offline' && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex flex-wrap items-center justify-between gap-3"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-amber-300 rounded-lg cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Clinic Closed Banner */}
        {data && !data.clinicStatus.isOpen && (
          <div className="p-4 rounded-xl bg-[#0F1F38] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-[#7FE0D8] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Clinic is currently closed</p>
                <p className="text-xs text-white/80 mt-0.5">{data.clinicStatus.message}</p>
              </div>
            </div>
            <span className="text-xs font-mono text-[#7FE0D8] whitespace-nowrap">
              {data.clinicStatus.hoursLabel}
            </span>
          </div>
        )}

        {/* Department Tabs */}
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Select clinic department queue"
        >
          {DEPARTMENTS.map((dept) => {
            const info = data?.departments[dept];
            const active = selectedDept === dept;
            const activeCount = info
              ? info.consulting.length + info.called.length + info.waitingCount
              : 0;
            return (
              <button
                key={dept}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDept(dept)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F1F38] border-[#0F1F38] text-white shadow-xs'
                    : 'bg-white border-[#CBD5E1] text-[#293E5C] hover:border-[#0D7A75]'
                }`}
              >
                <span>{dept}</span>
                {data && (
                  <span
                    className={`px-1.5 py-0.5 text-[11px] font-mono rounded-md tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-[#EDF7F6] text-[#095E5A]'
                    }`}
                  >
                    {activeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Queue Display Cards */}
        {loading && !data ? (
          <CardSkeleton count={3} className="grid-cols-1 md:grid-cols-3" />
        ) : deptQueue ? (
          !hasAnyActiveInDept ? (
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 sm:p-10 text-center space-y-3">
              <Users className="w-8 h-8 text-[#0D7A75] mx-auto" />
              <h3 className="font-display font-semibold text-lg text-[#0F1F38]">
                {data && !data.clinicStatus.isOpen
                  ? `No active consultations in ${selectedDept}`
                  : `No patients currently waiting in ${selectedDept}`}
              </h3>
              <p className="text-sm text-[#52637A] max-w-md mx-auto">
                {data && !data.clinicStatus.isOpen
                  ? 'You can still request an upcoming appointment slot below for the next open clinic day.'
                  : deptQueue.availableDoctors > 0
                  ? `${deptQueue.availableDoctors} specialist available · ${deptQueue.completedToday} consultation(s) completed today.`
                  : 'Doctor availability for this department is currently paused at the front desk.'}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onBookDepartment(selectedDept)}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl transition-colors cursor-pointer"
                >
                  Book {selectedDept} Token
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Top 3 Primary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* 1. Currently Consulting */}
                <article className="bg-[#0F1F38] text-white rounded-2xl p-6 flex flex-col justify-between gap-4 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#7FE0D8]">
                      Currently Consulting
                    </span>
                    <Stethoscope className="w-4 h-4 text-[#7FE0D8]" aria-hidden="true" />
                  </div>

                  {deptQueue.consulting.length > 0 ? (
                    <div className="space-y-3">
                      {deptQueue.consulting.map((tok) => (
                        <div
                          key={tok.tokenNumber}
                          className="p-3.5 rounded-xl bg-white/10 border border-white/15 transition-all duration-300"
                        >
                          <p className="font-mono text-3xl sm:text-4xl font-bold tracking-tight tabular-nums text-white">
                            {tok.tokenNumber}
                          </p>
                          <p className="mt-1 text-xs text-[#7FE0D8] font-medium">
                            {tok.room ?? 'Consultation Room'}
                            {tok.doctorName ? ` · ${tok.doctorName}` : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-2">
                      <p className="font-mono text-2xl font-bold text-white/60">—</p>
                      <p className="mt-1 text-xs text-white/70">
                        No consultation in progress right now
                      </p>
                    </div>
                  )}

                  {deptQueue.called.length > 0 && (
                    <div className="pt-3 border-t border-white/15 space-y-1.5">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7FE0D8]">
                        <BellRing className="w-3.5 h-3.5" />
                        <span>Called to Room</span>
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {deptQueue.called.map((tok) => (
                          <span
                            key={tok.tokenNumber}
                            className="px-2.5 py-1 rounded-lg bg-[#0D7A75] text-white font-mono text-xs font-bold tabular-nums"
                          >
                            {tok.tokenNumber}
                            {tok.room ? ` (${tok.room})` : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </article>

                {/* 2. Next Waiting Token */}
                <article className="bg-white border border-[#E2E8F0] rounded-2xl p-6 flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0D7A75]">
                      Next Waiting Token
                    </span>
                    <span className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-[#EDF7F6] text-[#095E5A] rounded-md">
                      {deptQueue.waitingCount} waiting
                    </span>
                  </div>

                  {deptQueue.nextWaiting ? (
                    <div className="space-y-2 transition-all duration-300">
                      <p className="font-mono text-4xl font-bold text-[#0F1F38] tracking-tight tabular-nums">
                        {deptQueue.nextWaiting.tokenNumber}
                      </p>
                      <p className="text-xs text-[#52637A]">
                        Queue Position <strong className="font-mono text-[#0F1F38]">#1</strong>
                        {deptQueue.nextWaiting.doctorName
                          ? ` · ${deptQueue.nextWaiting.doctorName}`
                          : ''}
                      </p>
                    </div>
                  ) : (
                    <div className="py-2">
                      <p className="font-mono text-2xl font-bold text-[#94A3B8]">—</p>
                      <p className="mt-1 text-xs text-[#52637A]">
                        No additional tokens waiting behind active rooms
                      </p>
                    </div>
                  )}

                  <p className="text-[11px] text-[#64748B] pt-3 border-t border-[#E2E8F0]">
                    {deptQueue.completedToday} visit(s) completed today in {selectedDept}
                  </p>
                </article>

                {/* 3. Estimated Waiting Time */}
                <article className="bg-white border border-[#E2E8F0] rounded-2xl p-6 flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#1D63B8]">
                      Estimated Wait Time
                    </span>
                    <Clock className="w-4 h-4 text-[#1D63B8]" aria-hidden="true" />
                  </div>

                  <div>
                    <p className="font-mono text-3xl sm:text-4xl font-bold text-[#0F1F38] tabular-nums">
                      {deptQueue.estimatedWaitMinutes > 0
                        ? formatWaitDuration(deptQueue.estimatedWaitMinutes)
                        : 'No wait'}
                    </p>
                    <p className="mt-1.5 text-xs text-[#52637A]">
                      Approximate estimate for next waiting patient (~
                      {deptQueue.avgConsultMinutes} min/visit ·{' '}
                      {deptQueue.availableDoctors > 0
                        ? `${deptQueue.availableDoctors} doctor active`
                        : '0 doctors currently active'}
                      ).
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onBookDepartment(selectedDept)}
                    className="w-full py-2.5 px-4 text-xs font-semibold text-[#0F1F38] bg-[#EDF7F6] hover:bg-[#0D7A75] hover:text-white rounded-xl transition-colors cursor-pointer"
                  >
                    Book {selectedDept} Token
                  </button>
                </article>
              </div>

              {/* Upcoming Waiting Tokens */}
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="font-display font-semibold text-sm sm:text-base text-[#0F1F38]">
                      Upcoming Waiting Tokens
                    </h3>
                    <p className="text-xs text-[#52637A]">
                      Checked-in tokens queued after {deptQueue.nextWaiting?.tokenNumber ?? 'current rooms'} (approximate wait shown).
                    </p>
                  </div>
                  <span className="text-xs font-mono text-[#64748B] tabular-nums">
                    {deptQueue.upcomingWaiting.length} upcoming
                  </span>
                </div>

                {deptQueue.upcomingWaiting.length === 0 ? (
                  <p className="text-xs text-[#52637A] py-2">
                    No additional tokens queued behind the next waiting token.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                    {deptQueue.upcomingWaiting.map((tok) => (
                      <div
                        key={tok.tokenNumber}
                        className="p-3 rounded-xl bg-[#FAFCFE] border border-[#E2E8F0] space-y-1 transition-all duration-200"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-sm font-bold text-[#0F1F38] tabular-nums">
                            {tok.tokenNumber}
                          </span>
                          <span className="text-[10px] font-mono font-semibold text-[#0D7A75] tabular-nums">
                            #{tok.position}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-[#52637A] tabular-nums">
                          ~{tok.estimatedWaitMinutes} min
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        ) : null}
      </div>
    </section>
  );
}
