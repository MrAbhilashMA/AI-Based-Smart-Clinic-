import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  Monitor,
  Search,
  Ticket,
  X,
} from 'lucide-react';
import { apiClient, ApiAppointment } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { DEPARTMENTS } from '../../data/seedData';
import type {
  BookingStatus,
  Department,
  Doctor,
  LanguageCode,
  PharmacyStatus,
  WaitTimeEstimate,
} from '../../types/clinic';
import { CLINIC_TIME_SLOTS, formatSlotDate, formatSlotDateFull, getTodayISO } from '../../utils/bookingSlots';
import { formatWaitDuration } from '../../utils/waitTimeEstimator';
import { CLINIC_STRINGS } from '../../i18n/clinicI18n';
import { StatusLabel } from '../shared/StatusLabel';

export type DeskServiceMode = 'register' | 'login' | 'book' | 'check' | 'token';

export interface TrackedVisitToken {
  tokenNumber: string;
  phone: string;
}

interface DeskServicePanelProps {
  mode: DeskServiceMode;
  uiLanguage: LanguageCode;
  doctors: Doctor[];
  onClose: () => void;
  onReturnToLobby: () => void;
  onGoToWaiting: (tracked?: TrackedVisitToken) => void;
  onTokenTracked: (tracked: TrackedVisitToken) => void;
  onMonitorState: (state: 'standby' | 'active' | 'confirmed', detail?: string) => void;
  onSwitchMode: (mode: DeskServiceMode) => void;
  onSpeakPrompt?: (text: string) => void;
}

interface ConfirmedRegistration {
  patientId: string;
  patientName: string;
  tokenNumber: string;
  department: Department;
  preferredDate: string;
  timeSlot: string;
  status: BookingStatus;
  phone: string;
}

interface TokenLookupResult {
  tokenNumber: string;
  status: BookingStatus;
  department: Department;
  preferredDate?: string;
  timeSlot?: string;
  createdAt: string;
  checkedInAt?: string;
  pharmacyStatus?: PharmacyStatus;
  hasReleasedPrescription?: boolean;
  assignedDoctor: { id?: string; name: string; room: string; department: Department } | null;
  waitEstimate: WaitTimeEstimate;
}

/**
 * Area C of the coordinated 3-area clinic layout:
 * Docked contextual form/service terminal (solid opaque surface — ZERO backdrop-blur over WebGL).
 */
