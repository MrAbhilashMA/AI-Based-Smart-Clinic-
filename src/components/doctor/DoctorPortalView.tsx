import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Plus,
  Printer,
  Save,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import {
  apiClient,
  ApiAppointment,
  ApiPrescription,
  DoctorQueueResponse,
} from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { formatTimeShort } from '../../services/clinicStorage';
import { formatSlotDate } from '../../utils/bookingSlots';
import type { PrescriptionMedicine } from '../../types/clinic';
import { PortalShell, PortalNavItem } from '../shared/PortalShell';
import { StatusLabel } from '../shared/StatusLabel';
import { DoctorAvatar } from '../shared/DoctorAvatar';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { PrescriptionPrintView } from '../shared/PrescriptionPrintView';
import { CardSkeleton, KpiSkeleton } from '../shared/LoadingSkeleton';

function emptyMed(): PrescriptionMedicine {
  return {
    id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    dosage: '',
    frequency: 'Twice daily',
    duration: '5 days',
  };
}

export function DoctorPortalView() {
  const { pushToast } = useAuth();

  const [data, setData] = useState<DoctorQueueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeNav, setActiveNav] = useState<'queue' | 'consult'>('queue');

  const [skipTarget, setSkipTarget] = useState<ApiAppointment | null>(null);
  const [printModal, setPrintModal] = useState<{
    booking: ApiAppointment;
    prescription: ApiPrescription;
  } | null>(null);

  // Consultation / prescription form
  const [diagnosis, setDiagnosis] = useState('');
  const [notes, setNotes] = useState('');
  const [medicines, setMedicines] = useState<PrescriptionMedicine[]>([emptyMed()]);
  const [instructions, setInstructions] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [releasedToPatient, setReleasedToPatient] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);

  const fetchQueue = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await apiClient.getDoctorQueue();
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your patient queue.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchQueue();
    const timer = window.setInterval(() => void fetchQueue(true), 10000);
    return () => window.clearInterval(timer);
  }, [fetchQueue]);

  const selectedBooking = useMemo(() => {
    if (!data || data.queue.length === 0) return null;
    if (selectedId) {
      const found = data.queue.find((b) => b.id === selectedId);
      if (found) return found;
    }
    return data.metrics.inConsultation ?? data.queue[0];
  }, [data, selectedId]);

  useEffect(() => {
    if (!selectedBooking) {
      setDiagnosis('');
      setNotes('');
      setMedicines([emptyMed()]);
      setInstructions('');
      setFollowUpDate('');
      setReleasedToPatient(true);
      return;
    }
    if (selectedBooking.prescription) {
      setDiagnosis(selectedBooking.prescription.diagnosis);
      setNotes(selectedBooking.prescription.notes);
      setMedicines(
        selectedBooking.prescription.medicines.length > 0
          ? selectedBooking.prescription.medicines
          : [emptyMed()]
      );
      setInstructions(selectedBooking.prescription.instructions);
      setFollowUpDate(selectedBooking.prescription.followUpDate);
      setReleasedToPatient(selectedBooking.prescription.releasedToPatient);
    } else {
      setDiagnosis('');
      setNotes('');
      setMedicines([emptyMed()]);
      setInstructions('Fictional demonstration record — not real medical advice.');
      setFollowUpDate('');
      setReleasedToPatient(true);
    }
  }, [selectedBooking?.id]);

  const buildPayload = () => {
    const cleanDiag = diagnosis.trim();
    const validMeds = medicines.filter((m) => m.name.trim().length > 0);
    if (!cleanDiag) {
      pushToast({ type: 'warning', title: 'Diagnosis required' });
      return null;
    }
    if (validMeds.length === 0) {
      pushToast({ type: 'warning', title: 'Add at least one medicine' });
      return null;
    }
    return {
      diagnosis: cleanDiag,
      notes: notes.trim(),
      medicines: validMeds,
      instructions: instructions.trim(),
      followUpDate,
      releasedToPatient,
    };
  };

  const handleSaveRx = async (openPrint = false) => {
    if (!selectedBooking || actionBusy) return;
    const payload = buildPayload();
    if (!payload) return;
    setActionBusy(true);
    try {
      const res = await apiClient.savePrescription(selectedBooking.id, payload);
      pushToast({
        type: 'success',
        title: releasedToPatient ? 'Prescription released to patient' : 'Prescription draft saved',
      });
      await fetchQueue(true);
      if (openPrint) {
        setPrintModal({
          booking: { ...selectedBooking, prescription: res.prescription },
          prescription: res.prescription,
        });
      }
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Save failed',
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleComplete = async () => {
    if (!selectedBooking || actionBusy) return;
    const hasDiag = diagnosis.trim().length > 0;
    const hasMed = medicines.some((m) => m.name.trim().length > 0);
    if (hasDiag !== hasMed) {
      pushToast({
        type: 'warning',
        title: 'Incomplete prescription draft',
        message: hasDiag
          ? 'Add at least one medicine or clear the diagnosis before completing.'
          : 'Enter a diagnosis or clear the medicine row before completing.',
      });
      return;
    }
    const rxPayload = hasDiag && hasMed ? buildPayload() ?? undefined : undefined;
    setActionBusy(true);
    try {
      await apiClient.completeConsultation(selectedBooking.id, rxPayload);
      pushToast({ type: 'success', title: `${selectedBooking.tokenNumber} completed` });
      await fetchQueue(true);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Action failed',
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setActionBusy(false);
    }
  };

  const navItems: PortalNavItem[] = [
    {
      id: 'queue',
      label: 'My Queue',
      icon: ClipboardList,
      badge: data?.metrics.waiting ?? 0,
    },
    { id: 'consult', label: 'Consultation', icon: Stethoscope },
  ];

  const handleSelectNav = (id: string) => {
    setActiveNav(id as 'queue' | 'consult');
    const targetEl = document.getElementById(id === 'consult' ? 'doc-consult-panel' : 'doc-queue-panel');
    targetEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <PortalShell
      portal="doctor"
      brandLabel="Smart Clinic"
      subtitle="Doctor Portal · Verified Assigned Queue"
      accentBgClass="bg-[#1D63B8]"
      accentTextClass="text-[#1D63B8]"
      onRefresh={() => void fetchQueue()}
      refreshing={refreshing}
      navItems={navItems}
      activeNavId={activeNav}
      onSelectNav={handleSelectNav}
    >
      <div className="space-y-6 animate-subtle-enter">
        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900">
            {error}
          </div>
        )}

        {loading || !data ? (
          <div className="space-y-5">
            <KpiSkeleton count={4} />
            <CardSkeleton count={2} className="grid-cols-1 lg:grid-cols-2" />
          </div>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <DoctorAvatar doctor={data.doctor} size="lg" />
                <div>
                  <p className="text-xs font-medium text-[#1D63B8]">
                    {data.doctor.department} · {data.doctor.room}
                  </p>
                  <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0F1F38] tracking-tight">
                    {data.doctor.name}
                  </h1>
                  <p className="text-xs text-[#52637A] mt-0.5">
                    Strictly showing verified patients assigned to your account only.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={!data.queue.some((b) => b.status === 'Waiting')}
                onClick={() => {
                  void apiClient
                    .callNextPatient()
                    .then((res) => {
                      pushToast({ type: 'info', title: `Called ${res.booking.tokenNumber}` });
                      setSelectedId(res.booking.id);
                      return fetchQueue(true);
                    })
                    .catch((err) =>
                      pushToast({
                        type: 'info',
                        title: 'Queue update',
                        message: err instanceof Error ? err.message : undefined,
                      })
                    );
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D63B8] hover:bg-[#174E92] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg cursor-pointer min-h-[44px] whitespace-nowrap"
              >
                <BellRing className="w-4 h-4" />
                <span>Call Next Patient</span>
              </button>
            </div>

            {/* KPIs */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
                <p className="text-xs text-[#52637A]">Assigned to Me</p>
                <p className="mt-1 font-mono text-3xl font-bold text-[#0F1F38] tabular-nums">
                  {data.metrics.assigned}
                </p>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
                <p className="text-xs text-[#52637A]">Waiting / Called</p>
                <p className="mt-1 font-mono text-3xl font-bold text-[#0D7A75] tabular-nums">
                  {data.metrics.waiting}
                </p>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
                <p className="text-xs text-[#52637A]">In Consultation</p>
                <p className="mt-1 font-mono text-3xl font-bold text-[#1D63B8] tabular-nums">
                  {data.metrics.inConsultation ? data.metrics.inConsultation.tokenNumber : 'None'}
                </p>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
                <p className="text-xs text-[#52637A]">Completed Today</p>
                <p className="mt-1 font-mono text-3xl font-bold text-emerald-700 tabular-nums">
                  {data.metrics.completed}
                </p>
              </div>
            </section>

            {/* Queue + Consultation Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section id="doc-queue-panel" className="lg:col-span-5 space-y-5 scroll-mt-20">
                <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
                  <div className="p-5 border-b border-[#E2E8F0]">
                    <h2 className="font-display font-semibold text-base text-[#0F1F38]">
                      Active Waiting Queue (Today)
                    </h2>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      Checked-in patients only — scheduled future appointments stay separated below.
                    </p>
                  </div>
                {data.queue.length === 0 ? (
                  <div className="p-10 text-center">
                    <Stethoscope className="w-8 h-8 text-[#94A3B8] mx-auto" />
                    <p className="mt-3 text-sm font-medium text-[#0F1F38]">Active queue is empty</p>
                    <p className="text-xs text-[#52637A] mt-1">
                      Checked-in patients assigned to you by reception appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {data.queue.map((b, idx) => (
                      <div
                        key={b.id}
                        onClick={() => setSelectedId(b.id)}
                        className={`p-4 cursor-pointer transition-colors ${
                          selectedBooking?.id === b.id ? 'bg-[#EEF5FC]/70' : 'hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-bold text-[#0F1F38]">
                                {b.tokenNumber}
                              </span>
                              <span className="text-[11px] font-mono text-[#64748B]">
                                Pos #{idx + 1} · {formatTimeShort(b.createdAt)}
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-[#0F1F38] mt-0.5">
                              {b.patientName}
                            </p>
                            {(b.timeSlot || b.source === 'walk-in') && (
                              <p className="text-[11px] text-[#52637A] mt-0.5">
                                {b.source === 'walk-in' ? 'Walk-in' : b.source === 'voice' ? 'Voice' : 'Web'}
                                {b.timeSlot ? ` · Slot ${b.timeSlot}` : ''}
                              </p>
                            )}
                          </div>
                          <StatusLabel status={b.status} compact />
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          {b.status === 'Waiting' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void apiClient
                                  .callPatient(b.id)
                                  .then(() => fetchQueue(true))
                                  .catch((err) =>
                                    pushToast({
                                      type: 'warning',
                                      title: 'Cannot call patient',
                                      message: err instanceof Error ? err.message : undefined,
                                    })
                                  );
                              }}
                              className="px-2.5 py-1 text-xs font-medium text-[#1D63B8] bg-[#EEF5FC] rounded-md cursor-pointer"
                            >
                              Call
                            </button>
                          )}
                          {b.status === 'Called' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void apiClient
                                  .startConsultation(b.id)
                                  .then(() => {
                                    setSelectedId(b.id);
                                    return fetchQueue(true);
                                  })
                                  .catch((err) =>
                                    pushToast({
                                      type: 'warning',
                                      title: 'Cannot start consultation',
                                      message: err instanceof Error ? err.message : undefined,
                                    })
                                  );
                              }}
                              className="px-2.5 py-1 text-xs font-medium text-white bg-[#1D63B8] rounded-md cursor-pointer"
                            >
                              Start Consultation
                            </button>
                          )}
                          {['Waiting', 'Called', 'In Consultation'].includes(b.status) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSkipTarget(b);
                              }}
                              className="px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                            >
                              Skip
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                </div>

                {/* Read-only Scheduled / Upcoming awareness (never enters active queue until check-in on visit date) */}
                {data.scheduledUpcoming && data.scheduledUpcoming.length > 0 && (
                  <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
                    <div className="p-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display font-semibold text-sm text-[#0F1F38]">
                          Scheduled / Upcoming
                        </h3>
                        <p className="text-[11px] text-[#64748B]">
                          Awaiting front-desk check-in (read-only)
                        </p>
                      </div>
                      <span className="px-2 py-0.5 text-xs font-mono font-semibold bg-sky-50 text-sky-800 rounded-md">
                        {data.scheduledUpcoming.length}
                      </span>
                    </div>
                    <div className="divide-y divide-[#E2E8F0]">
                      {data.scheduledUpcoming.map((b) => (
                        <div key={b.id} className="p-3.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-mono font-bold text-[#0F1F38]">
                              {b.tokenNumber}
                              <span className="ml-2 font-sans font-semibold">{b.patientName}</span>
                            </p>
                            <p className="text-[11px] text-[#52637A] mt-0.5 tabular-nums">
                              {b.preferredDate ? formatSlotDate(b.preferredDate) : 'Today'}
                              {b.timeSlot ? ` · ${b.timeSlot}` : ''}
                            </p>
                          </div>
                          <StatusLabel status={b.status} compact />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <section id="doc-consult-panel" className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5 scroll-mt-20">
                {!selectedBooking ? (
                  <p className="py-12 text-center text-sm text-[#52637A]">
                    Select a patient to view details or write a prescription.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-lg font-bold text-[#1D63B8]">
                            {selectedBooking.tokenNumber}
                          </span>
                          <StatusLabel status={selectedBooking.status} compact />
                        </div>
                        <h2 className="mt-1 font-display font-bold text-xl text-[#0F1F38]">
                          {selectedBooking.patientName}
                        </h2>
                        <p className="text-xs text-[#52637A]">
                          Phone: <span className="font-mono">{selectedBooking.phone}</span> · {selectedBooking.department}
                          {selectedBooking.preferredDate ? ` · ${formatSlotDate(selectedBooking.preferredDate)}` : ''}
                          {selectedBooking.timeSlot ? ` · ${selectedBooking.timeSlot}` : ''}
                          {selectedBooking.source === 'walk-in' ? ' · Walk-in' : ''}
                        </p>
                      </div>
                      {selectedBooking.prescription && (
                        <button
                          type="button"
                          onClick={() =>
                            setPrintModal({
                              booking: selectedBooking,
                              prescription: selectedBooking.prescription!,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#F5F7FA] border border-[#E2E8F0] rounded-lg cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print Preview</span>
                        </button>
                      )}
                    </div>

                    <p className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      <strong>Fictional Demo Records:</strong> Consultation notes and prescriptions
                      entered here are demonstration data only — not real medical advice.
                    </p>

                    <div className="space-y-4">
                      <div>
                        <label htmlFor="doc-diag" className="block text-xs font-semibold text-[#0F1F38] mb-1">
                          Diagnosis / Summary
                        </label>
                        <input
                          id="doc-diag"
                          type="text"
                          value={diagnosis}
                          onChange={(e) => setDiagnosis(e.target.value)}
                          placeholder="e.g., Routine follow-up review (demo)"
                          className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg focus:border-[#1D63B8] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label htmlFor="doc-notes" className="block text-xs font-semibold text-[#0F1F38] mb-1">
                          Clinical Notes
                        </label>
                        <textarea
                          id="doc-notes"
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:border-[#1D63B8] focus:outline-none resize-none"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold text-[#0F1F38]">Medicines</span>
                          <button
                            type="button"
                            onClick={() => setMedicines((p) => [...p, emptyMed()])}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#1D63B8] hover:underline cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Row</span>
                          </button>
                        </div>
                        <div className="space-y-2">
                          {medicines.map((m, idx) => (
                            <div key={m.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                              <input
                                type="text"
                                value={m.name}
                                onChange={(e) =>
                                  setMedicines((prev) =>
                                    prev.map((x) => (x.id === m.id ? { ...x, name: e.target.value } : x))
                                  )
                                }
                                placeholder={`Medicine #${idx + 1}`}
                                className="sm:col-span-4 h-9 px-2.5 text-xs border border-[#CBD5E1] rounded-md"
                              />
                              <input
                                type="text"
                                value={m.dosage}
                                onChange={(e) =>
                                  setMedicines((prev) =>
                                    prev.map((x) => (x.id === m.id ? { ...x, dosage: e.target.value } : x))
                                  )
                                }
                                placeholder="Dosage"
                                className="sm:col-span-3 h-9 px-2.5 text-xs border border-[#CBD5E1] rounded-md"
                              />
                              <input
                                type="text"
                                value={m.frequency}
                                onChange={(e) =>
                                  setMedicines((prev) =>
                                    prev.map((x) => (x.id === m.id ? { ...x, frequency: e.target.value } : x))
                                  )
                                }
                                placeholder="Frequency"
                                className="sm:col-span-2 h-9 px-2.5 text-xs border border-[#CBD5E1] rounded-md"
                              />
                              <input
                                type="text"
                                value={m.duration}
                                onChange={(e) =>
                                  setMedicines((prev) =>
                                    prev.map((x) => (x.id === m.id ? { ...x, duration: e.target.value } : x))
                                  )
                                }
                                placeholder="Duration"
                                className="sm:col-span-2 h-9 px-2.5 text-xs border border-[#CBD5E1] rounded-md"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setMedicines((prev) =>
                                    prev.length > 1 ? prev.filter((x) => x.id !== m.id) : [emptyMed()]
                                  )
                                }
                                aria-label="Remove row"
                                className="sm:col-span-1 h-9 flex items-center justify-center text-[#64748B] hover:text-red-700 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label htmlFor="doc-inst" className="block text-xs font-semibold text-[#0F1F38] mb-1">
                            Instructions
                          </label>
                          <input
                            id="doc-inst"
                            type="text"
                            value={instructions}
                            onChange={(e) => setInstructions(e.target.value)}
                            className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg"
                          />
                        </div>
                        <div>
                          <label htmlFor="doc-fu" className="block text-xs font-semibold text-[#0F1F38] mb-1">
                            Follow-up Date
                          </label>
                          <input
                            id="doc-fu"
                            type="date"
                            value={followUpDate}
                            onChange={(e) => setFollowUpDate(e.target.value)}
                            className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg"
                          />
                        </div>
                      </div>

                      <label className="flex items-center gap-2 text-xs text-[#293E5C] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={releasedToPatient}
                          onChange={(e) => setReleasedToPatient(e.target.checked)}
                          className="accent-[#1D63B8]"
                        />
                        <span>Release prescription to this patient’s portal immediately</span>
                      </label>
                    </div>

                    <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap justify-between gap-3">
                      <div className="flex flex-wrap gap-2">
                        {(selectedBooking.status === 'In Consultation' ||
                          selectedBooking.status === 'Completed') && (
                          <>
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => void handleSaveRx(false)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-[#F5F7FA] border border-[#CBD5E1] disabled:opacity-60 rounded-lg cursor-pointer"
                            >
                              <Save className="w-4 h-4" />
                              <span>Save Rx</span>
                            </button>
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => void handleSaveRx(true)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#1D63B8] bg-[#EEF5FC] disabled:opacity-60 rounded-lg cursor-pointer"
                            >
                              <Printer className="w-4 h-4" />
                              <span>Save & Print</span>
                            </button>
                          </>
                        )}
                      </div>

                      {['Waiting', 'Called', 'In Consultation'].includes(selectedBooking.status) && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => setSkipTarget(selectedBooking)}
                            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60 rounded-lg cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Skip</span>
                          </button>
                          {selectedBooking.status === 'In Consultation' && (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => void handleComplete()}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{actionBusy ? 'Saving…' : 'Complete Visit'}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </section>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(skipTarget)}
        title={`Skip ${skipTarget?.tokenNumber}?`}
        description="Marks this token as Cancelled and removes it from your active queue."
        confirmLabel="Confirm Skip"
        tone="danger"
        onConfirm={() => {
          if (!skipTarget) return;
          const id = skipTarget.id;
          setSkipTarget(null);
          void apiClient
            .skipPatient(id, 'Skipped by doctor')
            .then(() => {
              pushToast({ type: 'warning', title: 'Patient skipped' });
              return fetchQueue(true);
            })
            .catch((err) =>
              pushToast({
                type: 'error',
                title: 'Action failed',
                message: err instanceof Error ? err.message : undefined,
              })
            );
        }}
        onCancel={() => setSkipTarget(null)}
      />

      <PrescriptionPrintView
        booking={printModal?.booking ?? null}
        prescription={printModal?.prescription ?? null}
        onClose={() => setPrintModal(null)}
      />
    </PortalShell>
  );
}
