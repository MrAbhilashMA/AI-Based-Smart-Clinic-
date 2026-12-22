import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Globe,
  Mic,
  Pencil,
  Pill,
  RefreshCw,
  Search,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { ApiAppointment, ReceptionOverviewResponse } from '../../services/apiClient';
import { DEPARTMENTS } from '../../data/seedData';
import { formatTimeShort } from '../../services/clinicStorage';
import { formatSlotDate, getTodayISO, toISODate } from '../../utils/bookingSlots';
import type { BookingStatus, Department } from '../../types/clinic';
import { StatusLabel } from '../shared/StatusLabel';
import { KpiSkeleton, TableSkeleton } from '../shared/LoadingSkeleton';

type StatusFilter = 'All' | BookingStatus;
type DateFilter = 'all' | 'today' | 'upcoming' | 'past' | 'specific';

export function getBookingEffectiveDate(b: ApiAppointment): string {
  if (b.preferredDate && /^\d{4}-\d{2}-\d{2}$/.test(b.preferredDate)) {
    return b.preferredDate;
  }
  const dt = new Date(b.createdAt);
  return Number.isNaN(dt.getTime()) ? getTodayISO() : toISODate(dt);
}

function getCompactDuplicateLabel(warning: string): string {
  const tokenMatch = warning.match(/SC-\d+/i);
  const tokenPart = tokenMatch ? ` · ${tokenMatch[0].toUpperCase()}` : '';
  if (/same-day/i.test(warning)) {
    return `Same-day${tokenPart}`;
  }
  return `Duplicate${tokenPart}`;
}

function DuplicateWarningBadge({ warning }: { warning: string }) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const compactLabel = getCompactDuplicateLabel(warning);

  return (
    <div
      ref={containerRef}
      className="relative inline-block mt-1"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-describedby={open ? tooltipId : undefined}
        aria-expanded={open}
        aria-label={`${compactLabel}: show duplicate booking explanation`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded-md bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-400/60 cursor-pointer whitespace-nowrap"
      >
        <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" aria-hidden="true" />
        <span>{compactLabel}</span>
      </button>

      {open && (
        <div
          id={tooltipId}
          role="tooltip"
          className="absolute left-0 top-full mt-1.5 z-40 w-64 max-w-[80vw] rounded-xl bg-[#0F1F38] text-white text-[11px] leading-relaxed p-2.5 shadow-xl border border-white/10 pointer-events-none"
        >
          {warning}
        </div>
      )}
    </div>
  );
}

