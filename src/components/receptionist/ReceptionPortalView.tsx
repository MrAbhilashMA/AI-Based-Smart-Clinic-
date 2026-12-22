import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Stethoscope,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  apiClient,
  type ApiAppointment,
  type ReceptionDoctorStat,
  type ReceptionOverviewResponse,
} from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { DEPARTMENTS } from '../../data/seedData';
import { formatDateShort, formatTimeShort } from '../../services/clinicStorage';
import { CLINIC_TIME_SLOTS, formatSlotDate, getTodayISO } from '../../utils/bookingSlots';
import type { Department, LanguageCode } from '../../types/clinic';
import { PortalShell, type PortalNavItem } from '../shared/PortalShell';
import { StatusLabel } from '../shared/StatusLabel';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import {
  getBookingEffectiveDate,
  ReceptionQueuePage,
} from './ReceptionQueuePage';
import { ReceptionDoctorsPage } from './ReceptionDoctorsPage';
import { ReceptionAnalyticsPage } from './ReceptionAnalyticsPage';
import { ReceptionAuditPage } from './ReceptionAuditPage';

export type ReceptionSection = 'queue' | 'doctors' | 'analytics' | 'audit';

export interface ReceptionPortalViewProps {
  section: ReceptionSection;
}

export function ReceptionPortalView({ section }: ReceptionPortalViewProps) {
  const { pushToast } = useAuth();

  const [data, setData] = useState<ReceptionOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Incremented after mutations or manual refresh on Analytics / Audit so those pages re-fetch on demand (no 10s polling)
  const [analyticsRefreshSignal, setAnalyticsRefreshSignal] = useState(0);
  const [auditRefreshSignal, setAuditRefreshSignal] = useState(0);

  // Modals (shared cleanly across Queue Desk)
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
  const [editDate, setEditDate] = useState('');
  const [editSlot, setEditSlot] = useState('');

  // Assign fields
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [verifyToo, setVerifyToo] = useState(false);
  const [modalError, setModalError] = useState('');
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [busyDoctorId, setBusyDoctorId] = useState<string | null>(null);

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

  const fetchOverview = useCallback(
    async (opts?: { silent?: boolean; signal?: AbortSignal }) => {
      const silent = Boolean(opts?.silent);
      if (!silent) setRefreshing(true);
      try {
        // Skip auditLogs payload during overview fetch; Audit Log page uses dedicated server-paginated endpoint
        const res = await apiClient.getReceptionOverview({
          includeAudit: false,
          signal: opts?.signal,
        });
        setData(res);
        setError(null);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load reception dashboard.');
      } finally {
        if (!opts?.signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    []
  );

  // Initial load once so sidebar pending badge & shared state are always ready
  useEffect(() => {
    const controller = new AbortController();
    void fetchOverview({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchOverview]);

  // Performance rule: poll overview every 10s ONLY on Queue Desk or Doctor Availability, and pause when tab is hidden.
  // Analytics and Audit Log do NOT poll in the background.
  const shouldPollOverview = section === 'queue' || section === 'doctors';
  useEffect(() => {
    if (!shouldPollOverview) return;
    let activeController: AbortController | null = null;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      activeController?.abort();
      activeController = new AbortController();
      void fetchOverview({ silent: true, signal: activeController.signal });
    }, 10000);
    return () => {
      window.clearInterval(timer);
      activeController?.abort();
    };
  }, [shouldPollOverview, fetchOverview]);

  const handleHeaderRefresh = () => {
    if (section === 'analytics') {
      setAnalyticsRefreshSignal((n) => n + 1);
      return;
    }
    if (section === 'audit') {
      setAuditRefreshSignal((n) => n + 1);
      return;
    }
    void fetchOverview();
  };

  const notifyAfterMutation = async () => {
    await fetchOverview({ silent: true });
    setAnalyticsRefreshSignal((n) => n + 1);
    setAuditRefreshSignal((n) => n + 1);
  };

  const openEdit = (b: ApiAppointment) => {
    setEditTarget(b);
    setEditName(b.patientName);
    setEditPhone(b.phone);
    setEditLang(b.language);
    setEditDept(b.department);
    setEditPrefDoc(b.preferredDoctorId ?? '');
    setEditDate(getBookingEffectiveDate(b));
    setEditSlot(b.timeSlot ?? '');
    setModalError('');
  };

  const openAssign = (b: ApiAppointment) => {
    if (!data) return;
    setAssignTarget(b);
    const isEligible = (d: ReceptionDoctorStat) =>
      d.available && d.department === b.department;
    const current = b.assignedDoctorId
      ? data.doctors.find((d) => d.id === b.assignedDoctorId && isEligible(d))
      : undefined;
    const pref = b.preferredDoctorId
      ? data.doctors.find((d) => d.id === b.preferredDoctorId && isEligible(d))
      : undefined;
    const deptDoc = data.doctors.find((d) => isEligible(d));
    setSelectedDoctorId(current?.id ?? pref?.id ?? deptDoc?.id ?? '');
    setVerifyToo(b.status === 'Pending Verification');
    setModalError('');
  };

  const handleVerify = async (b: ApiAppointment) => {
    if (busyBookingId) return;
    setBusyBookingId(b.id);
    try {
      await apiClient.verifyBooking(b.id);
      const effDate = getBookingEffectiveDate(b);
      const todayIso = getTodayISO();
      pushToast({
        type: 'success',
        title: `${b.tokenNumber} verified & Scheduled`,
        message:
          effDate > todayIso
            ? `Scheduled for ${formatSlotDate(effDate)}. Check in on visit date.`
            : 'Ready for front-desk check-in when patient arrives.',
      });
      await notifyAfterMutation();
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
      await notifyAfterMutation();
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
      await notifyAfterMutation();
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

  const handleToggleDoctorAvailability = async (
    doc: ReceptionDoctorStat,
    nextAvailable: boolean
  ) => {
    if (busyDoctorId) return;
    setBusyDoctorId(doc.id);
    try {
      await apiClient.toggleDoctorAvailability(doc.id, nextAvailable);
      pushToast({
        type: nextAvailable ? 'success' : 'warning',
        title: `${doc.name} marked ${nextAvailable ? 'Available' : 'Unavailable'}`,
      });
      await notifyAfterMutation();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Availability update failed',
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyDoctorId(null);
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
        preferredDate: editDate || undefined,
        timeSlot: editSlot || undefined,
      });
      pushToast({ type: 'info', title: `${editTarget.tokenNumber} updated` });
      setEditTarget(null);
      await notifyAfterMutation();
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
    if (doc.department !== assignTarget.department) {
      setModalError(`${doc.name} (${doc.department}) does not match ${assignTarget.department}.`);
      return;
    }
    if (assignTarget.status === 'Pending Verification' && !verifyToo) {
      setModalError('Check "Verify & assign together" before assigning a doctor.');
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
        message: `Assigned to ${doc.name}.`,
      });
      setAssignTarget(null);
      await notifyAfterMutation();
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
      if (doc.department !== walkInDept) {
        setModalError('Selected doctor must belong to the selected department.');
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
          ? `Status: ${res.booking.status}`
          : `Status: ${res.booking.status}`,
      });
      setWalkInOpen(false);
      await notifyAfterMutation();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to register walk-in.');
    } finally {
      setWalkInSubmitting(false);
    }
  };

  const navItems: PortalNavItem[] = [
    {
      id: 'queue',
      label: 'Queue Desk',
      icon: Users,
      badge: data?.metrics.pending ?? 0,
      to: '/reception/queue',
    },
    {
      id: 'doctors',
      label: 'Doctor Availability',
      icon: Stethoscope,
      to: '/reception/doctors',
    },
    {
      id: 'analytics',
      label: 'Queue Analytics',
      icon: BarChart3,
      to: '/reception/analytics',
    },
    {
      id: 'audit',
      label: 'Audit Log',
      icon: ClipboardList,
      to: '/reception/audit',
    },
  ];

  const subtitleBySection: Record<ReceptionSection, string> = {
    queue: 'Receptionist Desk · Queue & Verification',
    doctors: 'Receptionist Desk · Doctor Availability',
    analytics: 'Receptionist Desk · Queue Analytics',
    audit: 'Receptionist Desk · Server Audit Log',
  };

  return (
    <PortalShell
      portal="reception"
      brandLabel="Smart Clinic"
      subtitle={subtitleBySection[section]}
      accentBgClass="bg-[#0F1F38]"
      accentTextClass="text-[#0F1F38]"
      onRefresh={handleHeaderRefresh}
      refreshing={refreshing}
      navItems={navItems}
      activeNavId={section}
    >
      {section === 'queue' && (
        <ReceptionQueuePage
          data={data}
          loading={loading}
          error={error}
          busyBookingId={busyBookingId}
          onRetry={() => void fetchOverview()}
          onOpenWalkIn={openWalkIn}
          onView={(b) => setViewTarget(b)}
          onEdit={openEdit}
          onVerify={(b) => void handleVerify(b)}
          onCheckIn={(b) => void handleCheckIn(b)}
          onAssign={openAssign}
          onReject={(b) => setRejectTarget(b)}
          onPharmacyUpdate={(b, next) => void handlePharmacyUpdate(b, next)}
        />
      )}

      {section === 'doctors' && (
        <ReceptionDoctorsPage
          data={data}
          loading={loading}
          error={error}
          busyDoctorId={busyDoctorId}
          onRetry={() => void fetchOverview()}
          onToggleAvailability={handleToggleDoctorAvailability}
        />
      )}

      {section === 'analytics' && (
        <ReceptionAnalyticsPage refreshSignal={analyticsRefreshSignal} />
      )}

      {section === 'audit' && (
        <ReceptionAuditPage refreshSignal={auditRefreshSignal} />
      )}

      {/* View Details Modal */}
      {viewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#091324]/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-start">
              <div>
                <p className="font-mono text-sm font-bold text-[#0D7A75]">
                  {viewTarget.tokenNumber}
                </p>
                <h3 className="text-lg font-semibold text-[#0F1F38]">
                  {viewTarget.patientName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewTarget(null)}
                aria-label="Close booking details"
                className="p-1.5 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <StatusLabel status={viewTarget.status} />
            <dl className="divide-y divide-[#E2E8F0] text-sm">
              <div className="py-2 flex justify-between">
                <dt className="text-[#52637A]">Phone</dt>
                <dd className="font-mono">{viewTarget.phone}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-[#52637A]">Department</dt>
                <dd>{viewTarget.department}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-[#52637A]">Source</dt>
                <dd className="capitalize">{viewTarget.source}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-[#52637A]">Booked</dt>
                <dd>
                  {formatDateShort(viewTarget.createdAt)} · {formatTimeShort(viewTarget.createdAt)}
                </dd>
              </div>
              {(viewTarget.preferredDate || viewTarget.timeSlot) && (
                <div className="py-2 flex justify-between">
                  <dt className="text-[#52637A]">Appointment</dt>
                  <dd className="text-[#0D7A75] font-medium">
                    {viewTarget.preferredDate ? formatSlotDate(viewTarget.preferredDate) : 'Today'}
                    {viewTarget.timeSlot ? ` · ${viewTarget.timeSlot}` : ''}
                  </dd>
                </div>
              )}
              {viewTarget.verifiedByName && (
                <div className="py-2 flex justify-between">
                  <dt className="text-[#52637A]">Verified By</dt>
                  <dd>{viewTarget.verifiedByName}</dd>
                </div>
              )}
              {viewTarget.duplicateWarning && (
                <div className="py-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 mt-2">
                  {viewTarget.duplicateWarning}
                </div>
              )}
            </dl>
            {viewTarget.assignmentHistory && viewTarget.assignmentHistory.length > 0 && (
              <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
                <p className="text-xs font-semibold text-[#0F1F38]">Assignment History</p>
                <ol className="space-y-1.5 text-xs">
                  {viewTarget.assignmentHistory.map((h) => (
                    <li
                      key={h.id}
                      className="p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]"
                    >
                      <p className="font-medium text-[#0F1F38]">
                        {h.action === 'reassigned'
                          ? `${h.previousDoctorName ?? 'Previous doctor'} → ${h.doctorName}`
                          : `Assigned to ${h.doctorName}`}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        by {h.assignedByName} · {formatDateShort(h.assignedAt)}{' '}
                        {formatTimeShort(h.assignedAt)}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            )}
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
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-4"
          >
            <h3 className="text-lg font-semibold text-[#0F1F38]">
              Edit {editTarget.tokenNumber}
            </h3>
            {modalError && (
              <p className="text-xs text-red-800 bg-red-50 p-2 rounded">{modalError}</p>
            )}
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg"
              placeholder="Patient Name"
            />
            <input
              type="tel"
              maxLength={10}
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              className="w-full h-10 px-3 text-sm font-mono border border-[#CBD5E1] rounded-lg"
              placeholder="Phone"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={editLang}
                onChange={(e) => setEditLang(e.target.value as LanguageCode)}
                className="h-10 px-2.5 text-sm border border-[#CBD5E1] rounded-lg"
              >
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
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                aria-label="Edit appointment date"
                className="h-10 px-2.5 text-sm font-mono border border-[#CBD5E1] rounded-lg"
              />
              <select
                value={editSlot}
                onChange={(e) => setEditSlot(e.target.value)}
                aria-label="Edit time slot"
                className="h-10 px-2.5 text-sm font-mono border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="">No slot</option>
                <option value="Walk-in">Walk-in</option>
                {CLINIC_TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-2 text-sm border border-[#E2E8F0] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={modalSubmitting}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0F1F38] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {modalSubmitting ? 'Saving…' : 'Save'}
              </button>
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
          <form
            onSubmit={(e) => void handleAssignSubmit(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-4"
          >
            <h3 className="text-lg font-semibold text-[#0F1F38]">
              {assignTarget.assignedDoctorId ? 'Reassign Doctor' : 'Assign Doctor'} (
              {assignTarget.tokenNumber})
            </h3>
            {modalError && (
              <p className="text-xs text-red-800 bg-red-50 p-2 rounded">{modalError}</p>
            )}
            <div className="space-y-2">
              {data.doctors.map((doc) => {
                const sameDept = doc.department === assignTarget.department;
                const disabled = !doc.available || !sameDept;
                return (
                  <label
                    key={doc.id}
                    className={`flex items-center justify-between p-3 rounded-lg border ${
                      disabled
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
                        disabled={disabled}
                        checked={selectedDoctorId === doc.id}
                        onChange={() => {
                          setSelectedDoctorId(doc.id);
                          setModalError('');
                        }}
                      />
                      <div>
                        <p className="text-sm font-medium">{doc.name}</p>
                        <p className="text-xs text-[#52637A]">
                          {doc.department} · {doc.room}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-mono">
                      {!sameDept
                        ? 'Different dept'
                        : doc.available
                        ? `${doc.activeCount} active`
                        : 'Unavailable'}
                    </span>
                  </label>
                );
              })}
            </div>
            {assignTarget.status === 'Pending Verification' && (
              <label className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifyToo}
                  onChange={(e) => setVerifyToo(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Verify & assign together (sets status to Scheduled until patient checks in).
                </span>
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="px-4 py-2 text-sm border border-[#E2E8F0] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={modalSubmitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0D7A75] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{modalSubmitting ? 'Saving…' : 'Confirm'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reject Confirm Dialog */}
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
              return notifyAfterMutation();
            })
            .catch((err) =>
              pushToast({
                type: 'error',
                title: 'Reject failed',
                message: err instanceof Error ? err.message : undefined,
              })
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
                <label
                  htmlFor="wi-name"
                  className="block text-xs font-semibold text-[#0F1F38] mb-1"
                >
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
                <label
                  htmlFor="wi-phone"
                  className="block text-xs font-semibold text-[#0F1F38] mb-1"
                >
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
                <label
                  htmlFor="wi-dept"
                  className="block text-xs font-semibold text-[#0F1F38] mb-1"
                >
                  Department
                </label>
                <select
                  id="wi-dept"
                  value={walkInDept}
                  onChange={(e) => {
                    setWalkInDept(e.target.value as Department);
                    setWalkInDocId('');
                  }}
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
                <label
                  htmlFor="wi-lang"
                  className="block text-xs font-semibold text-[#0F1F38] mb-1"
                >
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
                <label
                  htmlFor="wi-date"
                  className="block text-xs font-semibold text-[#0F1F38] mb-1"
                >
                  Date
                </label>
                <input
                  id="wi-date"
                  type="date"
                  min={getTodayISO()}
                  value={walkInDate}
                  onChange={(e) => setWalkInDate(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="wi-slot"
                  className="block text-xs font-semibold text-[#0F1F38] mb-1"
                >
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
                <label
                  htmlFor="wi-doc"
                  className="block text-xs font-semibold text-[#0F1F38] mb-1"
                >
                  Assign Available Doctor (optional)
                </label>
                <select
                  id="wi-doc"
                  value={walkInDocId}
                  onChange={(e) => setWalkInDocId(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                >
                  <option value="">Leave verified & Scheduled for now</option>
                  {data.doctors
                    .filter((doc) => doc.department === walkInDept)
                    .map((doc) => (
                      <option key={doc.id} value={doc.id} disabled={!doc.available}>
                        {doc.name} · {doc.department} (
                        {doc.available ? `${doc.activeCount} active` : 'Unavailable'})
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

      {/* Reassign Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(confirmReassign)}
        title="Confirm reassignment?"
        description="Move this patient to the newly selected doctor's queue immediately? Assignment history is preserved."
        confirmLabel="Reassign"
        onConfirm={() => {
          if (!confirmReassign) return;
          const payload = confirmReassign;
          setConfirmReassign(null);
          void apiClient
            .assignDoctor(payload.booking.id, payload.doctorId, payload.verifyToo)
            .then(() => {
              pushToast({ type: 'success', title: 'Doctor reassigned' });
              return notifyAfterMutation();
            })
            .catch((err) =>
              pushToast({
                type: 'error',
                title: 'Reassign failed',
                message: err instanceof Error ? err.message : undefined,
              })
            );
        }}
        onCancel={() => setConfirmReassign(null)}
      />
    </PortalShell>
  );
}
