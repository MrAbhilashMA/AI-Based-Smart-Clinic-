import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiClient, type AuthUser } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { DEPARTMENTS } from '../../data/seedData';
import type { Department, Doctor, LanguageCode } from '../../types/clinic';
import {
  CLINIC_TIME_SLOTS,
  formatSlotDate,
  getTodayISO,
} from '../../utils/bookingSlots';
import { AppointmentDatePicker } from '../shared/AppointmentDatePicker';

export interface InstantBookingModalProps {
  open: boolean;
  onClose: () => void;
  doctors: Doctor[];
  initialDepartment?: Department;
  initialDoctorId?: string;
  initialDate?: string;
  initialSlot?: string;
  initialLanguage?: LanguageCode;
}

type ModalStep = 'details' | 'auth' | 'confirmed';
type AuthTab = 'register' | 'login';

interface ConfirmedBookingSummary {
  tokenNumber: string;
  department: Department;
  date: string;
  slot: string;
  status: string;
  doctorName?: string;
  duplicateWarning?: string | null;
}

export function InstantBookingModal({
  open,
  onClose,
  doctors,
  initialDepartment = 'General Medicine',
  initialDoctorId = '',
  initialDate,
  initialSlot,
  initialLanguage = 'en',
}: InstantBookingModalProps) {
  const { user, login, registerPatient, navigate, pushToast } = useAuth();

  const [step, setStep] = useState<ModalStep>('details');
  const [authTab, setAuthTab] = useState<AuthTab>('register');

  // Booking fields
  const [selectedDate, setSelectedDate] = useState(initialDate ?? getTodayISO());
  const [selectedSlot, setSelectedSlot] = useState<string>(initialSlot ?? CLINIC_TIME_SLOTS[2]);
  const [department, setDepartment] = useState<Department>(initialDepartment);
  const [preferredDoctorId, setPreferredDoctorId] = useState(initialDoctorId);
  const [language, setLanguage] = useState<LanguageCode>(initialLanguage);
  const [patientName, setPatientName] = useState(user?.role === 'patient' ? user.displayName : '');
  const [phone, setPhone] = useState(
    user?.role === 'patient' ? (user.phone ?? '').replace(/\D/g, '').slice(0, 10) : ''
  );

  // Inline auth fields (for logged-out visitors)
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<ConfirmedBookingSummary | null>(null);

  // Reset and pre-fill whenever the modal opens
  useEffect(() => {
    if (!open) return;
    setStep('details');
    setAuthTab('register');
    setDepartment(initialDepartment);
    setPreferredDoctorId(initialDoctorId);
    setSelectedDate(initialDate ?? getTodayISO());
    setSelectedSlot(initialSlot ?? CLINIC_TIME_SLOTS[2]);
    setLanguage(initialLanguage);
    setPatientName(user?.role === 'patient' ? user.displayName : '');
    setPhone(user?.role === 'patient' ? (user.phone ?? '').replace(/\D/g, '').slice(0, 10) : '');
    setLoginId('');
    setPassword('');
    setError(null);
    setSubmitting(false);
    setConfirmed(null);
  }, [open, initialDepartment, initialDoctorId, initialDate, initialSlot, initialLanguage]);

  // Body scroll lock and Escape-to-close while open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, submitting]);

  const deptDoctors = useMemo(
    () => doctors.filter((d) => d.department === department),
    [doctors, department]
  );

  const selectedDoctor = useMemo(
    () => doctors.find((d) => d.id === preferredDoctorId) ?? null,
    [doctors, preferredDoctorId]
  );

  if (!open) return null;

  const submitBookingForUser = async (authUser: AuthUser) => {
    const finalName = (patientName.trim() || authUser.displayName || '').trim();
    const finalPhone = (
      phone.replace(/\D/g, '') ||
      (authUser.phone ?? '').replace(/\D/g, '')
    ).slice(0, 10);

    if (finalName.length < 2) {
      setStep('details');
      setError('Please enter a valid patient name (at least 2 characters).');
      return;
    }
    if (!/^\d{10}$/.test(finalPhone)) {
      setStep('details');
      setError('Please enter a valid 10-digit mobile number to confirm your token.');
      return;
    }

    const res = await apiClient.createPatientBooking({
      patientName: finalName,
      phone: finalPhone,
      department,
      language,
      preferredDoctorId: preferredDoctorId || null,
      preferredDate: selectedDate,
      timeSlot: selectedSlot,
      source: 'web',
    });

    setConfirmed({
      tokenNumber: res.booking.tokenNumber,
      department: res.booking.department,
      date: res.booking.preferredDate ?? selectedDate,
      slot: res.booking.timeSlot ?? selectedSlot,
      status: res.booking.status,
      doctorName: selectedDoctor?.name,
      duplicateWarning: res.booking.duplicateWarning,
    });
    setStep('confirmed');
    pushToast({
      type: 'success',
      title: `Token ${res.booking.tokenNumber} submitted`,
      message: res.booking.duplicateWarning
        ? `${res.booking.duplicateWarning} Pending verification.`
        : 'Status is Pending Verification until confirmed by the clinic.',
    });
  };

  const handleDetailsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (user?.role === 'patient') {
      if (patientName.trim().length < 2) {
        setError('Please enter the patient name (at least 2 characters).');
        return;
      }
      if (!/^\d{10}$/.test(phone.replace(/\D/g, ''))) {
        setError('Please enter a valid 10-digit mobile number.');
        return;
      }
      setSubmitting(true);
      try {
        await submitBookingForUser(user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to submit booking.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Logged-out visitor: proceed to inline Sign In / Register step inside this same modal
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone && cleanPhone.length !== 10) {
      setError('Enter a complete 10-digit mobile number, or leave blank to sign in first.');
      return;
    }
    setAuthTab(patientName.trim() || cleanPhone ? 'register' : 'login');
    setStep('auth');
  };

  const handleAuthAndBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normLoginId = loginId.trim().toLowerCase();
    if (!normLoginId) {
      setError('Enter your email or username.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (authTab === 'register') {
      if (patientName.trim().length < 2) {
        setError('Enter the patient full name (at least 2 characters).');
        return;
      }
      if (!/^\d{10}$/.test(phone.replace(/\D/g, ''))) {
        setError('Enter a valid 10-digit mobile number.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const authUser =
        authTab === 'register'
          ? await registerPatient({
              fullName: patientName.trim(),
              loginId: normLoginId,
              phone: phone.replace(/\D/g, ''),
              password,
              preferredLanguage: language,
            })
          : await login('patient', normLoginId, password);

      await submitBookingForUser(authUser);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookAnother = () => {
    setConfirmed(null);
    setError(null);
    setStep('details');
    if (user?.role === 'patient') {
      setPatientName(user.displayName);
      setPhone((user.phone ?? '').replace(/\D/g, '').slice(0, 10));
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#091324]/60 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="instant-booking-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="relative w-full max-w-2xl bg-white text-[#0F1F38] rounded-2xl border border-[#E2E8F0] shadow-2xl my-auto max-h-[92vh] flex flex-col overflow-hidden animate-subtle-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E2E8F0] bg-[#FAFCFE] flex items-start justify-between gap-4 shrink-0">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0D7A75]">
              {step === 'details'
                ? 'Instant Appointment Booking'
                : step === 'auth'
                ? 'Quick Patient Sign In'
                : 'Booking Request Submitted'}
            </p>
            <h2
              id="instant-booking-title"
              className="mt-0.5 font-display font-bold text-lg sm:text-xl text-[#0F1F38]"
            >
              {step === 'details'
                ? 'Reserve your clinic token'
                : step === 'auth'
                ? 'Confirm your patient account'
                : `Token ${confirmed?.tokenNumber ?? ''}`}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close booking dialog"
            className="p-2 rounded-lg text-[#52637A] hover:text-[#0F1F38] hover:bg-slate-200/70 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {step === 'details' && (
            <form onSubmit={(e) => void handleDetailsSubmit(e)} className="space-y-5">
              {/* Date Selector */}
              <AppointmentDatePicker
                id="modal-date"
                value={selectedDate}
                onChange={setSelectedDate}
              />

              {/* Time Slot Selector */}
              <div>
                <label className="block text-xs font-semibold text-[#0F1F38] mb-2">
                  Preferred Time Slot
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                  {CLINIC_TIME_SLOTS.map((slot) => {
                    const active = selectedSlot === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setSelectedSlot(slot)}
                        className={`py-2 px-2 rounded-lg border text-xs font-mono font-medium tabular-nums transition-colors cursor-pointer min-h-[36px] ${
                          active
                            ? 'border-[#0D7A75] bg-[#EDF7F6] text-[#095E5A] font-semibold'
                            : 'border-[#E2E8F0] bg-white text-[#293E5C] hover:border-[#0D7A75]'
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Department & Doctor */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="modal-dept"
                    className="block text-xs font-semibold text-[#0F1F38] mb-1.5"
                  >
                    Department
                  </label>
                  <select
                    id="modal-dept"
                    value={department}
                    onChange={(e) => {
                      setDepartment(e.target.value as Department);
                      setPreferredDoctorId('');
                    }}
                    className="w-full h-11 px-3 text-sm border border-[#CBD5E1] rounded-xl bg-white focus:border-[#0D7A75] focus:outline-none"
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
                    htmlFor="modal-doc"
                    className="block text-xs font-semibold text-[#0F1F38] mb-1.5"
                  >
                    Preferred Doctor (optional)
                  </label>
                  <select
                    id="modal-doc"
                    value={preferredDoctorId}
                    onChange={(e) => setPreferredDoctorId(e.target.value)}
                    className="w-full h-11 px-3 text-sm border border-[#CBD5E1] rounded-xl bg-white focus:border-[#0D7A75] focus:outline-none"
                  >
                    <option value="">Any available doctor</option>
                    {deptDoctors.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.name} {doc.available ? '(Available)' : '(Away)'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Patient Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label
                    htmlFor="modal-name"
                    className="block text-xs font-semibold text-[#0F1F38] mb-1.5"
                  >
                    Patient Name
                  </label>
                  <input
                    id="modal-name"
                    type="text"
                    required={user?.role === 'patient'}
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="Full name"
                    className="w-full h-11 px-3 text-sm border border-[#CBD5E1] rounded-xl bg-white focus:border-[#0D7A75] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="modal-phone"
                    className="block text-xs font-semibold text-[#0F1F38] mb-1.5"
                  >
                    Mobile Number
                  </label>
                  <input
                    id="modal-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required={user?.role === 'patient'}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit number"
                    className="w-full h-11 px-3 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-xl bg-white focus:border-[#0D7A75] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="modal-lang"
                    className="block text-xs font-semibold text-[#0F1F38] mb-1.5"
                  >
                    Language
                  </label>
                  <select
                    id="modal-lang"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                    className="w-full h-11 px-3 text-sm border border-[#CBD5E1] rounded-xl bg-white focus:border-[#0D7A75] focus:outline-none"
                  >
                    <option value="en">English</option>
                    <option value="kn">ಕನ್ನಡ (Kannada)</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#52637A]">
                  {user?.role === 'patient'
                    ? `Booking as ${user.displayName} · starts Pending Verification`
                    : 'Next step: quick Sign In or Create Account inside this window.'}
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] disabled:opacity-60 rounded-xl transition-colors cursor-pointer min-h-[46px] whitespace-nowrap"
                >
                  {user?.role === 'patient' ? (
                    <>
                      <CalendarCheck2 className="w-4 h-4" />
                      <span>{submitting ? 'Submitting…' : 'Confirm Token Request'}</span>
                    </>
                  ) : (
                    <>
                      <span>Continue to Confirm</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {step === 'auth' && (
            <div className="space-y-5">
              {/* Compact Booking Summary Pill */}
              <div className="p-3.5 rounded-xl bg-[#EDF7F6] border border-[#CDE8E6] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <p className="font-semibold text-[#095E5A]">
                    {department}
                    {selectedDoctor ? ` · ${selectedDoctor.name}` : ' · Any available doctor'}
                  </p>
                  <p className="text-[#293E5C]">
                    {formatSlotDate(selectedDate)} at{' '}
                    <span className="font-mono font-semibold">{selectedSlot}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep('details');
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[#0D7A75] hover:text-[#095E5A] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Change Slot</span>
                </button>
              </div>

              {/* Register / Sign In Toggle */}
              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setError(null);
                  }}
                  className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                    authTab === 'register'
                      ? 'bg-white text-[#0F1F38] shadow-xs'
                      : 'text-[#52637A] hover:text-[#0F1F38]'
                  }`}
                >
                  New Patient (Create Account)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setError(null);
                  }}
                  className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                    authTab === 'login'
                      ? 'bg-white text-[#0F1F38] shadow-xs'
                      : 'text-[#52637A] hover:text-[#0F1F38]'
                  }`}
                >
                  Existing Patient (Sign In)
                </button>
              </div>

              <form onSubmit={(e) => void handleAuthAndBook(e)} className="space-y-4">
                {authTab === 'register' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="modal-reg-name"
                        className="block text-xs font-semibold text-[#0F1F38] mb-1.5"
                      >
                        Full Name
                      </label>
                      <input
                        id="modal-reg-name"
                        type="text"
                        required
                        value={patientName}
                        onChange={(e) => setPatientName(e.target.value)}
                        placeholder="e.g., Arjun Mehta"
                        className="w-full h-11 px-3.5 text-sm border border-[#CBD5E1] rounded-xl focus:border-[#0D7A75] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="modal-reg-phone"
                        className="block text-xs font-semibold text-[#0F1F38] mb-1.5"
                      >
                        Mobile Number (10 digits)
                      </label>
                      <input
                        id="modal-reg-phone"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="9845012345"
                        className="w-full h-11 px-3.5 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-xl focus:border-[#0D7A75] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="modal-login-id"
                      className="block text-xs font-semibold text-[#0F1F38] mb-1.5"
                    >
                      Email or Username
                    </label>
                    <input
                      id="modal-login-id"
                      type="text"
                      required
                      autoComplete="username"
                      value={loginId}
                      onChange={(e) => setLoginId(e.target.value)}
                      placeholder={authTab === 'login' ? 'your@email.com' : 'Create login ID'}
                      className="w-full h-11 px-3.5 text-sm border border-[#CBD5E1] rounded-xl focus:border-[#0D7A75] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="modal-password"
                      className="block text-xs font-semibold text-[#0F1F38] mb-1.5"
                    >
                      Password {authTab === 'register' ? '(min 6 chars)' : ''}
                    </label>
                    <input
                      id="modal-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete={authTab === 'register' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full h-11 px-3.5 text-sm border border-[#CBD5E1] rounded-xl focus:border-[#0D7A75] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-start gap-2 text-[11px] text-[#52637A] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
                  <ShieldCheck className="w-4 h-4 text-[#0D7A75] shrink-0 mt-0.5" />
                  <p>
                    {authTab === 'register'
                      ? 'Creates your private patient account and submits your token request immediately.'
                      : 'Signs you into your patient account and submits the selected token right away.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setError(null);
                      setStep('details');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#293E5C] border border-[#CBD5E1] hover:bg-slate-50 rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] disabled:opacity-60 rounded-xl transition-colors cursor-pointer min-h-[46px] whitespace-nowrap"
                  >
                    <Lock className="w-4 h-4" />
                    <span>
                      {submitting
                        ? 'Submitting…'
                        : authTab === 'register'
                        ? 'Create Account & Book Token'
                        : 'Sign In & Book Token'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {step === 'confirmed' && confirmed && (
            <div className="py-4 text-center space-y-5">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#EDF7F6] border border-[#CDE8E6] flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-[#0D7A75]" />
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#095E5A]">
                  Token Request Submitted
                </p>
                <p className="font-mono text-4xl font-bold text-[#0F1F38] tabular-nums">
                  {confirmed.tokenNumber}
                </p>
                <p className="text-sm text-[#293E5C]">
                  {confirmed.department}
                  {confirmed.doctorName ? ` · ${confirmed.doctorName}` : ''}
                </p>
                <p className="text-xs text-[#52637A]">
                  {formatSlotDate(confirmed.date)} at {confirmed.slot} · Status:{' '}
                  <strong>{confirmed.status}</strong>
                </p>
              </div>

              {confirmed.duplicateWarning && (
                <p className="max-w-md mx-auto text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  {confirmed.duplicateWarning}
                </p>
              )}

              <p className="max-w-md mx-auto text-xs text-[#52637A] leading-relaxed">
                Your booking begins as <strong>Pending Verification</strong> and enters the
                doctor’s queue once confirmed by the front desk.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('/patient');
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl cursor-pointer min-h-[44px]"
                >
                  <span>Track My Token</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleBookAnother}
                  className="px-5 py-2.5 text-sm font-semibold text-[#0F1F38] bg-white border border-[#CBD5E1] hover:bg-slate-50 rounded-xl cursor-pointer min-h-[44px]"
                >
                  Book Another
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
