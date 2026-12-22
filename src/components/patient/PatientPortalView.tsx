import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CalendarClock,
  Check,
  FileText,
  History,
  Info,
  Mic,
  Plus,
  Printer,
  Ticket,
} from 'lucide-react';
import { apiClient, ApiAppointment, ApiPrescription } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { DEPARTMENTS } from '../../data/seedData';
import { formatDateShort, formatTimeShort } from '../../services/clinicStorage';
import { formatWaitDuration } from '../../utils/waitTimeEstimator';
import {
  CLINIC_TIME_SLOTS,
  formatSlotDate,
  getNextSevenDays,
  getTodayISO,
} from '../../utils/bookingSlots';
import type { BookingStatus, Department, Doctor, LanguageCode } from '../../types/clinic';
import { PortalShell, PortalNavItem } from '../shared/PortalShell';
import { StatusLabel } from '../shared/StatusLabel';
import { DoctorAvatar } from '../shared/DoctorAvatar';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { PrescriptionPrintView } from '../shared/PrescriptionPrintView';
import { CardSkeleton, KpiSkeleton } from '../shared/LoadingSkeleton';
import { PatientVoiceBooking } from './PatientVoiceBooking';

type PatientTab = 'token' | 'book' | 'voice' | 'history';

const QUEUE_STEPS: BookingStatus[] = [
  'Pending Verification',
  'Verified',
  'Waiting',
  'Called',
  'In Consultation',
  'Completed',
];

