import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  RefreshCw,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  apiClient,
  type AnalyticsRange,
  type ReceptionAnalyticsResponse,
} from '../../services/apiClient';
import { formatTimeShort } from '../../services/clinicStorage';
import { addDaysISO, formatSlotDate, getTodayISO } from '../../utils/bookingSlots';
import { CardSkeleton, KpiSkeleton } from '../shared/LoadingSkeleton';

export interface ReceptionAnalyticsPageProps {
  refreshSignal: number;
}

export function ReceptionAnalyticsPage({ refreshSignal }: ReceptionAnalyticsPageProps) {
  const todayIso = getTodayISO();
  const [range, setRange] = useState<AnalyticsRange>('7d');
  const [customFrom, setCustomFrom] = useState<string>(addDaysISO(todayIso, -6));
  const [customTo, setCustomTo] = useState<string>(todayIso);
  const [appliedCustom, setAppliedCustom] = useState<{ from: string; to: string }>({
    from: addDaysISO(todayIso, -6),
    to: todayIso,
  });
  const [rangeError, setRangeError] = useState<string | null>(null);

  const [data, setData] = useState<ReceptionAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalytics = useCallback(
    async (signal?: AbortSignal, silent = false) => {
      if (!silent) {
        setRefreshing(true);
        if (!data) setLoading(true);
      }
      try {
        const res = await apiClient.getReceptionAnalytics(
          range === 'custom'
            ? { range, from: appliedCustom.from, to: appliedCustom.to }
            : { range },
          { signal }
        );
        setData(res);
        setError(null);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load analytics data.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [range, appliedCustom.from, appliedCustom.to]
  );

  // Fetch on mount, filter change, or explicit refreshSignal (NO 10s background polling)
  useEffect(() => {
    const controller = new AbortController();
    void fetchAnalytics(controller.signal);
    return () => controller.abort();
  }, [fetchAnalytics, refreshSignal]);

  const handleApplyCustomRange = (e: React.FormEvent) => {
    e.preventDefault();
    setRangeError(null);
    if (!customFrom || !customTo) {
      setRangeError('Select both start and end dates.');
      return;
    }
    if (customFrom > customTo) {
      setRangeError('Start date cannot be after end date.');
      return;
    }
    setAppliedCustom({ from: customFrom, to: customTo });
  };

  const hasData = Boolean(data && data.summary.total > 0);

  return (
    <div className="space-y-6 animate-subtle-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0F1F38] tracking-tight">
            Queue Analytics
          </h1>
          <p className="mt-1 text-sm text-[#52637A]">
            Metrics computed directly from persisted clinic appointments for the selected range.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {data?.generatedAt && (
            <span className="text-[11px] font-mono text-[#64748B] tabular-nums hidden sm:inline">
              Updated {formatTimeShort(data.generatedAt)}
            </span>
          )}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void fetchAnalytics()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1F38] bg-white border border-[#CBD5E1] hover:bg-[#EDF7F6] rounded-xl disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh Metrics</span>
          </button>
        </div>
      </div>

      {/* Date Range Controls */}
      <section className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg overflow-x-auto"
            role="group"
            aria-label="Analytics date range"
          >
            {(
              [
                { id: 'today', label: 'Today' },
                { id: '7d', label: 'Last 7 Days' },
                { id: '30d', label: 'Last 30 Days' },
                { id: 'custom', label: 'Custom' },
              ] as Array<{ id: AnalyticsRange; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setRangeError(null);
                  setRange(opt.id);
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                  range === opt.id
                    ? 'bg-[#0F1F38] text-white shadow-xs'
                    : 'text-[#52637A] hover:text-[#0F1F38]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {data && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#293E5C] tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#0D7A75]" />
              <span>
                {data.from === data.to
                  ? formatSlotDate(data.from)
                  : `${formatSlotDate(data.from)} – ${formatSlotDate(data.to)}`}
              </span>
            </span>
          )}
        </div>

        {range === 'custom' && (
          <form
            onSubmit={handleApplyCustomRange}
            className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-end gap-3"
          >
            <div>
              <label htmlFor="an-from" className="block text-[11px] font-semibold text-[#52637A] mb-1">
                Start Date
              </label>
              <input
                id="an-from"
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-9 px-3 text-xs font-mono border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="an-to" className="block text-[11px] font-semibold text-[#52637A] mb-1">
                End Date
              </label>
              <input
                id="an-to"
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-9 px-3 text-xs font-mono border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="h-9 px-4 text-xs font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-lg cursor-pointer"
            >
              Apply Range
            </button>
            {rangeError && (
              <span className="text-xs text-red-700 font-medium">{rangeError}</span>
            )}
          </form>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 flex flex-wrap items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchAnalytics()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-900 bg-white border border-red-300 hover:bg-red-100 rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="space-y-5">
          <KpiSkeleton count={6} />
          <CardSkeleton count={2} className="grid-cols-1 lg:grid-cols-2" />
        </div>
      ) : data && !hasData ? (
        <section className="bg-white border border-[#E2E8F0] rounded-2xl p-12 text-center space-y-3">
          <BarChart3 className="w-9 h-9 text-[#94A3B8] mx-auto" />
          <h2 className="font-display font-semibold text-lg text-[#0F1F38]">
            No analytics data in this date range
          </h2>
          <p className="text-sm text-[#52637A] max-w-md mx-auto">
            There are zero appointments recorded between{' '}
            <strong>{formatSlotDate(data.from)}</strong> and{' '}
            <strong>{formatSlotDate(data.to)}</strong>.
          </p>
          {range !== '30d' && (
            <button
              type="button"
              onClick={() => setRange('30d')}
              className="mt-2 px-4 py-2 text-xs font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-lg cursor-pointer"
            >
              View Last 30 Days
            </button>
          )}
        </section>
      ) : data ? (
        <>
          {/* Summary KPIs */}
          <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {[
              { label: 'Total Appointments', val: data.summary.total, color: 'text-[#0F1F38]' },
              { label: 'Active Queue', val: data.summary.activeQueue, color: 'text-[#0D7A75]' },
              { label: 'Scheduled / Pending', val: data.summary.scheduled + data.summary.pending, color: 'text-sky-700' },
              { label: 'Completed', val: data.summary.completed, color: 'text-emerald-700' },
              { label: 'Cancelled', val: data.summary.cancelled, color: 'text-red-700' },
              { label: 'Completion Rate', val: `${data.summary.completionRate}%`, color: 'text-[#1D63B8]' },
            ].map((k) => (
              <div key={k.label} className="bg-white border border-[#E2E8F0] rounded-xl p-4">
                <p className="text-xs text-[#52637A]">{k.label}</p>
                <p className={`mt-1 font-mono text-2xl font-bold tabular-nums ${k.color}`}>
                  {k.val}
                </p>
              </div>
            ))}
          </section>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Doctor Load */}
            <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="font-display font-semibold text-base text-[#0F1F38]">
                  Workload by Doctor
                </h2>
                <p className="text-xs text-[#52637A] mt-0.5">
                  Waiting/in-consult, scheduled, and completed visits assigned in range.
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.byDoctor.map((d) => ({
                      name: d.shortName,
                      Active: d.waiting + d.inConsultation,
                      Scheduled: d.scheduled,
                      Completed: d.completed,
                    }))}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#52637A' }} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#52637A' }} tickLine={false} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Active" fill="#0F1F38" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="Scheduled" fill="#1D63B8" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="Completed" fill="#0D7A75" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Department Volume */}
            <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="font-display font-semibold text-base text-[#0F1F38]">
                  Appointments by Department
                </h2>
                <p className="text-xs text-[#52637A] mt-0.5">
                  Actual booking distribution across clinic specialties.
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.byDepartment.map((d) => ({
                      name: d.department.replace('General Medicine', 'General'),
                      Total: d.total,
                      Completed: d.completed,
                    }))}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#52637A' }} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#52637A' }} tickLine={false} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Total" fill="#0F1F38" radius={[4, 4, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="Completed" fill="#0D7A75" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Status Breakdown */}
            <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="font-display font-semibold text-base text-[#0F1F38]">
                  Appointments by Status
                </h2>
                <p className="text-xs text-[#52637A] mt-0.5">
                  Non-zero status counts from persisted records in the selected range.
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.byStatus}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#52637A' }} tickLine={false} />
                    <YAxis
                      type="category"
                      dataKey="status"
                      width={118}
                      tick={{ fontSize: 11, fill: '#293E5C' }}
                      tickLine={false}
                    />
                    <Tooltip />
                    <Bar dataKey="count" name="Bookings" fill="#1D63B8" radius={[0, 4, 4, 0]} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Booking Sources */}
            <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div>
                <h2 className="font-display font-semibold text-base text-[#0F1F38]">
                  Booking Channels
                </h2>
                <p className="text-xs text-[#52637A] mt-0.5">
                  Share of Web, Voice, and Walk-in requests in the selected range.
                </p>

                <div className="mt-6 space-y-4">
                  {data.bySource.map((src) => {
                    const pct =
                      data.summary.total > 0
                        ? Math.round((src.count / data.summary.total) * 100)
                        : 0;
                    const barColor =
                      src.source === 'web'
                        ? 'bg-[#1D63B8]'
                        : src.source === 'voice'
                        ? 'bg-[#0D7A75]'
                        : 'bg-[#0F1F38]';
                    return (
                      <div key={src.source} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#0F1F38]">{src.label}</span>
                          <span className="font-mono text-[#52637A] tabular-nums">
                            {src.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-[#F1F5F9] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${barColor} transition-all duration-300`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <p className="text-[11px] text-[#64748B] pt-4 border-t border-[#E2E8F0]">
                All charts update directly from server data on filter change or manual refresh.
              </p>
            </section>
          </div>

          {/* Daily Trend (shown for multi-day ranges) */}
          {data.dailyTrend.length > 1 && (
            <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="font-display font-semibold text-base text-[#0F1F38]">
                  Daily Appointment Trend
                </h2>
                <p className="text-xs text-[#52637A] mt-0.5">
                  Daily volume by effective appointment date across the selected range.
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.dailyTrend}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#52637A' }} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#52637A' }} tickLine={false} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="total" name="Total" fill="#0F1F38" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="completed" name="Completed" fill="#0D7A75" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
