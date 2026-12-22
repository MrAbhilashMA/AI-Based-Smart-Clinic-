import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Eye,
  Globe,
  Mic,
  Pencil,
  Pill,
  Search,
  Stethoscope,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  apiClient,
  ApiAppointment,
  ReceptionOverviewResponse,
} from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { DEPARTMENTS } from '../../data/seedData';
import { formatDateShort, formatTimeShort } from '../../services/clinicStorage';
import { CLINIC_TIME_SLOTS, formatSlotDate, getTodayISO } from '../../utils/bookingSlots';
import type { BookingStatus, Department, LanguageCode } from '../../types/clinic';
import { PortalShell, PortalNavItem } from '../shared/PortalShell';
import { StatusLabel } from '../shared/StatusLabel';
import { DoctorAvatar } from '../shared/DoctorAvatar';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { KpiSkeleton, TableSkeleton } from '../shared/LoadingSkeleton';

type StatusFilter = 'All' | BookingStatus;
type ReceptionSection = 'desk' | 'doctors' | 'analytics' | 'audit';

export function ReceptionPortalView() {
  const { pushToast } = useAuth();

  const [data, setData] = useState<ReceptionOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [deptFilter, setDeptFilter] = useState<'All' | Department>('All');

  // Modals
  const [viewTarget, setViewTarget] = useState<ApiAppointment | null>(null);
  const [editTarget, setEditTarget] = useState<ApiAppointment | null>(null);
  const [assignTarget, setAssignTarget] = useState<ApiAppointment | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ApiAppointment | null>(null);
  const [rejectReason, setRejectReason] = useState('Unable to verify contact details');
  const [confirmReassign, setConfirmReassign] = useState<{
    booking: ApiAppointment;
    doctorId: string;
    verifyToo: boolean;
  } | null>(null);

  // Edit fields
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editLang, setEditLang] = useState<LanguageCode>('en');
  const [editDept, setEditDept] = useState<Department>('General Medicine');
  const [editPrefDoc, setEditPrefDoc] = useState('');

  // Assign fields
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [verifyToo, setVerifyToo] = useState(false);
  const [modalError, setModalError] = useState('');
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);

  // Walk-in registration modal
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInDept, setWalkInDept] = useState<Department>('General Medicine');
  const [walkInLang, setWalkInLang] = useState<LanguageCode>('en');
  const [walkInDate, setWalkInDate] = useState(getTodayISO());
  const [walkInSlot, setWalkInSlot] = useState<string>('Walk-in');
  const [walkInVerify, setWalkInVerify] = useState(true);
  const [walkInDocId, setWalkInDocId] = useState('');
  const [walkInSubmitting, setWalkInSubmitting] = useState(false);
  const [activeNav, setActiveNav] = useState<ReceptionSection>('desk');

  const fetchOverview = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await apiClient.getReceptionOverview();
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reception dashboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchOverview();
    const timer = window.setInterval(() => void fetchOverview(true), 10000);
    return () => window.clearInterval(timer);
  }, [fetchOverview]);

  const filteredBookings = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.bookings.filter((b) => {
      if (statusFilter !== 'All' && b.status !== statusFilter) return false;
      if (deptFilter !== 'All' && b.department !== deptFilter) return false;
      if (!q) return true;
      return (
        b.tokenNumber.toLowerCase().includes(q) ||
        b.patientName.toLowerCase().includes(q) ||
        b.phone.includes(q) ||
        b.department.toLowerCase().includes(q)
      );
    });
  }, [data, search, statusFilter, deptFilter]);

  const openEdit = (b: ApiAppointment) => {
    setEditTarget(b);
    setEditName(b.patientName);
    setEditPhone(b.phone);
    setEditLang(b.language);
    setEditDept(b.department);
    setEditPrefDoc(b.preferredDoctorId ?? '');
    setModalError('');
  };

  const openAssign = (b: ApiAppointment) => {
    if (!data) return;
    setAssignTarget(b);
    const current = b.assignedDoctorId
      ? data.doctors.find((d) => d.id === b.assignedDoctorId && d.available)
      : undefined;
    const pref = b.preferredDoctorId
      ? data.doctors.find((d) => d.id === b.preferredDoctorId && d.available)
      : undefined;
    const deptDoc = data.doctors.find((d) => d.department === b.department && d.available);
    const fallback = data.doctors.find((d) => d.available);
    setSelectedDoctorId(current?.id ?? pref?.id ?? deptDoc?.id ?? fallback?.id ?? '');
    setVerifyToo(b.status === 'Pending Verification');
    setModalError('');
  };

  const handleVerify = async (b: ApiAppointment) => {
    if (busyBookingId) return;
    setBusyBookingId(b.id);
    try {
      await apiClient.verifyBooking(b.id);
      pushToast({ type: 'success', title: `${b.tokenNumber} verified` });
      await fetchOverview(true);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Verification failed',
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleCheckIn = async (b: ApiAppointment) => {
    if (busyBookingId) return;
    setBusyBookingId(b.id);
    try {
      await apiClient.checkInBooking(b.id);
      pushToast({ type: 'success', title: `${b.tokenNumber} checked in to Waiting Room` });
      await fetchOverview(true);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Check-in failed',
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyBookingId(null);
    }
  };

  const handlePharmacyUpdate = async (
    b: ApiAppointment,
    nextStatus: 'processing' | 'dispensed'
  ) => {
    if (busyBookingId) return;
    setBusyBookingId(b.id);
    try {
      await apiClient.updatePharmacyStatus(b.id, nextStatus);
      pushToast({
        type: 'success',
        title:
          nextStatus === 'dispensed'
            ? `${b.tokenNumber} medicines dispensed`
            : `${b.tokenNumber} pharmacy processing started`,
      });
      await fetchOverview(true);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Pharmacy update failed',
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || modalSubmitting) return;
    setModalSubmitting(true);
    setModalError('');
    try {
      await apiClient.editBooking(editTarget.id, {
        patientName: editName,
        phone: editPhone,
        language: editLang,
        department: editDept,
        preferredDoctorId: editPrefDoc || null,
      });
      pushToast({ type: 'info', title: `${editTarget.tokenNumber} updated` });
      setEditTarget(null);
      await fetchOverview(true);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget || !data || modalSubmitting) return;
    const doc = data.doctors.find((d) => d.id === selectedDoctorId);
    if (!doc?.available) {
      setModalError('Select an available doctor.');
      return;
    }
    if (assignTarget.status === 'Pending Verification' && !verifyToo) {
      setModalError('Check "Verify & assign together" before adding to a doctor queue.');
      return;
    }
    if (assignTarget.assignedDoctorId && assignTarget.assignedDoctorId !== selectedDoctorId) {
      setConfirmReassign({ booking: assignTarget, doctorId: selectedDoctorId, verifyToo });
      setAssignTarget(null);
      return;
    }
    setModalSubmitting(true);
    try {
      await apiClient.assignDoctor(assignTarget.id, selectedDoctorId, verifyToo);
      pushToast({
        type: 'success',
        title: `${assignTarget.tokenNumber} assigned`,
        message: `Queued for ${doc.name}.`,
      });
      setAssignTarget(null);
      await fetchOverview(true);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Assignment failed.');
    } finally {
      setModalSubmitting(false);
    }
  };

  const openWalkIn = () => {
    setWalkInName('');
    setWalkInPhone('');
    setWalkInDept('General Medicine');
    setWalkInLang('en');
    setWalkInDate(getTodayISO());
    setWalkInSlot('Walk-in');
    setWalkInVerify(true);
    setWalkInDocId('');
    setModalError('');
    setWalkInOpen(true);
  };

  const handleWalkInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    if (walkInName.trim().length < 2) {
      setModalError('Enter a valid patient name.');
      return;
    }
    const cleanPhone = walkInPhone.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanPhone)) {
      setModalError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!walkInVerify && walkInDocId) {
      setModalError('Enable "Verify immediately" before assigning a doctor.');
      return;
    }
    if (walkInDocId && data) {
      const doc = data.doctors.find((d) => d.id === walkInDocId);
      if (!doc?.available) {
        setModalError('Selected doctor is currently unavailable.');
        return;
      }
    }
    setWalkInSubmitting(true);
    try {
      const res = await apiClient.registerWalkIn({
        patientName: walkInName.trim(),
        phone: cleanPhone,
        department: walkInDept,
        language: walkInLang,
        preferredDate: walkInDate,
        timeSlot: walkInSlot,
        verifyImmediately: walkInVerify,
        assignedDoctorId: walkInVerify && walkInDocId ? walkInDocId : null,
      });
      pushToast({
        type: 'success',
        title: `Walk-in ${res.booking.tokenNumber} registered`,
        message: res.booking.duplicateWarning
          ? `${res.booking.duplicateWarning}`
          : res.booking.assignedDoctorId
          ? 'Verified and added to the doctor queue.'
          : `Status: ${res.booking.status}`,
      });
      setWalkInOpen(false);
      await fetchOverview(true);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to register walk-in.');
    } finally {
      setWalkInSubmitting(false);
    }
  };

  const navItems: PortalNavItem[] = [
    { id: 'desk', label: 'Queue Desk', icon: Users, badge: data?.metrics.pending ?? 0 },
    { id: 'doctors', label: 'Doctor Availability', icon: Stethoscope },
    { id: 'analytics', label: 'Queue Analytics', icon: BarChart3 },
    { id: 'audit', label: 'Audit Log', icon: ClipboardList },
  ];

  const handleSelectNav = (id: string) => {
    setActiveNav(id as ReceptionSection);
    const sectionMap: Record<string, string> = {
      desk: 'rec-desk',
      doctors: 'rec-doctors',
      analytics: 'rec-analytics',
      audit: 'rec-audit',
    };
    document.getElementById(sectionMap[id])?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderSourceBadge = (source: ApiAppointment['source']) => {
    if (source === 'voice') {
      return (
        <span className="inline-flex items-center gap-1">
          <Mic className="w-3.5 h-3.5 text-[#0D7A75]" />
          Voice
        </span>
      );
    }
    if (source === 'walk-in') {
      return (
        <span className="inline-flex items-center gap-1 text-[#095E5A] font-medium">
          <UserPlus className="w-3.5 h-3.5 text-[#0D7A75]" />
          Walk-in
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1">
        <Globe className="w-3.5 h-3.5 text-[#1D63B8]" />
        Web
      </span>
    );
  };

  return (
    <PortalShell
      portal="reception"
      brandLabel="Smart Clinic"
      subtitle="Receptionist Desk · Operations & Verification"
      accentBgClass="bg-[#0F1F38]"
      accentTextClass="text-[#0F1F38]"
      onRefresh={() => void fetchOverview()}
      refreshing={refreshing}
      navItems={navItems}
      activeNavId={activeNav}
      onSelectNav={handleSelectNav}
    >
      <div className="space-y-6 animate-subtle-enter">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0F1F38] tracking-tight">
              Verification & Assignment Console
            </h1>
            <p className="mt-1 text-sm text-[#52637A]">
              Synchronized with Patient and Doctor portals via server-side RBAC endpoints.
            </p>
          </div>
          <button
            type="button"
            onClick={openWalkIn}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>Register Walk-In</span>
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900">
            {error}
          </div>
        )}

        {loading || !data ? (
          <div className="space-y-5">
            <KpiSkeleton count={6} />
            <TableSkeleton rows={5} />
          </div>
        ) : (
          <>
            {/* KPIs */}
            <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {[
                { label: 'Total Tokens', val: data.metrics.total, color: 'text-[#0F1F38]' },
                { label: 'Pending Check', val: data.metrics.pending, color: 'text-amber-700' },
                { label: 'Verified Active', val: data.metrics.verified, color: 'text-[#1D63B8]' },
                { label: 'Waiting / Called', val: data.metrics.waiting, color: 'text-[#0D7A75]' },
                { label: 'Duplicate Alerts', val: data.metrics.duplicates, color: data.metrics.duplicates > 0 ? 'text-red-700' : 'text-[#52637A]' },
                { label: 'Open Doctors', val: `${data.metrics.availableDoctors}/${data.doctors.length}`, color: 'text-emerald-700' },
              ].map((k) => (
                <div key={k.label} className="bg-white border border-[#E2E8F0] rounded-xl p-4">
                  <p className="text-xs text-[#52637A]">{k.label}</p>
                  <p className={`mt-1 font-mono text-2xl font-bold tabular-nums ${k.color}`}>
                    {k.val}
                  </p>
                </div>
              ))}
            </section>

            {/* Bookings Table */}
            <section id="rec-desk" className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden scroll-mt-20">
              <div className="p-5 border-b border-[#E2E8F0] space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <h2 className="font-display font-semibold text-base text-[#0F1F38]">
                    Incoming & Active Bookings
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search token, name, phone…"
                        className="h-9 pl-9 pr-3 text-sm bg-[#F5F7FA] border border-[#E2E8F0] rounded-lg focus:bg-white focus:border-[#0F1F38] focus:outline-none"
                      />
                    </div>
                    <select
                      value={deptFilter}
                      onChange={(e) => setDeptFilter(e.target.value as 'All' | Department)}
                      className="h-9 px-3 text-xs font-medium bg-white border border-[#E2E8F0] rounded-lg"
                    >
                      <option value="All">All Departments</option>
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg overflow-x-auto">
                  {(
                    [
                      'All',
                      'Pending Verification',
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
                      className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                        statusFilter === s ? 'bg-white text-[#0F1F38] shadow-sm' : 'text-[#52637A]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {filteredBookings.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#52637A]">
                  No bookings match the selected filters.
                </div>
              ) : (
                <>
                  {/* Mobile Card List */}
                  <div className="md:hidden divide-y divide-[#E2E8F0]">
                    {filteredBookings.map((b) => {
                      const doc = b.assignedDoctorId
                        ? data.doctors.find((d) => d.id === b.assignedDoctorId)
                        : undefined;
                      return (
                        <div key={b.id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="font-mono text-sm font-bold text-[#0F1F38]">
                                {b.tokenNumber}
                              </span>
                              <p className="text-sm font-semibold text-[#0F1F38]">
                                {b.patientName}
                              </p>
                              <p className="font-mono text-xs text-[#64748B] tabular-nums">
                                {b.phone} · {b.department}
                              </p>
                            </div>
                            <StatusLabel status={b.status} compact />
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#52637A]">
                            {renderSourceBadge(b.source)}
                            <span className="tabular-nums">{formatTimeShort(b.createdAt)}</span>
                            {b.timeSlot && <span className="text-[#0D7A75] font-medium">{b.timeSlot}</span>}
                            <span>{doc ? doc.name : 'Unassigned'}</span>
                          </div>
                          {b.duplicateWarning && (
                            <p className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                              <AlertTriangle className="w-3 h-3" />
                              <span>{b.duplicateWarning}</span>
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setViewTarget(b)}
                              className="px-3 py-1.5 text-xs font-medium bg-[#F5F7FA] border border-[#E2E8F0] rounded-lg cursor-pointer"
                            >
                              View
                            </button>
                            {b.status === 'Pending Verification' && (
                              <button
                                type="button"
                                onClick={() => void handleVerify(b)}
                                className="px-3 py-1.5 text-xs font-medium text-[#1D63B8] bg-[#EEF5FC] rounded-lg cursor-pointer"
                              >
                                Verify
                              </button>
                            )}
                            {b.status === 'Verified' && (
                              <button
                                type="button"
                                onClick={() => void handleCheckIn(b)}
                                className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 rounded-lg cursor-pointer"
                              >
                                Check In
                              </button>
                            )}
                            {b.status === 'Completed' && b.hasReleasedPrescription && b.pharmacyStatus !== 'dispensed' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handlePharmacyUpdate(
                                    b,
                                    b.pharmacyStatus === 'processing' ? 'dispensed' : 'processing'
                                  )
                                }
                                className="px-3 py-1.5 text-xs font-medium text-[#095E5A] bg-[#EDF7F6] rounded-lg cursor-pointer"
                              >
                                {b.pharmacyStatus === 'processing' ? 'Mark Dispensed' : 'Start Pharmacy'}
                              </button>
                            )}
                            {b.status !== 'Completed' && b.status !== 'Cancelled' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openAssign(b)}
                                  className="px-3 py-1.5 text-xs font-medium text-[#095E5A] bg-[#EDF7F6] rounded-lg cursor-pointer"
                                >
                                  {doc ? 'Reassign' : 'Assign'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEdit(b)}
                                  className="px-3 py-1.5 text-xs font-medium text-[#293E5C] bg-[#F5F7FA] rounded-lg cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRejectTarget(b)}
                                  className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 rounded-lg cursor-pointer"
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

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs text-[#52637A]">
                        <tr>
                          <th className="py-3 px-4 font-medium">Token</th>
                          <th className="py-3 px-4 font-medium">Patient</th>
                          <th className="py-3 px-4 font-medium">Department</th>
                          <th className="py-3 px-4 font-medium">Source</th>
                          <th className="py-3 px-4 font-medium">Time / Slot</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium">Doctor</th>
                          <th className="py-3 px-4 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {filteredBookings.map((b) => {
                          const doc = b.assignedDoctorId
                            ? data.doctors.find((d) => d.id === b.assignedDoctorId)
                            : undefined;
                          return (
                            <tr key={b.id} className="hover:bg-[#F8FAFC]">
                              <td className="py-3 px-4 font-mono font-semibold tabular-nums whitespace-nowrap">
                                {b.tokenNumber}
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-medium text-[#0F1F38] whitespace-nowrap">
                                  {b.patientName}
                                </p>
                                <p className="font-mono text-xs text-[#64748B] tabular-nums">
                                  {b.phone}
                                </p>
                                {b.duplicateWarning && (
                                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                                    <AlertTriangle className="w-3 h-3" />
                                    <span>{b.duplicateWarning}</span>
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">{b.department}</td>
                              <td className="py-3 px-4 whitespace-nowrap text-xs text-[#52637A]">
                                {renderSourceBadge(b.source)}
                              </td>
                              <td className="py-3 px-4 text-xs text-[#52637A] tabular-nums whitespace-nowrap">
                                <p>{formatTimeShort(b.createdAt)}</p>
                                {b.timeSlot && (
                                  <p className="text-[11px] text-[#0D7A75] font-medium">
                                    {b.timeSlot}
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <StatusLabel status={b.status} compact />
                              </td>
                              <td className="py-3 px-4 text-xs whitespace-nowrap">
                                {doc ? (
                                  <span className="font-medium text-[#0F1F38]">{doc.name}</span>
                                ) : (
                                  <span className="text-[#94A3B8]">Unassigned</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setViewTarget(b)}
                                    className="p-1.5 rounded-md text-[#52637A] hover:bg-slate-100 cursor-pointer"
                                    aria-label={`View ${b.tokenNumber}`}
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                  {b.status !== 'Completed' && b.status !== 'Cancelled' && (
                                    <button
                                      type="button"
                                      onClick={() => openEdit(b)}
                                      className="p-1.5 rounded-md text-[#52637A] hover:text-[#1D63B8] hover:bg-[#EEF5FC] cursor-pointer"
                                      aria-label={`Edit ${b.tokenNumber}`}
                                    >
                                      <Pencil className="w-4 h-4" />
                                    </button>
                                  )}
                                  {b.status === 'Pending Verification' && (
                                    <button
                                      type="button"
                                      onClick={() => void handleVerify(b)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1D63B8] bg-[#EEF5FC] hover:bg-blue-100 rounded-md cursor-pointer"
                                    >
                                      <UserCheck className="w-3.5 h-3.5" />
                                      <span>Verify</span>
                                    </button>
                                  )}
                                  {b.status === 'Verified' && (
                                    <button
                                      type="button"
                                      onClick={() => void handleCheckIn(b)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Check In</span>
                                    </button>
                                  )}
                                  {b.status === 'Completed' && b.hasReleasedPrescription && b.pharmacyStatus !== 'dispensed' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handlePharmacyUpdate(
                                          b,
                                          b.pharmacyStatus === 'processing' ? 'dispensed' : 'processing'
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#095E5A] bg-[#EDF7F6] hover:bg-teal-100 rounded-md cursor-pointer"
                                    >
                                      <Pill className="w-3.5 h-3.5" />
                                      <span>{b.pharmacyStatus === 'processing' ? 'Dispensed' : 'Pharmacy'}</span>
                                    </button>
                                  )}
                                  {b.status === 'Completed' && b.pharmacyStatus === 'dispensed' && (
                                    <span className="px-2 py-1 text-[11px] font-semibold text-emerald-800">
                                      Dispensed
                                    </span>
                                  )}
                                  {b.status !== 'Completed' && b.status !== 'Cancelled' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => openAssign(b)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#095E5A] bg-[#EDF7F6] hover:bg-teal-100 rounded-md cursor-pointer"
                                      >
                                        <UserPlus className="w-3.5 h-3.5" />
                                        <span>{doc ? 'Reassign' : 'Assign'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setRejectTarget(b)}
                                        className="p-1.5 rounded-md text-[#52637A] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                        aria-label={`Reject ${b.tokenNumber}`}
                                      >
                                        <Ban className="w-4 h-4" />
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
                </>
              )}
            </section>

            {/* Availability + Chart + Audit Log */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-6">
                <section id="rec-doctors" className="bg-white border border-[#E2E8F0] rounded-2xl p-6 scroll-mt-20">
                  <h2 className="font-display font-semibold text-base text-[#0F1F38] mb-4">
                    Doctor Availability & Queues
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {data.doctors.map((doc) => (
                      <div key={doc.id} className="border border-[#E2E8F0] rounded-lg p-4 space-y-3 bg-[#FAFCFE]">
                        <div className="flex items-center gap-3">
                          <DoctorAvatar doctor={doc} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0F1F38] truncate">{doc.name}</p>
                            <p className="text-xs text-[#52637A]">{doc.department} · {doc.room}</p>
                          </div>
                        </div>
                        <div className="flex justify-between text-xs text-[#52637A] border-t border-[#E2E8F0] pt-2 tabular-nums">
                          <span>Active: <strong className="text-[#0F1F38]">{doc.activeCount}</strong></span>
                          <span>Waiting: <strong className="text-[#0D7A75]">{doc.waitingCount}</strong></span>
                          <span>Done: <strong className="text-[#0F1F38]">{doc.completedCount}</strong></span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void apiClient
                              .toggleDoctorAvailability(doc.id, !doc.available)
                              .then(() => {
                                pushToast({
                                  type: doc.available ? 'warning' : 'success',
                                  title: `${doc.name} marked ${doc.available ? 'Unavailable' : 'Available'}`,
                                });
                                return fetchOverview(true);
                              })
                              .catch((err) =>
                                pushToast({
                                  type: 'error',
                                  title: 'Update failed',
                                  message: err instanceof Error ? err.message : undefined,
                                })
                              );
                          }}
                          className={`w-full py-1.5 text-xs font-medium rounded-md border cursor-pointer ${
                            doc.available
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-300 bg-white text-[#52637A]'
                          }`}
                        >
                          {doc.available ? 'Available (Click to Pause)' : 'Unavailable (Click to Enable)'}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>

                <section id="rec-analytics" className="bg-white border border-[#E2E8F0] rounded-2xl p-6 scroll-mt-20">
                  <h2 className="font-display font-semibold text-base text-[#0F1F38] mb-3">
                    Active Queue Load by Doctor
                  </h2>
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.doctors.map((d) => ({
                          name: d.name.replace('Dr. ', ''),
                          active: d.activeCount,
                          completed: d.completedCount,
                        }))}
                        margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#52637A' }} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#52637A' }} tickLine={false} />
                        <Tooltip />
                        <Bar dataKey="active" name="Active Queue" fill="#0F1F38" radius={[4, 4, 0, 0]} maxBarSize={36} />
                        <Bar dataKey="completed" name="Completed" fill="#0D7A75" radius={[4, 4, 0, 0]} maxBarSize={36} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>

              <section id="rec-audit" className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6 scroll-mt-20">
                <h2 className="font-display font-semibold text-base text-[#0F1F38]">
                  Server Audit Log
                </h2>
                <p className="text-xs text-[#52637A] mt-0.5 mb-4">
                  Tracks who performed each action and when.
                </p>
                <ol className="divide-y divide-[#E2E8F0] max-h-[520px] overflow-y-auto pr-1">
                  {data.auditLogs.map((log) => (
                    <li key={log.id} className="py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0F1F38]">
                          {log.action}
                          {log.tokenNumber && (
                            <span className="ml-1.5 font-mono text-[#0D7A75]">{log.tokenNumber}</span>
                          )}
                        </span>
                        <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
                          {formatTimeShort(log.timestamp)}
                        </span>
                      </div>
                      <p className="text-xs text-[#52637A] mt-1">{log.detail}</p>
                      <p className="text-[11px] text-[#94A3B8] mt-0.5">
                        {log.actorName} ({log.actorRole})
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          </>
        )}
      </div>

      {/* View Details Modal */}
      {viewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#091324]/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewTarget(null)}
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-start">
              <div>
                <p className="font-mono text-sm font-bold text-[#0D7A75]">{viewTarget.tokenNumber}</p>
                <h3 className="text-lg font-semibold text-[#0F1F38]">{viewTarget.patientName}</h3>
              </div>
              <button type="button" onClick={() => setViewTarget(null)} className="p-1.5 hover:bg-slate-100 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <StatusLabel status={viewTarget.status} />
            <dl className="divide-y divide-[#E2E8F0] text-sm">
              <div className="py-2 flex justify-between"><dt className="text-[#52637A]">Phone</dt><dd className="font-mono">{viewTarget.phone}</dd></div>
              <div className="py-2 flex justify-between"><dt className="text-[#52637A]">Department</dt><dd>{viewTarget.department}</dd></div>
              <div className="py-2 flex justify-between"><dt className="text-[#52637A]">Source</dt><dd className="capitalize">{viewTarget.source}</dd></div>
              <div className="py-2 flex justify-between"><dt className="text-[#52637A]">Booked</dt><dd>{formatDateShort(viewTarget.createdAt)} · {formatTimeShort(viewTarget.createdAt)}</dd></div>
              {(viewTarget.preferredDate || viewTarget.timeSlot) && (
                <div className="py-2 flex justify-between">
                  <dt className="text-[#52637A]">Slot</dt>
                  <dd className="text-[#0D7A75] font-medium">
                    {viewTarget.preferredDate ? formatSlotDate(viewTarget.preferredDate) : 'Today'}
                    {viewTarget.timeSlot ? ` · ${viewTarget.timeSlot}` : ''}
                  </dd>
                </div>
              )}
              {viewTarget.verifiedByName && (
                <div className="py-2 flex justify-between"><dt className="text-[#52637A]">Verified By</dt><dd>{viewTarget.verifiedByName}</dd></div>
              )}
              {viewTarget.duplicateWarning && (
                <div className="py-2 text-xs text-amber-800">{viewTarget.duplicateWarning}</div>
              )}
            </dl>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#091324]/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditTarget(null)}
        >
          <form onSubmit={(e) => void handleSaveEdit(e)} onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-4">
            <h3 className="text-lg font-semibold text-[#0F1F38]">Edit {editTarget.tokenNumber}</h3>
            {modalError && <p className="text-xs text-red-800 bg-red-50 p-2 rounded">{modalError}</p>}
            <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg" placeholder="Patient Name" />
            <input type="tel" maxLength={10} value={editPhone} onChange={(e) => setEditPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} className="w-full h-10 px-3 text-sm font-mono border border-[#CBD5E1] rounded-lg" placeholder="Phone" />
            <div className="grid grid-cols-2 gap-3">
              <select value={editLang} onChange={(e) => setEditLang(e.target.value as LanguageCode)} className="h-10 px-2.5 text-sm border border-[#CBD5E1] rounded-lg">
                <option value="en">English</option>
                <option value="kn">Kannada</option>
                <option value="hi">Hindi</option>
              </select>
              <select
                value={editDept}
                onChange={(e) => {
                  setEditDept(e.target.value as Department);
                  setEditPrefDoc('');
                }}
                className="h-10 px-2.5 text-sm border border-[#CBD5E1] rounded-lg"
              >
                {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditTarget(null)} className="px-4 py-2 text-sm border border-[#E2E8F0] rounded-lg cursor-pointer">Cancel</button>
              <button type="submit" disabled={modalSubmitting} className="px-4 py-2 text-sm font-medium text-white bg-[#0F1F38] disabled:opacity-60 rounded-lg cursor-pointer">{modalSubmitting ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Modal */}
      {assignTarget && data && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#091324]/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setAssignTarget(null)}
        >
          <form onSubmit={(e) => void handleAssignSubmit(e)} onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-4">
            <h3 className="text-lg font-semibold text-[#0F1F38]">
              {assignTarget.assignedDoctorId ? 'Reassign Doctor' : 'Assign Doctor'} ({assignTarget.tokenNumber})
            </h3>
            {modalError && <p className="text-xs text-red-800 bg-red-50 p-2 rounded">{modalError}</p>}
            <div className="space-y-2">
              {data.doctors.map((doc) => (
                <label
                  key={doc.id}
                  className={`flex items-center justify-between p-3 rounded-lg border ${
                    !doc.available
                      ? 'opacity-50 cursor-not-allowed bg-slate-50 border-[#E2E8F0]'
                      : selectedDoctorId === doc.id
                      ? 'border-[#0D7A75] bg-[#EDF7F6] cursor-pointer'
                      : 'border-[#E2E8F0] cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="doc-assign"
                      disabled={!doc.available}
                      checked={selectedDoctorId === doc.id}
                      onChange={() => {
                        setSelectedDoctorId(doc.id);
                        setModalError('');
                      }}
                    />
                    <div>
                      <p className="text-sm font-medium">{doc.name}</p>
                      <p className="text-xs text-[#52637A]">{doc.department} · {doc.room}</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono">
                    {doc.available ? `${doc.activeCount} active` : 'Unavailable'}
                  </span>
                </label>
              ))}
            </div>
            {assignTarget.status === 'Pending Verification' && (
              <label className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 cursor-pointer">
                <input type="checkbox" checked={verifyToo} onChange={(e) => setVerifyToo(e.target.checked)} className="mt-0.5" />
                <span>Verify & assign together before adding to active doctor queue.</span>
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAssignTarget(null)} className="px-4 py-2 text-sm border border-[#E2E8F0] rounded-lg cursor-pointer">Cancel</button>
              <button type="submit" disabled={modalSubmitting} className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0D7A75] disabled:opacity-60 rounded-lg cursor-pointer">
                <CheckCircle2 className="w-4 h-4" />
                <span>{modalSubmitting ? 'Saving…' : 'Confirm'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        title={`Reject token ${rejectTarget?.tokenNumber}?`}
        description="Cancels the booking and blocks it from entering any doctor queue."
        confirmLabel="Reject Booking"
        tone="danger"
        onConfirm={() => {
          if (!rejectTarget) return;
          const id = rejectTarget.id;
          setRejectTarget(null);
          void apiClient
            .rejectBooking(id, rejectReason)
            .then(() => {
              pushToast({ type: 'warning', title: 'Booking rejected' });
              return fetchOverview(true);
            })
            .catch((err) =>
              pushToast({ type: 'error', title: 'Reject failed', message: err instanceof Error ? err.message : undefined })
            );
        }}
        onCancel={() => setRejectTarget(null)}
      >
        <input
          type="text"
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg"
          placeholder="Rejection reason"
        />
      </ConfirmDialog>

      {/* Walk-In Registration Modal */}
      {walkInOpen && data && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#091324]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setWalkInOpen(false)}
        >
          <form
            onSubmit={(e) => void handleWalkInSubmit(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-2xl border border-[#E2E8F0] shadow-xl p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display font-bold text-lg text-[#0F1F38]">
                  Register Walk-In Patient
                </h3>
                <p className="text-xs text-[#52637A] mt-0.5">
                  Creates a clinic token linked to the patient’s mobile number.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWalkInOpen(false)}
                className="p-1.5 hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <p className="text-xs text-red-900 bg-red-50 border border-red-200 p-2.5 rounded-lg">
                {modalError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="wi-name" className="block text-xs font-semibold text-[#0F1F38] mb-1">
                  Patient Name
                </label>
                <input
                  id="wi-name"
                  type="text"
                  required
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  placeholder="Full name"
                  className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="wi-phone" className="block text-xs font-semibold text-[#0F1F38] mb-1">
                  Mobile Number
                </label>
                <input
                  id="wi-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={walkInPhone}
                  onChange={(e) => setWalkInPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-digit mobile"
                  className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="wi-dept" className="block text-xs font-semibold text-[#0F1F38] mb-1">
                  Department
                </label>
                <select
                  id="wi-dept"
                  value={walkInDept}
                  onChange={(e) => setWalkInDept(e.target.value as Department)}
                  className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="wi-lang" className="block text-xs font-semibold text-[#0F1F38] mb-1">
                  Language
                </label>
                <select
                  id="wi-lang"
                  value={walkInLang}
                  onChange={(e) => setWalkInLang(e.target.value as LanguageCode)}
                  className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                >
                  <option value="en">English</option>
                  <option value="kn">Kannada</option>
                  <option value="hi">Hindi</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="wi-date" className="block text-xs font-semibold text-[#0F1F38] mb-1">
                  Date
                </label>
                <input
                  id="wi-date"
                  type="date"
                  value={walkInDate}
                  onChange={(e) => setWalkInDate(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="wi-slot" className="block text-xs font-semibold text-[#0F1F38] mb-1">
                  Time Slot
                </label>
                <select
                  id="wi-slot"
                  value={walkInSlot}
                  onChange={(e) => setWalkInSlot(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                >
                  <option value="Walk-in">Walk-in (Next available)</option>
                  {CLINIC_TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#EDF7F6] border border-[#CDE8E6] text-xs text-[#095E5A] cursor-pointer">
              <input
                type="checkbox"
                checked={walkInVerify}
                onChange={(e) => {
                  setWalkInVerify(e.target.checked);
                  if (!e.target.checked) setWalkInDocId('');
                }}
                className="mt-0.5 accent-[#0D7A75]"
              />
              <span>
                <strong>Verify immediately</strong> at the front desk so this walk-in can be
                assigned directly to an available doctor.
              </span>
            </label>

            {walkInVerify && (
              <div>
                <label htmlFor="wi-doc" className="block text-xs font-semibold text-[#0F1F38] mb-1">
                  Assign Available Doctor (optional)
                </label>
                <select
                  id="wi-doc"
                  value={walkInDocId}
                  onChange={(e) => setWalkInDocId(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                >
                  <option value="">Leave verified & unassigned for now</option>
                  {data.doctors.map((doc) => (
                    <option key={doc.id} value={doc.id} disabled={!doc.available}>
                      {doc.name} · {doc.department} ({doc.available ? `${doc.activeCount} active` : 'Unavailable'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setWalkInOpen(false)}
                className="px-4 py-2 text-sm border border-[#E2E8F0] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={walkInSubmitting}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] disabled:opacity-60 rounded-xl cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>{walkInSubmitting ? 'Registering…' : 'Create Walk-In Token'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmReassign)}
        title="Confirm reassignment?"
        description="Move this verified patient to the newly selected doctor's queue immediately?"
        confirmLabel="Reassign"
        onConfirm={() => {
          if (!confirmReassign) return;
          const payload = confirmReassign;
          setConfirmReassign(null);
          void apiClient
            .assignDoctor(payload.booking.id, payload.doctorId, payload.verifyToo)
            .then(() => {
              pushToast({ type: 'success', title: 'Doctor reassigned' });
              return fetchOverview(true);
            })
            .catch((err) =>
              pushToast({ type: 'error', title: 'Reassign failed', message: err instanceof Error ? err.message : undefined })
            );
        }}
        onCancel={() => setConfirmReassign(null)}
      />
    </PortalShell>
  );
}
