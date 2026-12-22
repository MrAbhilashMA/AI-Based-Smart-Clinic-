import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  apiClient,
  type ReceptionAuditLogsResponse,
} from '../../services/apiClient';
import { formatDateShort, formatTimeShort } from '../../services/clinicStorage';
import { TableSkeleton } from '../shared/LoadingSkeleton';

export interface ReceptionAuditPageProps {
  refreshSignal: number;
}

const ROLE_BADGE_CLASS: Record<string, string> = {
  receptionist: 'bg-[#0F1F38]/10 text-[#0F1F38]',
  doctor: 'bg-[#EEF5FC] text-[#1D63B8]',
  patient: 'bg-[#EDF7F6] text-[#095E5A]',
  system: 'bg-slate-100 text-[#52637A]',
};

export function ReceptionAuditPage({ refreshSignal }: ReceptionAuditPageProps) {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('all');
  const [entityType, setEntityType] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [data, setData] = useState<ReceptionAuditLogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Debounce search text to avoid firing a request on every keystroke
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const dateInvalid = Boolean(fromDate && toDate && fromDate > toDate);

  const fetchLogs = useCallback(
    async (signal?: AbortSignal) => {
      if (dateInvalid) {
        setError('Start date cannot be after end date.');
        return;
      }
      setRefreshing(true);
      try {
        const res = await apiClient.getReceptionAuditLogs(
          {
            page,
            pageSize,
            from: fromDate || undefined,
            to: toDate || undefined,
            role,
            entityType,
            search: search || undefined,
          },
          { signal }
        );
        setData(res);
        setError(null);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load server audit logs.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [page, pageSize, fromDate, toDate, role, entityType, search, dateInvalid]
  );

  // Fetch on mount, filter/page change, or explicit refreshSignal (NO 10s background polling)
  useEffect(() => {
    const controller = new AbortController();
    void fetchLogs(controller.signal);
    return () => controller.abort();
  }, [fetchLogs, refreshSignal]);

  const hasFilters =
    searchInput.trim().length > 0 ||
    role !== 'all' ||
    entityType !== 'all' ||
    Boolean(fromDate) ||
    Boolean(toDate);

  const clearFilters = () => {
    setSearchInput('');
    setSearch('');
    setRole('all');
    setEntityType('all');
    setFromDate('');
    setToDate('');
    setPage(1);
    setError(null);
  };

  const total = data?.pagination.total ?? 0;
  const totalPages = data?.pagination.totalPages ?? 1;
  const currentPage = data?.pagination.page ?? page;
  const startIdx = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIdx = Math.min(total, currentPage * pageSize);

  return (
    <div className="space-y-6 animate-subtle-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0F1F38] tracking-tight">
            Server Audit Log
          </h1>
          <p className="mt-1 text-sm text-[#52637A]">
            Newest-first operational trail with server-side pagination, status transitions, and contact redaction.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium bg-[#EDF7F6] text-[#095E5A] rounded-full border border-[#CDE8E6]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>PII-redacted</span>
          </span>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void fetchLogs()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1F38] bg-white border border-[#CBD5E1] hover:bg-[#EDF7F6] rounded-xl disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <section className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <label htmlFor="aud-search" className="block text-[11px] font-semibold text-[#52637A] mb-1">
              Search
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="aud-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Token, actor, action…"
                className="w-full h-9 pl-9 pr-3 text-sm bg-[#F5F7FA] border border-[#E2E8F0] rounded-lg focus:bg-white focus:border-[#0F1F38] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="aud-role" className="block text-[11px] font-semibold text-[#52637A] mb-1">
              Role
            </label>
            <select
              id="aud-role"
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setPage(1);
              }}
              className="h-9 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg"
            >
              <option value="all">All Roles</option>
              <option value="receptionist">Receptionist</option>
              <option value="doctor">Doctor</option>
              <option value="patient">Patient</option>
              <option value="system">System</option>
            </select>
          </div>

          <div>
            <label htmlFor="aud-entity" className="block text-[11px] font-semibold text-[#52637A] mb-1">
              Entity
            </label>
            <select
              id="aud-entity"
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setPage(1);
              }}
              className="h-9 px-3 text-xs font-medium bg-white border border-[#CBD5E1] rounded-lg"
            >
              <option value="all">All Entities</option>
              <option value="appointment">Appointment</option>
              <option value="doctor">Doctor</option>
              <option value="prescription">Prescription</option>
              <option value="auth">Auth</option>
            </select>
          </div>

          <div>
            <label htmlFor="aud-from" className="block text-[11px] font-semibold text-[#52637A] mb-1">
              From Date
            </label>
            <input
              id="aud-from"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="h-9 px-2.5 text-xs font-mono border border-[#CBD5E1] rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="aud-to" className="block text-[11px] font-semibold text-[#52637A] mb-1">
              To Date
            </label>
            <input
              id="aud-to"
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="h-9 px-2.5 text-xs font-mono border border-[#CBD5E1] rounded-lg"
            />
          </div>

          {hasFilters && (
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
      </section>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 flex flex-wrap items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchLogs()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-900 bg-white border border-red-300 hover:bg-red-100 rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Audit Table */}
      <section className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
        {loading && !data ? (
          <div className="p-5">
            <TableSkeleton rows={8} />
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <ClipboardList className="w-8 h-8 text-[#94A3B8] mx-auto" />
            <p className="text-sm font-semibold text-[#0F1F38]">No audit records found</p>
            <p className="text-xs text-[#52637A]">
              Try adjusting your date range, role, entity type, or search query.
            </p>
            {hasFilters && (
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
          <>
            {/* Mobile Cards */}
            <div className="lg:hidden divide-y divide-[#E2E8F0]">
              {data.items.map((log) => (
                <article key={log.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#0F1F38]">
                        {log.action}
                        {log.tokenNumber && (
                          <span className="ml-1.5 font-mono text-[#0D7A75]">
                            {log.tokenNumber}
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                        {formatDateShort(log.timestamp)} · {formatTimeShort(log.timestamp)}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold rounded-md capitalize shrink-0 ${
                        ROLE_BADGE_CLASS[log.actorRole] ?? ROLE_BADGE_CLASS.system
                      }`}
                    >
                      {log.actorRole}
                    </span>
                  </div>

                  {log.toStatus && (
                    <div className="inline-flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                      <span className="text-[#52637A]">{log.fromStatus ?? 'New'}</span>
                      <ArrowRight className="w-3 h-3 text-[#64748B]" />
                      <span className="font-semibold text-[#0F1F38]">{log.toStatus}</span>
                    </div>
                  )}

                  <p className="text-xs text-[#293E5C] leading-relaxed">{log.detail}</p>
                  <p className="text-[11px] text-[#64748B]">
                    Actor: <strong className="text-[#0F1F38]">{log.actorName}</strong> · Entity:{' '}
                    <span className="capitalize">{log.entityType}</span>
                  </p>
                </article>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:block">
              <table className="w-full table-fixed text-left text-xs">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] text-[#52637A]">
                  <tr>
                    <th className="w-[140px] py-3 pl-4 pr-2 font-medium">Timestamp</th>
                    <th className="w-[16%] py-3 px-2 font-medium">Actor & Role</th>
                    <th className="w-[16%] py-3 px-2 font-medium">Action & Entity</th>
                    <th className="w-[18%] py-3 px-2 font-medium">Status Change</th>
                    <th className="py-3 pl-2 pr-4 font-medium">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {data.items.map((log) => (
                    <tr key={log.id} className="hover:bg-[#F8FAFC] align-top">
                      <td className="py-3 pl-4 pr-2 font-mono text-[11px] text-[#52637A] tabular-nums whitespace-nowrap">
                        <p className="text-[#0F1F38] font-medium">{formatDateShort(log.timestamp)}</p>
                        <p>{formatTimeShort(log.timestamp)}</p>
                      </td>
                      <td className="py-3 px-2">
                        <p className="font-semibold text-[#0F1F38] truncate" title={log.actorName}>
                          {log.actorName}
                        </p>
                        <span
                          className={`mt-1 inline-block px-2 py-0.5 text-[10px] font-semibold rounded-md capitalize ${
                            ROLE_BADGE_CLASS[log.actorRole] ?? ROLE_BADGE_CLASS.system
                          }`}
                        >
                          {log.actorRole}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <p className="font-semibold text-[#0F1F38]">{log.action}</p>
                        <p className="mt-0.5 text-[11px] text-[#64748B] capitalize">
                          {log.entityType}
                          {log.tokenNumber && (
                            <span className="ml-1.5 font-mono font-semibold text-[#0D7A75] normal-case">
                              {log.tokenNumber}
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="py-3 px-2">
                        {log.toStatus ? (
                          <div className="inline-flex flex-wrap items-center gap-1 text-[11px]">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[#52637A]">
                              {log.fromStatus ?? 'New'}
                            </span>
                            <ArrowRight className="w-3 h-3 text-[#64748B] shrink-0" />
                            <span className="px-1.5 py-0.5 rounded bg-[#EDF7F6] text-[#095E5A] font-semibold">
                              {log.toStatus}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="py-3 pl-2 pr-4 text-[#293E5C] leading-relaxed break-words">
                        {log.detail}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Server-Side Pagination Bar */}
            <div className="px-4 sm:px-5 py-3.5 border-t border-[#E2E8F0] bg-[#FAFCFE] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 text-[#52637A]">
                <span className="tabular-nums">
                  Showing <strong className="text-[#0F1F38]">{startIdx}</strong>–
                  <strong className="text-[#0F1F38]">{endIdx}</strong> of{' '}
                  <strong className="text-[#0F1F38]">{total}</strong> records
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span className="hidden sm:inline">Per page:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    aria-label="Audit records per page"
                    className="h-8 px-2 text-xs bg-white border border-[#CBD5E1] rounded-lg"
                  >
                    {[10, 15, 25, 50].map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1 || refreshing}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-[#0F1F38] bg-white border border-[#CBD5E1] hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="px-2 font-mono text-[#293E5C] tabular-nums">
                  {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages || refreshing}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-[#0F1F38] bg-white border border-[#CBD5E1] hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