export function PatientPortalView({ initialTab = 'token' }: { initialTab?: PatientTab }) {
  const { user, pushToast } = useAuth();

  const [tab, setTab] = useState<PatientTab>(initialTab);
  const [bookings, setBookings] = useState<ApiAppointment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<ApiAppointment | null>(null);
  const [rxModal, setRxModal] = useState<{
    booking: ApiAppointment;
    prescription: ApiPrescription;
  } | null>(null);

  // Booking form state
  const dateOptions = useMemo(() => getNextSevenDays(), []);
  const [patientName, setPatientName] = useState(user?.displayName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [department, setDepartment] = useState<Department>('General Medicine');
  const [preferredDoctorId, setPreferredDoctorId] = useState('');
  const [preferredDate, setPreferredDate] = useState(getTodayISO());
  const [timeSlot, setTimeSlot] = useState<string>(CLINIC_TIME_SLOTS[2]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchData = useCallback(async (isSilent = false) => {
    if (!isSilent) setRefreshing(true);
    try {
      const res = await apiClient.getPatientBookings();
      setBookings(res.bookings);
      setDoctors(res.doctors);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load your bookings.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
    // Poll every 12s so reception/doctor updates synchronize automatically
    const timer = window.setInterval(() => void fetchData(true), 12000);
    return () => window.clearInterval(timer);
  }, [fetchData]);

  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);

  useEffect(() => {
    if (!patientName && user?.displayName) setPatientName(user.displayName);
    if (!phone && user?.phone) setPhone(user.phone.replace(/\D/g, '').slice(0, 10));
  }, [user, patientName, phone]);

  const activeBookings = useMemo(
    () =>
      bookings.filter(
        (b) =>
          !b.isHistorical &&
          ['Pending Verification', 'Verified', 'Waiting', 'Called', 'In Consultation'].includes(
            b.status
          )
      ),
    [bookings]
  );

  const activeBooking = useMemo(() => {
    if (selectedTokenId) {
      const picked = activeBookings.find((b) => b.id === selectedTokenId);
      if (picked) return picked;
    }
    return activeBookings[0] ?? bookings.find((b) => !b.isHistorical) ?? null;
  }, [activeBookings, bookings, selectedTokenId]);

  const isSelectedActive = Boolean(
    activeBooking &&
      ['Pending Verification', 'Verified', 'Waiting', 'Called', 'In Consultation'].includes(
        activeBooking.status
      )
  );

  const historyBookings = useMemo(
    () =>
      bookings.filter(
        (b) => b.isHistorical || b.status === 'Completed' || b.status === 'Cancelled'
      ),
    [bookings]
  );

  const deptDoctors = useMemo(
    () => doctors.filter((d) => d.department === department),
    [doctors, department]
  );

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (patientName.trim().length < 2) {
      setFormError('Enter a valid patient name.');
      return;
    }
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanPhone)) {
      setFormError('Enter a valid 10-digit mobile phone number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.createPatientBooking({
        patientName: patientName.trim(),
        phone: cleanPhone,
        department,
        language,
        preferredDoctorId: preferredDoctorId || null,
        preferredDate,
        timeSlot,
        source: 'web',
      });
      pushToast({
        type: 'success',
        title: `Token ${res.booking.tokenNumber} submitted`,
        message: res.booking.duplicateWarning
          ? `${res.booking.duplicateWarning} Pending verification.`
          : 'Status is Pending Verification until confirmed by the clinic.',
      });
      setPreferredDoctorId('');
      setSelectedTokenId(res.booking.id);
      await fetchData(true);
      setTab('token');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create token.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeStepIdx = activeBooking
    ? activeBooking.status === 'Cancelled'
      ? -1
      : QUEUE_STEPS.indexOf(activeBooking.status)
    : -1;

  const navItems: PortalNavItem[] = [
    { id: 'token', label: 'My Token', icon: Ticket },
    { id: 'book', label: 'Book Token', icon: CalendarClock },
    { id: 'voice', label: 'Voice Booking', icon: Mic },
    { id: 'history', label: 'History & Rx', icon: History, badge: historyBookings.length },
  ];

  return (
    <PortalShell
      portal="patient"
      brandLabel="Smart Clinic"
      subtitle="Patient Portal"
      accentBgClass="bg-[#0D7A75]"
      accentTextClass="text-[#0D7A75]"
      onRefresh={() => void fetchData()}
      refreshing={refreshing}
      navItems={navItems}
      activeNavId={tab}
      onSelectNav={(id) => setTab(id as PatientTab)}
    >
      <div className="space-y-6 animate-subtle-enter">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0F1F38] tracking-tight">
            Hello, {user?.displayName ?? 'Patient'}
          </h1>
          <p className="mt-1 text-sm text-[#52637A]">
            Book a clinic token, track live queue progress, or view prescriptions released to your account.
          </p>
        </div>

        {/* Quick tabs on mobile/tablet; sidebar handles desktop */}
        <div className="flex lg:hidden items-center gap-1 p-1 bg-[#E9EEF4] rounded-xl overflow-x-auto max-w-full w-fit">
          {(
            [
              { id: 'token', label: 'My Token' },
              { id: 'book', label: 'Book Token' },
              { id: 'voice', label: 'Voice' },
              { id: 'history', label: 'History & Rx' },
            ] as Array<{ id: PatientTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
                tab === item.id ? 'bg-white text-[#0F1F38] shadow-sm' : 'text-[#52637A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loadError && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900">
            {loadError}
          </div>
        )}

        {loading ? (
          <div className="space-y-5">
            <KpiSkeleton count={4} />
            <CardSkeleton count={2} className="grid-cols-1 lg:grid-cols-2" />
          </div>
        ) : (
          <>
            {tab === 'token' && (
              <div className="space-y-6">
                {!activeBooking ? (
                  <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
                    <Ticket className="w-8 h-8 text-[#0D7A75] mx-auto" />
                    <h2 className="mt-3 font-display font-semibold text-lg text-[#0F1F38]">
                      No active token yet
                    </h2>
                    <p className="mt-1 text-sm text-[#52637A] max-w-md mx-auto">
                      Book a new token using the form or guided voice booking in Kannada, English, or Hindi.
                    </p>
                    <div className="mt-5 flex flex-wrap justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => setTab('book')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0D7A75] rounded-lg cursor-pointer min-h-[44px]"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Book Token</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('voice')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#0F1F38] bg-[#F5F7FA] border border-[#CBD5E1] rounded-lg cursor-pointer min-h-[44px]"
                      >
                        <Mic className="w-4 h-4 text-[#0D7A75]" />
                        <span>Voice Booking</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {activeBookings.length > 1 && (
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {activeBookings.map((b) => {
                          const selected = activeBooking.id === b.id;
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => setSelectedTokenId(b.id)}
                              className={`px-3.5 py-2 rounded-xl border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-[#0D7A75] border-[#0D7A75] text-white'
                                  : 'bg-white border-[#CBD5E1] text-[#0F1F38] hover:border-[#0D7A75]'
                              }`}
                            >
                              <span className="font-mono font-bold">{b.tokenNumber}</span> · {b.department}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                      <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between gap-5">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <p className="text-xs font-medium text-[#52637A]">
                              {isSelectedActive ? 'Active Token' : 'Latest Token'}
                            </p>
                            <p className="mt-1 font-mono text-4xl font-bold text-[#0F1F38] tabular-nums">
                              {activeBooking.tokenNumber}
                            </p>
                            <p className="mt-1 text-xs text-[#64748B]">
                              {formatDateShort(activeBooking.createdAt)} ·{' '}
                              {formatTimeShort(activeBooking.createdAt)} ·{' '}
                              {activeBooking.source === 'voice'
                                ? 'Voice Booking'
                                : activeBooking.source === 'walk-in'
                                ? 'Walk-In Desk'
                                : 'Web Booking'}
                            </p>
                            {(activeBooking.preferredDate || activeBooking.timeSlot) && (
                              <p className="mt-1 text-xs font-medium text-[#0D7A75]">
                                Slot:{' '}
                                {activeBooking.preferredDate
                                  ? formatSlotDate(activeBooking.preferredDate)
                                  : 'Today'}
                                {activeBooking.timeSlot ? ` · ${activeBooking.timeSlot}` : ''}
                              </p>
                            )}
                          </div>
                          <StatusLabel status={activeBooking.status} />
                        </div>

                        <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                          <div>
                            <p className="text-xs text-[#52637A]">Assigned Doctor</p>
                            {activeBooking.assignedDoctor ? (
                              <div className="mt-2 flex items-center gap-2.5">
                                <DoctorAvatar doctor={activeBooking.assignedDoctor} size="sm" />
                                <div>
                                  <p className="font-semibold text-[#0F1F38]">
                                    {activeBooking.assignedDoctor.name}
                                  </p>
                                  <p className="text-xs text-[#52637A]">
                                    {activeBooking.assignedDoctor.room} ·{' '}
                                    {activeBooking.assignedDoctor.department}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <p className="mt-1.5 text-sm font-medium text-[#293E5C]">
                                Pending assignment after verification
                              </p>
                            )}
                          </div>
                          <div>
                            <p className="text-xs text-[#52637A]">Department & Phone</p>
                            <p className="mt-1.5 font-medium text-[#0F1F38]">
                              {activeBooking.department}
                            </p>
                            <p className="font-mono text-xs text-[#52637A] tabular-nums">
                              {activeBooking.phone}
                            </p>
                            {activeBooking.checkedInAt && (
                              <p className="mt-1 text-[11px] font-medium text-emerald-700">
                                Checked in · {formatTimeShort(activeBooking.checkedInAt)}
                              </p>
                            )}
                            {activeBooking.pharmacyStatus && activeBooking.pharmacyStatus !== 'none' && (
                              <p className="mt-1 text-[11px] font-semibold text-[#0D7A75]">
                                Pharmacy:{' '}
                                {activeBooking.pharmacyStatus === 'dispensed'
                                  ? 'Medicines Dispensed'
                                  : 'Processing Prescription'}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap gap-2">
                            {activeBooking.prescription && (
                              <button
                                type="button"
                                onClick={() =>
                                  setRxModal({
                                    booking: activeBooking,
                                    prescription: activeBooking.prescription!,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0D7A75] rounded-lg cursor-pointer min-h-[42px]"
                              >
                                <Printer className="w-4 h-4" />
                                <span>View Prescription</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setTab('book')}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#0F1F38] bg-[#F5F7FA] hover:bg-[#E9EEF4] rounded-lg cursor-pointer min-h-[42px]"
                            >
                              <Plus className="w-4 h-4" />
                              <span>New Token</span>
                            </button>
                          </div>

                          {['Pending Verification', 'Verified', 'Waiting'].includes(
                            activeBooking.status
                          ) && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(activeBooking)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg cursor-pointer min-h-[38px]"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>Cancel Token</span>
                            </button>
                          )}
                        </div>
                      </section>

                      <section className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between gap-4">
                        <div>
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold text-[#1D63B8]">
                              Estimated Wait · Demo Baseline
                            </p>
                            <CalendarClock className="w-4 h-4 text-[#1D63B8]" />
                          </div>
                          <p className="mt-3 font-mono text-4xl font-bold text-[#0F1F38] tabular-nums">
                            {activeBooking.waitEstimate
                              ? formatWaitDuration(activeBooking.waitEstimate.estimatedMinutes)
                              : '—'}
                          </p>
                          <div className="mt-4 pt-4 border-t border-[#E2E8F0] space-y-2 text-sm">
                            <div className="flex justify-between">
                              <span className="text-[#52637A]">Queue Position</span>
                              <span className="font-mono font-semibold text-[#0F1F38] tabular-nums">
                                {activeBooking.status === 'Pending Verification'
                                  ? 'Pending check'
                                  : activeBooking.waitEstimate
                                  ? `#${activeBooking.waitEstimate.patientsAhead + 1}`
                                  : '—'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#52637A]">Patients Ahead</span>
                              <span className="font-mono text-[#0F1F38] tabular-nums">
                                {activeBooking.waitEstimate?.patientsAhead ?? 0}
                              </span>
                            </div>
                          </div>
                          {activeBooking.waitEstimate && (
                            <p className="mt-3 text-xs font-mono text-[#293E5C] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2">
                              {activeBooking.waitEstimate.formulaText}
                            </p>
                          )}
                        </div>

                        <div className="flex items-start gap-2 text-xs text-[#52637A] leading-relaxed">
                          <Info className="w-4 h-4 text-[#1D63B8] shrink-0 mt-0.5" />
                          <p>
                            Demo arithmetic estimate only — <strong>not real AI/ML prediction</strong>.
                          </p>
                        </div>
                      </section>
                    </div>

                    <section className="bg-white border border-[#E2E8F0] rounded-xl p-6">
                      <h2 className="font-display font-semibold text-base text-[#0F1F38] mb-4">
                        Token Status Progress
                      </h2>
                      {activeBooking.status === 'Cancelled' ? (
                        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-900">
                          Cancelled — {activeBooking.rejectionReason ?? 'Removed from queue.'}
                        </div>
                      ) : (
                        <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                          {QUEUE_STEPS.map((step, idx) => {
                            const done = idx < activeStepIdx;
                            const current = idx === activeStepIdx;
                            return (
                              <li
                                key={step}
                                className={`rounded-lg p-3 border ${
                                  current
                                    ? 'border-[#0D7A75] bg-[#EDF7F6]'
                                    : done
                                    ? 'border-emerald-200 bg-emerald-50/50'
                                    : 'border-[#E2E8F0] bg-[#F8FAFC]'
                                }`}
                              >
                                <span
                                  className={`w-5 h-5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center ${
                                    done
                                      ? 'bg-emerald-700 text-white'
                                      : current
                                      ? 'bg-[#0D7A75] text-white'
                                      : 'bg-[#E2E8F0] text-[#52637A]'
                                  }`}
                                >
                                  {done ? <Check className="w-3 h-3" /> : idx + 1}
                                </span>
                                <p className="mt-2 text-xs font-semibold text-[#0F1F38]">{step}</p>
                              </li>
                            );
                          })}
                        </ol>
                      )}
                    </section>
                  </>
                )}
              </div>
            )}

            {tab === 'book' && (
              <form
                onSubmit={handleCreateBooking}
                className="max-w-2xl bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5"
              >
                <div>
                  <h2 className="font-display font-semibold text-lg text-[#0F1F38]">
                    Request a New Token
                  </h2>
                  <p className="text-sm text-[#52637A] mt-0.5">
                    Bookings begin in <strong>Pending Verification</strong> until confirmed by the clinic.
                  </p>
                </div>

                {formError && (
                  <p className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
                    {formError}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="pt-name" className="block text-sm font-medium text-[#0F1F38] mb-1.5">
                      Patient Name
                    </label>
                    <input
                      id="pt-name"
                      type="text"
                      required
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      className="w-full h-12 px-3.5 text-sm border border-[#CBD5E1] rounded-lg focus:border-[#0D7A75] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="pt-phone" className="block text-sm font-medium text-[#0F1F38] mb-1.5">
                      Mobile Number
                    </label>
                    <input
                      id="pt-phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      className="w-full h-12 px-3.5 text-sm font-mono border border-[#CBD5E1] rounded-lg focus:border-[#0D7A75] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="pt-dept" className="block text-sm font-medium text-[#0F1F38] mb-1.5">
                      Department
                    </label>
                    <select
                      id="pt-dept"
                      value={department}
                      onChange={(e) => {
                        setDepartment(e.target.value as Department);
                        setPreferredDoctorId('');
                      }}
                      className="w-full h-12 px-3.5 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                    >
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pt-lang" className="block text-sm font-medium text-[#0F1F38] mb-1.5">
                      Language
                    </label>
                    <select
                      id="pt-lang"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                      className="w-full h-12 px-3.5 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                    >
                      <option value="en">English</option>
                      <option value="kn">ಕನ್ನಡ (Kannada)</option>
                      <option value="hi">हिन्दी (Hindi)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="pt-doc" className="block text-sm font-medium text-[#0F1F38] mb-1.5">
                    Preferred Doctor (optional)
                  </label>
                  <select
                    id="pt-doc"
                    value={preferredDoctorId}
                    onChange={(e) => setPreferredDoctorId(e.target.value)}
                    className="w-full h-12 px-3.5 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    <option value="">No preference</option>
                    {deptDoctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} · {d.room} {d.available ? '(Available)' : '(Unavailable)'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#0F1F38] mb-2">
                    Preferred Date
                  </label>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {dateOptions.map((d) => (
                      <button
                        key={d.iso}
                        type="button"
                        onClick={() => setPreferredDate(d.iso)}
                        className={`px-3 py-2 rounded-xl border text-center shrink-0 min-w-[78px] cursor-pointer transition-colors ${
                          preferredDate === d.iso
                            ? 'border-[#0D7A75] bg-[#0D7A75] text-white'
                            : 'border-[#CBD5E1] bg-white text-[#0F1F38] hover:border-[#0D7A75]'
                        }`}
                      >
                        <span className="block text-[10px] opacity-85">{d.dayName}</span>
                        <span className="block text-xs font-semibold tabular-nums">{d.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#0F1F38] mb-2">
                    Preferred Time Slot
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {CLINIC_TIME_SLOTS.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setTimeSlot(slot)}
                        className={`py-2 px-2 rounded-lg border text-xs font-mono tabular-nums cursor-pointer transition-colors min-h-[38px] ${
                          timeSlot === slot
                            ? 'border-[#0D7A75] bg-[#EDF7F6] text-[#095E5A] font-semibold'
                            : 'border-[#E2E8F0] bg-white text-[#293E5C] hover:border-[#0D7A75]'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] disabled:opacity-60 rounded-xl cursor-pointer min-h-[46px]"
                >
                  {submitting ? 'Submitting…' : 'Submit Token Request'}
                </button>
              </form>
            )}

            {tab === 'voice' && (
              <PatientVoiceBooking
                doctors={doctors}
                defaultName={user?.displayName ?? ''}
                defaultPhone={user?.phone ?? ''}
                onBooked={(booking) => {
                  setSelectedTokenId(booking.id);
                  void fetchData(true);
                }}
                onViewToken={(booking) => {
                  setSelectedTokenId(booking.id);
                  setTab('token');
                  void fetchData(true);
                }}
              />
            )}

            {tab === 'history' && (
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                <div className="p-5 border-b border-[#E2E8F0]">
                  <h2 className="font-display font-semibold text-base text-[#0F1F38]">
                    Your Appointment History & Released Prescriptions
                  </h2>
                  <p className="text-xs text-[#52637A] mt-0.5">
                    Only records linked to your account and released by your doctor appear here.
                  </p>
                </div>

                {historyBookings.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#52637A]">
                    No past or completed appointments yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs text-[#52637A]">
                        <tr>
                          <th className="py-3 px-4 font-medium">Token</th>
                          <th className="py-3 px-4 font-medium">Date</th>
                          <th className="py-3 px-4 font-medium">Department</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium text-right">Prescription</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {historyBookings.map((b) => (
                          <tr key={b.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3 px-4 font-mono font-semibold tabular-nums">
                              {b.tokenNumber}
                            </td>
                            <td className="py-3 px-4 text-[#52637A] tabular-nums">
                              {formatDateShort(b.createdAt)}
                            </td>
                            <td className="py-3 px-4">{b.department}</td>
                            <td className="py-3 px-4">
                              <StatusLabel status={b.status} compact />
                            </td>
                            <td className="py-3 px-4 text-right">
                              {b.prescription ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRxModal({ booking: b, prescription: b.prescription! })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0D7A75] hover:bg-[#EDF7F6] rounded-md cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>View / Print</span>
                                </button>
                              ) : (
                                <span className="text-xs text-[#94A3B8]">None released</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={`Cancel token ${cancelTarget?.tokenNumber}?`}
        description="Your token will be removed from the clinic queue."
        confirmLabel="Confirm Cancel"
        tone="danger"
        onConfirm={() => {
          if (!cancelTarget) return;
          const id = cancelTarget.id;
          setCancelTarget(null);
          void apiClient
            .cancelPatientBooking(id)
            .then(() => {
              pushToast({ type: 'warning', title: 'Token cancelled' });
              return fetchData(true);
            })
            .catch((err) => {
              pushToast({
                type: 'error',
                title: 'Cancel failed',
                message: err instanceof Error ? err.message : undefined,
              });
            });
        }}
        onCancel={() => setCancelTarget(null)}
      />

      <PrescriptionPrintView
        booking={rxModal?.booking ?? null}
        prescription={rxModal?.prescription ?? null}
        onClose={() => setRxModal(null)}
      />
    </PortalShell>
  );
}