function renderSourceBadge(source: ApiAppointment['source']) {
  if (source === 'voice') {
    return (
      <span className="inline-flex items-center gap-1">
        <Mic className="w-3.5 h-3.5 text-[#0D7A75]" aria-hidden="true" />
        <span>Voice</span>
      </span>
    );
  }
  if (source === 'walk-in') {
    return (
      <span className="inline-flex items-center gap-1 text-[#095E5A] font-medium">
        <UserPlus className="w-3.5 h-3.5 text-[#0D7A75]" aria-hidden="true" />
        <span>Walk-in</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      <Globe className="w-3.5 h-3.5 text-[#1D63B8]" aria-hidden="true" />
      <span>Web</span>
    </span>
  );
}

export interface ReceptionQueuePageProps {
  data: ReceptionOverviewResponse | null;
  loading: boolean;
  error: string | null;
  busyBookingId: string | null;
  onRetry: () => void;
  onOpenWalkIn: () => void;
  onView: (b: ApiAppointment) => void;
  onEdit: (b: ApiAppointment) => void;
  onVerify: (b: ApiAppointment) => void;
  onCheckIn: (b: ApiAppointment) => void;
  onAssign: (b: ApiAppointment) => void;
  onReject: (b: ApiAppointment) => void;
  onPharmacyUpdate: (b: ApiAppointment, nextStatus: 'processing' | 'dispensed') => void;
}

export function ReceptionQueuePage({
  data,
  loading,
  error,
  busyBookingId,
  onRetry,
  onOpenWalkIn,
  onView,
  onEdit,
  onVerify,
  onCheckIn,
  onAssign,
  onReject,
  onPharmacyUpdate,
}: ReceptionQueuePageProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [deptFilter, setDeptFilter] = useState<'All' | Department>('All');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [specificDate, setSpecificDate] = useState<string>(getTodayISO());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const todayIso = useMemo(() => getTodayISO(), []);

  const hasActiveFilters =
    search.trim().length > 0 ||
    statusFilter !== 'All' ||
    deptFilter !== 'All' ||
    dateFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('All');
    setDeptFilter('All');
    setDateFilter('all');
    setSpecificDate(todayIso);
    setPage(1);
  };

  const filteredBookings = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.bookings.filter((b) => {
      if (statusFilter !== 'All' && b.status !== statusFilter) return false;
      if (deptFilter !== 'All' && b.department !== deptFilter) return false;
      const effDate = getBookingEffectiveDate(b);
      if (dateFilter === 'today' && effDate !== todayIso) return false;
      if (dateFilter === 'upcoming' && effDate <= todayIso) return false;
      if (dateFilter === 'past' && effDate >= todayIso) return false;
      if (dateFilter === 'specific' && specificDate && effDate !== specificDate) return false;
      if (!q) return true;
      return (
        b.tokenNumber.toLowerCase().includes(q) ||
        b.patientName.toLowerCase().includes(q) ||
        b.phone.includes(q) ||
        b.department.toLowerCase().includes(q) ||
        effDate.includes(q)
      );
    });
  }, [data, search, statusFilter, deptFilter, dateFilter, specificDate, todayIso]);

  const totalItems = filteredBookings.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, deptFilter, dateFilter, specificDate, pageSize]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paginatedBookings = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredBookings.slice(start, start + pageSize);
  }, [filteredBookings, safePage, pageSize]);

  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="space-y-6 animate-subtle-enter">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0F1F38] tracking-tight">
            Verification & Assignment Console
          </h1>
          <p className="mt-1 text-sm text-[#52637A]">
            Manage incoming tokens, verify scheduled visits, check in arrivals, and assign doctors.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenWalkIn}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Register Walk-In</span>
        </button>
      </div>

      {/* Error State */}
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
          <KpiSkeleton count={6} />
          <TableSkeleton rows={6} />
        </div>
      ) : data ? (
        <>
          {/* KPIs */}
          <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {[
              { label: 'Total Tokens', val: data.metrics.total, color: 'text-[#0F1F38]' },
              { label: 'Pending Check', val: data.metrics.pending, color: 'text-amber-700' },
              { label: 'Scheduled', val: data.metrics.scheduled ?? 0, color: 'text-sky-700' },
              { label: 'Waiting / Called', val: data.metrics.waiting, color: 'text-[#0D7A75]' },
              {
                label: 'Duplicate Alerts',
                val: data.metrics.duplicates,
                color: data.metrics.duplicates > 0 ? 'text-red-700' : 'text-[#52637A]',
              },
              {
                label: 'Open Doctors',
                val: `${data.metrics.availableDoctors}/${data.doctors.length}`,
                color: 'text-emerald-700',
              },
            ].map((k) => (
              <div key={k.label} className="bg-white border border-[#E2E8F0] rounded-xl p-4">
                <p className="text-xs text-[#52637A]">{k.label}</p>
                <p className={`mt-1 font-mono text-2xl font-bold tabular-nums ${k.color}`}>
                  {k.val}
                </p>
              </div>
            ))}
          </section>

          {/* Bookings Table Card */}
          <section className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[#E2E8F0] space-y-3.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="font-display font-semibold text-base text-[#0F1F38]">
                    Incoming & Active Bookings
                  </h2>
                  <span className="text-xs font-mono text-[#64748B] tabular-nums">
                    ({totalItems})
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search token, name, phone…"
                      aria-label="Search bookings"
                      className="h-9 w-56 sm:w-64 pl-9 pr-3 text-sm bg-[#F5F7FA] border border-[#E2E8F0] rounded-lg focus:bg-white focus:border-[#0F1F38] focus:outline-none"
                    />
                  </div>
                  <select
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value as 'All' | Department)}
                    aria-label="Filter by department"
                    className="h-9 px-3 text-xs font-medium bg-white border border-[#E2E8F0] rounded-lg"
                  >
                    <option value="All">All Departments</option>
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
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
              </div>

              {/* Date Filter Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg overflow-x-auto max-w-full"
                  role="group"
                  aria-label="Filter bookings by date"
                >
                  {(
                    [
                      { id: 'all', label: 'All Dates' },
                      { id: 'today', label: 'Today' },
                      { id: 'upcoming', label: 'Upcoming' },
                      { id: 'past', label: 'Past' },
                      { id: 'specific', label: 'Specific Date' },
                    ] as Array<{ id: DateFilter; label: string }>
                  ).map((df) => (
                    <button
                      key={df.id}
                      type="button"
                      onClick={() => setDateFilter(df.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                        dateFilter === df.id
                          ? 'bg-[#0F1F38] text-white shadow-xs'
                          : 'text-[#52637A] hover:text-[#0F1F38]'
                      }`}
                    >
                      {df.label}
                    </button>
                  ))}
                </div>
                {dateFilter === 'specific' && (
                  <input
                    type="date"
                    value={specificDate}
                    onChange={(e) => setSpecificDate(e.target.value)}
                    aria-label="Filter by specific appointment date"
                    className="h-9 px-3 text-xs font-mono tabular-nums bg-white border border-[#CBD5E1] rounded-lg focus:border-[#0F1F38] focus:outline-none"
                  />
                )}
              </div>

              {/* Status Filter Tabs */}
              <div
                className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg overflow-x-auto"
                role="group"
                aria-label="Filter bookings by status"
              >
                {(
                  [
                    'All',
                    'Pending Verification',
                    'Scheduled',
                    'Verified',
                    'Waiting',
                    'Called',
                    'In Consultation',
                    'Completed',
                    'Cancelled',
                  ] as StatusFilter[]
                ).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                      statusFilter === s
                        ? 'bg-white text-[#0F1F38] shadow-xs'
                        : 'text-[#52637A] hover:text-[#0F1F38]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {filteredBookings.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <p className="text-sm font-semibold text-[#0F1F38]">
                  {data.bookings.length === 0
                    ? 'No bookings recorded yet'
                    : 'No bookings match the selected filters'}
                </p>
                <p className="text-xs text-[#52637A] max-w-sm mx-auto">
                  {data.bookings.length === 0
                    ? 'Incoming web/voice token requests and walk-in registrations will appear here.'
                    : 'Try adjusting your search query, date filter, department, or status.'}
                </p>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F1F38] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg cursor-pointer"
                  >
                    Clear Filters
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenWalkIn}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-lg cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Register Walk-In</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Mobile / Compact Tablet Card List */}
                <div className="xl:hidden divide-y divide-[#E2E8F0]">
                  {paginatedBookings.map((b) => {
                    const doc = b.assignedDoctorId
                      ? data.doctors.find((d) => d.id === b.assignedDoctorId)
                      : undefined;
                    const effDate = getBookingEffectiveDate(b);
                    const isFuture = effDate > todayIso;
                    const busy = busyBookingId === b.id;

                    return (
                      <div key={b.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-mono text-sm font-bold text-[#0F1F38]">
                              {b.tokenNumber}
                            </span>
                            <p className="text-sm font-semibold text-[#0F1F38] truncate">
                              {b.patientName}
                            </p>
                            <p className="font-mono text-xs text-[#64748B] tabular-nums">
                              {b.phone} · {b.department}
                            </p>
                            {b.duplicateWarning && (
                              <DuplicateWarningBadge warning={b.duplicateWarning} />
                            )}
                          </div>
                          <StatusLabel status={b.status} compact />
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#52637A]">
                          {renderSourceBadge(b.source)}
                          <span className="font-medium text-[#0F1F38] tabular-nums">
                            {formatSlotDate(effDate)}
                            {isFuture ? ' (Upcoming)' : ''}
                          </span>
                          {b.timeSlot && (
                            <span className="text-[#0D7A75] font-medium">{b.timeSlot}</span>
                          )}
                          <span>{doc ? doc.name : 'Unassigned'}</span>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onView(b)}
                            className="px-3 py-1.5 text-xs font-medium bg-[#F5F7FA] border border-[#E2E8F0] rounded-lg cursor-pointer"
                          >
                            View
                          </button>
                          {b.status === 'Pending Verification' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onVerify(b)}
                              className="px-3 py-1.5 text-xs font-medium text-[#1D63B8] bg-[#EEF5FC] disabled:opacity-50 rounded-lg cursor-pointer"
                            >
                              Verify
                            </button>
                          )}
                          {(b.status === 'Scheduled' || b.status === 'Verified') && (
                            <button
                              type="button"
                              disabled={isFuture || busy}
                              title={
                                isFuture
                                  ? `Check-in opens on ${formatSlotDate(effDate)}`
                                  : 'Check patient in to waiting room'
                              }
                              onClick={() => onCheckIn(b)}
                              className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg cursor-pointer"
                            >
                              {isFuture ? 'Future Date' : 'Check In'}
                            </button>
                          )}
                          {b.status === 'Completed' &&
                            b.hasReleasedPrescription &&
                            b.pharmacyStatus !== 'dispensed' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  onPharmacyUpdate(
                                    b,
                                    b.pharmacyStatus === 'processing' ? 'dispensed' : 'processing'
                                  )
                                }
                                className="px-3 py-1.5 text-xs font-medium text-[#095E5A] bg-[#EDF7F6] disabled:opacity-50 rounded-lg cursor-pointer"
                              >
                                {b.pharmacyStatus === 'processing'
                                  ? 'Mark Dispensed'
                                  : 'Start Pharmacy'}
                              </button>
                            )}
                          {b.status !== 'Completed' && b.status !== 'Cancelled' && (
                            <>
                              {b.status !== 'In Consultation' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => onAssign(b)}
                                  className="px-3 py-1.5 text-xs font-medium text-[#095E5A] bg-[#EDF7F6] disabled:opacity-50 rounded-lg cursor-pointer"
                                >
                                  {doc ? 'Reassign' : 'Assign'}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onEdit(b)}
                                className="px-3 py-1.5 text-xs font-medium text-[#293E5C] bg-[#F5F7FA] disabled:opacity-50 rounded-lg cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onReject(b)}
                                className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 disabled:opacity-50 rounded-lg cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (fixed widths tuned so all columns + Actions fit cleanly at 1280px and 1440px with zero overflow) */}
                <div className="hidden xl:block">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] text-[#52637A]">
                      <tr>
                        <th className="w-[66px] py-3 pl-3 pr-1.5 font-medium">Token</th>
                        <th className="py-3 px-1.5 font-medium">Patient</th>
                        <th className="w-[108px] py-3 px-1.5 font-medium">Department</th>
                        <th className="w-[60px] py-3 px-1.5 font-medium">Source</th>
                        <th className="w-[108px] py-3 px-1.5 font-medium">Date & Slot</th>
                        <th className="w-[144px] py-3 px-1.5 font-medium">Status</th>
                        <th className="w-[116px] py-3 px-1.5 font-medium">Doctor</th>
                        <th className="w-[236px] py-3 pl-1.5 pr-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {paginatedBookings.map((b) => {
                        const doc = b.assignedDoctorId
                          ? data.doctors.find((d) => d.id === b.assignedDoctorId)
                          : undefined;
                        const effDate = getBookingEffectiveDate(b);
                        const isFuture = effDate > todayIso;
                        const busy = busyBookingId === b.id;

                        return (
                          <tr key={b.id} className="hover:bg-[#F8FAFC] align-middle">
                            <td className="py-3 pl-3 pr-1.5 font-mono font-semibold text-[#0F1F38] tabular-nums whitespace-nowrap">
                              {b.tokenNumber}
                            </td>
                            <td className="py-3 px-1.5 min-w-0">
                              <p className="font-semibold text-[#0F1F38] truncate" title={b.patientName}>
                                {b.patientName}
                              </p>
                              <p className="font-mono text-[11px] text-[#64748B] tabular-nums truncate">
                                {b.phone}
                              </p>
                              {b.duplicateWarning && (
                                <DuplicateWarningBadge warning={b.duplicateWarning} />
                              )}
                            </td>
                            <td className="py-3 px-1.5 text-[#293E5C] truncate" title={b.department}>
                              {b.department}
                            </td>
                            <td className="py-3 px-1.5 text-[11px] text-[#52637A] whitespace-nowrap">
                              {renderSourceBadge(b.source)}
                            </td>
                            <td className="py-3 px-1.5 tabular-nums">
                              <p className="font-medium text-[#0F1F38] whitespace-nowrap text-[11px]">
                                {formatSlotDate(effDate)}
                              </p>
                              <p className="text-[10px] text-[#0D7A75] font-medium truncate">
                                {isFuture ? (
                                  <span className="mr-1 px-1 py-0.5 text-[9px] font-semibold bg-sky-50 text-sky-800 rounded">
                                    Upc
                                  </span>
                                ) : null}
                                {b.timeSlot ? `${b.timeSlot}` : `Booked ${formatTimeShort(b.createdAt)}`}
                              </p>
                            </td>
                            <td className="py-3 px-1.5 overflow-hidden">
                              <StatusLabel status={b.status} compact />
                            </td>
                            <td className="py-3 px-1.5 truncate text-[11px]" title={doc?.name ?? 'Unassigned'}>
                              {doc ? (
                                <span className="font-medium text-[#0F1F38]">
                                  {doc.name}
                                </span>
                              ) : (
                                <span className="text-[#94A3B8]">Unassigned</span>
                              )}
                            </td>
                            <td className="py-3 pl-1.5 pr-3 text-right">
                              <div className="flex flex-wrap items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => onView(b)}
                                  className="p-1 rounded-md text-[#52637A] hover:bg-slate-100 cursor-pointer"
                                  aria-label={`View ${b.tokenNumber}`}
                                  title="View details"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {b.status !== 'Completed' && b.status !== 'Cancelled' && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => onEdit(b)}
                                    className="p-1 rounded-md text-[#52637A] hover:text-[#1D63B8] hover:bg-[#EEF5FC] disabled:opacity-50 cursor-pointer"
                                    aria-label={`Edit ${b.tokenNumber}`}
                                    title="Edit booking"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {b.status === 'Pending Verification' && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => onVerify(b)}
                                    className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-semibold text-[#1D63B8] bg-[#EEF5FC] hover:bg-blue-100 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
                                  >
                                    <UserCheck className="w-3 h-3 shrink-0" />
                                    <span>Verify</span>
                                  </button>
                                )}
                                {(b.status === 'Scheduled' || b.status === 'Verified') && (
                                  <button
                                    type="button"
                                    disabled={isFuture || busy}
                                    title={
                                      isFuture
                                        ? `Check-in opens on ${formatSlotDate(effDate)}`
                                        : 'Check patient in to waiting room'
                                    }
                                    onClick={() => onCheckIn(b)}
                                    className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed rounded-md cursor-pointer whitespace-nowrap"
                                  >
                                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                                    <span>{isFuture ? 'Future' : 'Check In'}</span>
                                  </button>
                                )}
                                {b.status === 'Completed' &&
                                  b.hasReleasedPrescription &&
                                  b.pharmacyStatus !== 'dispensed' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        onPharmacyUpdate(
                                          b,
                                          b.pharmacyStatus === 'processing'
                                            ? 'dispensed'
                                            : 'processing'
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-semibold text-[#095E5A] bg-[#EDF7F6] hover:bg-teal-100 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
                                    >
                                      <Pill className="w-3 h-3 shrink-0" />
                                      <span>
                                        {b.pharmacyStatus === 'processing'
                                          ? 'Dispense'
                                          : 'Pharmacy'}
                                      </span>
                                    </button>
                                  )}
                                {b.status === 'Completed' && b.pharmacyStatus === 'dispensed' && (
                                  <span className="px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800 whitespace-nowrap">
                                    Dispensed
                                  </span>
                                )}
                                {b.status !== 'Completed' && b.status !== 'Cancelled' && (
                                  <>
                                    {b.status !== 'In Consultation' && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => onAssign(b)}
                                        className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-semibold text-[#095E5A] bg-[#EDF7F6] hover:bg-teal-100 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
                                      >
                                        <UserPlus className="w-3 h-3 shrink-0" />
                                        <span>{doc ? 'Reassign' : 'Assign'}</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => onReject(b)}
                                      className="p-1 rounded-md text-[#52637A] hover:text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                                      aria-label={`Reject ${b.tokenNumber}`}
                                      title="Reject / cancel"
                                    >
                                      <Ban className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar */}
                <div className="px-4 sm:px-5 py-3.5 border-t border-[#E2E8F0] bg-[#FAFCFE] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3 text-[#52637A]">
                    <span className="tabular-nums">
                      Showing <strong className="text-[#0F1F38]">{startIdx}</strong>–
                      <strong className="text-[#0F1F38]">{endIdx}</strong> of{' '}
                      <strong className="text-[#0F1F38]">{totalItems}</strong>
                    </span>
                    <label className="inline-flex items-center gap-1.5">
                      <span className="hidden sm:inline">Rows:</span>
                      <select
                        value={pageSize}
                        onChange={(e) => setPageSize(Number(e.target.value))}
                        aria-label="Rows per page"
                        className="h-8 px-2 text-xs bg-white border border-[#CBD5E1] rounded-lg"
                      >
                        {[8, 10, 20, 50].map((sz) => (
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
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-[#0F1F38] bg-white border border-[#CBD5E1] hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Prev</span>
                    </button>
                    <span className="px-2 font-mono text-[#293E5C] tabular-nums">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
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
        </>
      ) : null}
    </div>
  );
}