export function DeskServicePanel({
  mode,
  uiLanguage,
  doctors,
  onClose,
  onReturnToLobby,
  onGoToWaiting,
  onTokenTracked,
  onMonitorState,
  onSwitchMode,
  onSpeakPrompt,
}: DeskServicePanelProps) {
  const { user, login, registerPatient, navigate, pushToast } = useAuth();
  const s = CLINIC_STRINGS[uiLanguage].reception;
  const st = CLINIC_STRINGS[uiLanguage].statuses;

  const [step, setStep] = useState<'form' | 'confirm' | 'done'>('form');
  const [fullName, setFullName] = useState(user?.role === 'patient' ? user.displayName : '');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [phone, setPhone] = useState(user?.role === 'patient' ? user.phone ?? '' : '');
  const [gender, setGender] = useState('');
  const [address, setAddress] = useState('');
  const [reasonForVisit, setReasonForVisit] = useState('');
  const [department, setDepartment] = useState<Department>('General Medicine');
  const [preferredDoctorId, setPreferredDoctorId] = useState('');
  const [preferredDate, setPreferredDate] = useState(getTodayISO());
  const [timeSlot, setTimeSlot] = useState<string>(CLINIC_TIME_SLOTS[2]);
  const [language, setLanguage] = useState<LanguageCode>(uiLanguage);
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmed, setConfirmed] = useState<ConfirmedRegistration | null>(null);

  // Login state
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');

  // Token lookup / Check appointment state
  const [lookupToken, setLookupToken] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupResult, setLookupResult] = useState<TokenLookupResult | null>(null);
  const [myBookings, setMyBookings] = useState<ApiAppointment[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const prevModeRef = useRef<DeskServiceMode | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const isBookingForm = mode === 'register' || mode === 'book';
  const needAccountFields = user?.role !== 'patient';

  useEffect(() => {
    setLanguage(uiLanguage);
  }, [uiLanguage]);

  useEffect(() => {
    if (error && scrollBodyRef.current) {
      scrollBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [error]);

  const deptDoctors = useMemo(
    () => doctors.filter((d) => d.department === department),
    [doctors, department]
  );

  // Sync name/phone from signed-in patient when fields are empty
  useEffect(() => {
    if (user?.role === 'patient') {
      if (!fullName && user.displayName) setFullName(user.displayName);
      if (!phone && user.phone) setPhone(user.phone.replace(/\D/g, '').slice(0, 10));
      if (!lookupPhone && user.phone) setLookupPhone(user.phone.replace(/\D/g, '').slice(0, 10));
    }
  }, [user, fullName, phone, lookupPhone]);

  // Reset form state ONLY when mode actually changes — never mid-submit when registerPatient updates user!
  useEffect(() => {
    const modeChanged = prevModeRef.current !== mode;
    prevModeRef.current = mode;
    if (modeChanged && !submittingRef.current) {
      setError(null);
      setStep('form');
      setLookupResult(null);
    }
    if (mode === 'check' && user?.role === 'patient') {
      setLoadingBookings(true);
      apiClient
        .getPatientBookings()
        .then((res) => setMyBookings(res.bookings))
        .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load appointments.'))
        .finally(() => setLoadingBookings(false));
    }
  }, [mode, user]);

  const validateRegisterForm = (): string | null => {
    if (fullName.trim().length < 2) return s.validationName;
    if (!/^\d{10}$/.test(phone.replace(/\D/g, ''))) return s.validationPhone;
    if (mode === 'register' && !dateOfBirth) return s.validationDob;
    if (reasonForVisit.trim().length < 3) return s.validationReason;
    if (needAccountFields) {
      const normLogin = loginId.trim().toLowerCase();
      if (
        !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(normLogin) &&
        !/^[a-z0-9._-]{3,40}$/.test(normLogin)
      ) {
        return s.validationLoginId;
      }
      if (password.length < 6) return s.validationPassword;
    }
    return null;
  };

  const handleReviewStep = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateRegisterForm();
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep('confirm');
  };

  const handleFinalSubmit = async () => {
    setError(null);
    setSubmitting(true);
    submittingRef.current = true;
    const cleanPhone = phone.replace(/\D/g, '');
    try {
      let patientId = user?.id ?? '';
      if (needAccountFields) {
        const regRes = await registerPatient({
          fullName: fullName.trim(),
          loginId: loginId.trim().toLowerCase(),
          phone: cleanPhone,
          password,
          preferredLanguage: language,
          dateOfBirth: dateOfBirth || undefined,
          gender: gender || undefined,
          address: address.trim() || undefined,
        });
        patientId = regRes.id;
      }

      const bookRes = await apiClient.createPatientBooking({
        patientName: fullName.trim(),
        phone: cleanPhone,
        department,
        language,
        preferredDoctorId: preferredDoctorId || null,
        preferredDate,
        timeSlot,
        reasonForVisit: reasonForVisit.trim(),
        source: 'web',
      });

      const realToken = bookRes.booking.tokenNumber;
      setConfirmed({
        patientId,
        patientName: bookRes.booking.patientName,
        tokenNumber: realToken,
        department: bookRes.booking.department,
        preferredDate: bookRes.booking.preferredDate ?? preferredDate,
        timeSlot: bookRes.booking.timeSlot ?? timeSlot,
        status: bookRes.booking.status,
        phone: bookRes.booking.phone,
      });
      setStep('done');
      onTokenTracked({ tokenNumber: realToken, phone: cleanPhone });
      onMonitorState('confirmed', realToken);
      onSpeakPrompt?.(`${s.registrationDone} ${s.tokenNumber}: ${realToken}.`);
      pushToast({
        type: 'success',
        title: `${realToken}`,
        message: st[bookRes.booking.status],
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to complete registration.'
      );
      setStep('form');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login('patient', loginUser, loginPass);
      pushToast({ type: 'success', title: s.signIn });
      onSwitchMode('check');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTokenLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLookupResult(null);
    setSubmitting(true);
    const rawClean = lookupToken.trim().toUpperCase().replace(/\s+/g, '');
    const normalizedToken = /^\d{2,6}$/.test(rawClean)
      ? `SC-${rawClean}`
      : /^SC-?(\d{2,6})$/.test(rawClean)
      ? rawClean.replace(/^SC-?/, 'SC-')
      : rawClean;
    const cleanPhone = lookupPhone.replace(/\D/g, '');
    try {
      const res = await apiClient.lookupTokenStatus(normalizedToken, cleanPhone);
      setLookupToken(res.booking.tokenNumber);
      setLookupResult(res.booking);
      onTokenTracked({ tokenNumber: res.booking.tokenNumber, phone: cleanPhone });
      onMonitorState('confirmed', res.booking.tokenNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to look up token.');
    } finally {
      setSubmitting(false);
    }
  };

  const headerTitle =
    mode === 'register'
      ? s.deskTerminalRegister
      : mode === 'book'
      ? s.deskTerminalBook
      : mode === 'login'
      ? s.deskTerminalLogin
      : mode === 'check'
      ? s.deskTerminalCheck
      : s.deskTerminalToken;

  return (
    <aside
      className="fixed top-16 right-3 bottom-4 z-40 w-[min(94vw,460px)] rounded-2xl bg-white text-[#0F1F38] shadow-2xl border border-[#CBD5E1] flex flex-col overflow-hidden"
      role="dialog"
      aria-label={headerTitle}
    >
      {/* Terminal header */}
      <div className="shrink-0 flex items-center justify-between px-4 py-3 bg-[#0F1F38] text-white">
        <div className="flex items-center gap-2 min-w-0">
          <Monitor className="w-4 h-4 text-[#7FE0D8] shrink-0" />
          <p className="text-xs font-semibold tracking-wide truncate">{headerTitle}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={CLINIC_STRINGS[uiLanguage].close}
          className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div ref={scrollBodyRef} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* MODE: REGISTER OR BOOK */}
        {isBookingForm && step === 'form' && (
          <form onSubmit={handleReviewStep} className="space-y-3.5">
            <p className="text-xs text-[#52637A] bg-[#EDF7F6] border border-[#CDE8E6] rounded-xl p-3">
              {s.registerIntro}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="vc-name" className="block text-xs font-semibold mb-1">
                  {s.fullName}
                </label>
                <input
                  id="vc-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="vc-dob" className="block text-xs font-semibold mb-1">
                  {s.dob}
                </label>
                <input
                  id="vc-dob"
                  type="date"
                  required={mode === 'register'}
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="vc-phone" className="block text-xs font-semibold mb-1">
                  {s.phone}
                </label>
                <input
                  id="vc-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="w-full h-9 px-3 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="vc-gender" className="block text-xs font-semibold mb-1">
                  {s.gender}
                </label>
                <select
                  id="vc-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full h-9 px-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                >
                  <option value="">{s.genderPreferNot}</option>
                  <option value="Female">{s.genderFemale}</option>
                  <option value="Male">{s.genderMale}</option>
                  <option value="Other">{s.genderOther}</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="vc-addr" className="block text-xs font-semibold mb-1">
                {s.address}
              </label>
              <input
                id="vc-addr"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="vc-reason" className="block text-xs font-semibold mb-1">
                {s.reasonForVisit}
              </label>
              <input
                id="vc-reason"
                type="text"
                required
                value={reasonForVisit}
                onChange={(e) => setReasonForVisit(e.target.value)}
                className="w-full h-9 px-3 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="vc-dept" className="block text-xs font-semibold mb-1">
                  {s.department}
                </label>
                <select
                  id="vc-dept"
                  value={department}
                  onChange={(e) => {
                    setDepartment(e.target.value as Department);
                    setPreferredDoctorId('');
                  }}
                  className="w-full h-9 px-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="vc-doc" className="block text-xs font-semibold mb-1">
                  {s.preferredDoctor}
                </label>
                <select
                  id="vc-doc"
                  value={preferredDoctorId}
                  onChange={(e) => setPreferredDoctorId(e.target.value)}
                  className="w-full h-9 px-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                >
                  <option value="">{s.anyDoctor}</option>
                  {deptDoctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name} ({doc.available ? s.available : s.away})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="vc-date" className="block text-xs font-semibold mb-1">
                  {s.preferredDate}
                </label>
                <input
                  id="vc-date"
                  type="date"
                  min={getTodayISO()}
                  value={preferredDate}
                  onChange={(e) => {
                    if (e.target.value) setPreferredDate(e.target.value);
                  }}
                  className="w-full h-9 px-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg bg-white"
                />
                {preferredDate && (
                  <p className="mt-1 text-[10px] text-[#0D7A75] font-medium">
                    {formatSlotDateFull(preferredDate)}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="vc-slot" className="block text-xs font-semibold mb-1">
                  {s.preferredTime}
                </label>
                <select
                  id="vc-slot"
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className="w-full h-9 px-2 text-sm font-mono border border-[#CBD5E1] rounded-lg bg-white"
                >
                  {CLINIC_TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {needAccountFields && (
              <div className="pt-2 border-t border-[#E2E8F0] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#0F1F38]">{s.portalLoginSection}</p>
                  <button
                    type="button"
                    onClick={() => onSwitchMode('login')}
                    className="text-[11px] font-semibold text-[#0D7A75] hover:underline cursor-pointer"
                  >
                    {s.signIn}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="vc-login" className="block text-xs font-semibold mb-1">
                      {s.loginId}
                    </label>
                    <input
                      id="vc-login"
                      type="text"
                      required
                      value={loginId}
                      onChange={(e) => setLoginId(e.target.value)}
                      className="w-full h-9 px-3 text-sm border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="vc-pass" className="block text-xs font-semibold mb-1">
                      {s.password}
                    </label>
                    <input
                      id="vc-pass"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full h-9 px-3 text-sm border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={onReturnToLobby}
                className="px-3 py-2 text-xs font-medium text-[#52637A] hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                {CLINIC_STRINGS[uiLanguage].backToLobby}
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>{s.reviewAndConfirm}</span>
              </button>
            </div>
          </form>
        )}

        {isBookingForm && step === 'confirm' && (
          <div className="space-y-4">
            <h3 className="font-display font-bold text-base text-[#0F1F38]">
              {s.confirmHeading}
            </h3>
            <dl className="divide-y divide-[#E2E8F0] text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-4">
              <div className="py-2 flex justify-between gap-3"><dt className="text-[#52637A]">{s.patientName}</dt><dd className="font-semibold text-right">{fullName}</dd></div>
              {dateOfBirth && <div className="py-2 flex justify-between gap-3"><dt className="text-[#52637A]">{s.dob}</dt><dd className="font-mono text-right">{dateOfBirth}</dd></div>}
              <div className="py-2 flex justify-between gap-3"><dt className="text-[#52637A]">{s.phone}</dt><dd className="font-mono text-right">{phone}</dd></div>
              <div className="py-2 flex justify-between gap-3"><dt className="text-[#52637A]">{s.department}</dt><dd className="font-medium text-right">{department}</dd></div>
              <div className="py-2 flex justify-between gap-3"><dt className="text-[#52637A]">{s.slotLabel}</dt><dd className="font-medium text-[#0D7A75] text-right">{formatSlotDate(preferredDate)} · {timeSlot}</dd></div>
              <div className="py-2 flex justify-between gap-3"><dt className="text-[#52637A]">{s.reasonForVisit}</dt><dd className="text-right max-w-[210px] truncate">{reasonForVisit}</dd></div>
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStep('form')}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium border border-[#CBD5E1] rounded-lg cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{s.editDetails}</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinalSubmit()}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] disabled:opacity-60 rounded-xl cursor-pointer"
              >
                {submitting ? s.submitting : s.confirmAndIssue}
              </button>
            </div>
          </div>
        )}

        {isBookingForm && step === 'done' && confirmed && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#EDF7F6] border border-[#0D7A75]/30 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#0D7A75] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-[#0F1F38]">{s.registrationDone}</p>
                <p className="mt-1 font-mono text-3xl font-bold text-[#0D7A75] tabular-nums">
                  {confirmed.tokenNumber}
                </p>
              </div>
            </div>
            <dl className="divide-y divide-[#E2E8F0] text-xs border border-[#E2E8F0] rounded-xl px-4">
              <div className="py-2 flex justify-between gap-3"><dt className="text-[#52637A]">{s.patientId}</dt><dd className="font-mono text-[11px]">{confirmed.patientId}</dd></div>
              <div className="py-2 flex justify-between gap-3"><dt className="text-[#52637A]">{s.patientName}</dt><dd className="font-semibold">{confirmed.patientName}</dd></div>
              <div className="py-2 flex justify-between gap-3"><dt className="text-[#52637A]">{s.department}</dt><dd>{confirmed.department}</dd></div>
              <div className="py-2 flex justify-between gap-3"><dt className="text-[#52637A]">{s.slotLabel}</dt><dd className="font-medium text-[#0D7A75] text-right">{formatSlotDate(confirmed.preferredDate)} · {confirmed.timeSlot}</dd></div>
              <div className="py-2 flex justify-between gap-3"><dt className="text-[#52637A]">{s.statusLabel}</dt><dd><StatusLabel status={confirmed.status} compact /></dd></div>
            </dl>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onGoToWaiting({ tokenNumber: confirmed.tokenNumber, phone: confirmed.phone })}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl cursor-pointer"
              >
                {s.goToWaiting}
              </button>
              <button
                type="button"
                onClick={() => navigate('/patient')}
                className="w-full py-2 text-xs font-semibold text-[#0F1F38] border border-[#CBD5E1] hover:bg-slate-50 rounded-xl cursor-pointer"
              >
                {s.openPatientPortal}
              </button>
            </div>
          </div>
        )}

        {/* MODE: LOGIN */}
        {mode === 'login' && (
          <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
            <p className="text-xs text-[#52637A] bg-[#EDF7F6] border border-[#CDE8E6] rounded-xl p-3">
              {s.loginIntro}
            </p>
            <div>
              <label htmlFor="vl-id" className="block text-xs font-semibold mb-1">
                {s.loginId}
              </label>
              <input
                id="vl-id"
                type="text"
                required
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="vl-pass" className="block text-xs font-semibold mb-1">
                {s.password}
              </label>
              <input
                id="vl-pass"
                type="password"
                required
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="px-3 py-2 text-xs font-medium text-[#52637A] hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  {CLINIC_STRINGS[uiLanguage].backToLobby}
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchMode('register')}
                  className="px-2 py-2 text-xs font-semibold text-[#0D7A75] hover:underline cursor-pointer"
                >
                  {s.choiceRegister}
                </button>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] disabled:opacity-60 rounded-xl cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>{submitting ? s.signingIn : s.signIn}</span>
              </button>
            </div>
          </form>
        )}

        {/* MODE: CHECK OR TOKEN LOOKUP */}
        {(mode === 'check' || mode === 'token') && (
          <div className="space-y-4">
            {mode === 'check' && user?.role === 'patient' ? (
              loadingBookings ? (
                <p className="text-sm text-[#52637A] py-4 text-center">{s.checking}</p>
              ) : myBookings.length === 0 ? (
                <div className="text-center py-6 space-y-3">
                  <Ticket className="w-8 h-8 text-[#0D7A75] mx-auto" />
                  <p className="text-sm font-medium">{s.noAppointments}</p>
                  <button
                    type="button"
                    onClick={() => onSwitchMode('book')}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#0D7A75] rounded-xl cursor-pointer"
                  >
                    {s.bookNewToken}
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {myBookings.slice(0, 5).map((b) => (
                    <div key={b.id} className="p-3.5 rounded-xl border border-[#E2E8F0] bg-[#FAFCFE] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-lg font-bold text-[#0F1F38]">{b.tokenNumber}</span>
                        <span className="text-[11px] font-semibold text-[#0D7A75]">
                          {st[b.status]}
                        </span>
                      </div>
                      <p className="text-xs text-[#52637A]">
                        {b.department}
                        {b.preferredDate ? ` · ${formatSlotDate(b.preferredDate)}` : ''}
                        {b.timeSlot ? ` · ${b.timeSlot}` : ''}
                      </p>
                      <button
                        type="button"
                        onClick={() => onGoToWaiting({ tokenNumber: b.tokenNumber, phone: b.phone })}
                        className="w-full py-1.5 text-xs font-semibold text-[#0D7A75] bg-[#EDF7F6] hover:bg-[#dcefeb] rounded-lg cursor-pointer"
                      >
                        {s.goToWaiting}
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onSwitchMode('book')}
                      className="flex-1 py-2 text-xs font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl cursor-pointer"
                    >
                      {s.bookNewToken}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/patient')}
                      className="flex-1 py-2 text-xs font-semibold text-[#0F1F38] border border-[#CBD5E1] rounded-xl cursor-pointer"
                    >
                      {s.openPatientPortal}
                    </button>
                  </div>
                </div>
              )
            ) : (
              <form onSubmit={(e) => void handleTokenLookup(e)} className="space-y-3.5">
                <p className="text-xs text-[#52637A] bg-[#EDF7F6] border border-[#CDE8E6] rounded-xl p-3">
                  {s.tokenIntro}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="tk-num" className="block text-xs font-semibold mb-1">
                      {s.tokenNumber}
                    </label>
                    <input
                      id="tk-num"
                      type="text"
                      required
                      value={lookupToken}
                      onChange={(e) => setLookupToken(e.target.value.toUpperCase())}
                      placeholder="SC-101"
                      className="w-full h-10 px-3 text-sm font-mono uppercase border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="tk-phone" className="block text-xs font-semibold mb-1">
                      {s.phone}
                    </label>
                    <input
                      id="tk-phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      value={lookupPhone}
                      onChange={(e) => setLookupPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] disabled:opacity-60 rounded-xl cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>{submitting ? s.checking : s.checkTokenStatus}</span>
                </button>
              </form>
            )}

            {lookupResult && (
              <div className="p-4 rounded-xl bg-[#EDF7F6] border border-[#0D7A75]/30 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-2xl font-bold text-[#0F1F38]">
                    {lookupResult.tokenNumber}
                  </span>
                  <span className="text-xs font-semibold text-[#0D7A75]">
                    {st[lookupResult.status]}
                  </span>
                </div>
                <p className="text-xs text-[#293E5C]">
                  {lookupResult.department}
                  {lookupResult.timeSlot ? ` · ${lookupResult.timeSlot}` : ''}
                </p>
                {lookupResult.assignedDoctor ? (
                  <p className="text-xs font-medium text-[#0D7A75]">
                    {lookupResult.assignedDoctor.name} ({lookupResult.assignedDoctor.room})
                  </p>
                ) : (
                  <p className="text-xs text-[#52637A]">{s.awaitingVerification}</p>
                )}
                <p className="text-[11px] text-[#52637A]">
                  {s.demoWaitPrefix}:{' '}
                  <strong>{formatWaitDuration(lookupResult.waitEstimate.estimatedMinutes)}</strong>{' '}
                  ({s.demoWaitNote}).
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onGoToWaiting({
                      tokenNumber: lookupResult.tokenNumber,
                      phone: lookupPhone.replace(/\D/g, ''),
                    })
                  }
                  className="w-full py-2 text-xs font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-lg cursor-pointer"
                >
                  {s.goToWaiting}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
