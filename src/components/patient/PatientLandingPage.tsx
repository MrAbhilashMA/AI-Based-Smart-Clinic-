import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Baby,
  Bone,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  FlaskConical,
  HeartPulse,
  MapPin,
  Menu,
  Mic,
  Phone,
  ShieldCheck,
  Stethoscope,
  X,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { PORTAL_MODE, useAuth } from '../../context/AuthContext';
import { DEPARTMENTS } from '../../data/seedData';
import type { Department, Doctor, LanguageCode } from '../../types/clinic';
import {
  CLINIC_TIME_SLOTS,
  formatSlotDate,
  getTodayISO,
} from '../../utils/bookingSlots';
import { AppointmentDatePicker } from '../shared/AppointmentDatePicker';
import { ClinicScrollHero } from './ClinicScrollHero';
import { InstantBookingModal } from './InstantBookingModal';
import { LiveOpdQueueSection } from './LiveOpdQueueSection';
import { ScrollReveal } from '../shared/ScrollReveal';
import { DoctorAvatar } from '../shared/DoctorAvatar';
import { CardSkeleton } from '../shared/LoadingSkeleton';

const SERVICES = [
  {
    title: 'General Medicine',
    department: 'General Medicine' as Department,
    description:
      'Primary outpatient consultations, seasonal illness reviews, routine health checks, and ongoing care plans.',
    icon: Stethoscope,
  },
  {
    title: 'Cardiology',
    department: 'Cardiology' as Department,
    description:
      'Blood pressure evaluation, heart health screening, ECG review, and preventive cardiac guidance.',
    icon: HeartPulse,
  },
  {
    title: 'Pediatrics',
    department: 'Pediatrics' as Department,
    description:
      'Calm, family-friendly outpatient care for infants, children, and adolescents including wellness visits.',
    icon: Baby,
  },
  {
    title: 'Orthopedics',
    department: 'Orthopedics' as Department,
    description:
      'Joint, spine, and sports-injury assessments with clear follow-up plans and mobility guidance.',
    icon: Bone,
  },
  {
    title: 'Diagnostics & Screening',
    department: 'General Medicine' as Department,
    description:
      'Basic vitals, preventive screening coordination, and organized follow-up consultations under one roof.',
    icon: FlaskConical,
  },
  {
    title: 'Preventive Care',
    department: 'General Medicine' as Department,
    description:
      'Structured annual check-ins and chronic wellness tracking with printable visit summaries.',
    icon: Activity,
  },
];

const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  en: 'English',
  kn: 'Kannada',
  hi: 'Hindi',
};

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Request a Token',
    desc: 'Choose your department, date, time slot, and optional doctor online or via voice booking.',
  },
  {
    step: '02',
    title: 'Front-Desk Verification',
    desc: 'Your request starts as Pending Verification so our desk confirms details before queueing.',
  },
  {
    step: '03',
    title: 'Doctor Assignment',
    desc: 'Once verified, you are assigned an available doctor and can see your live position and wait estimate.',
  },
  {
    step: '04',
    title: 'Consultation & Prescription',
    desc: 'After your visit, any released prescription becomes available to view and print in your portal.',
  },
];

/**
 * Public-facing patient clinic website (`/`).
 * STRICT ISOLATION: Never includes receptionist or doctor login links, staff navigation,
 * or staff routes anywhere on this page.
 */
export function PatientLandingPage({ onEnter3D }: { onEnter3D?: () => void } = {}) {
  const { user, navigate, pushToast } = useAuth();

  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Instant booking modal state
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [modalPreset, setModalPreset] = useState<{
    department: Department;
    doctorId: string;
  }>({ department: 'General Medicine', doctorId: '' });

  // Live public doctors directory
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctorsLoading, setDoctorsLoading] = useState(true);
  const [doctorsError, setDoctorsError] = useState<string | null>(null);

  // Public booking section state
  const [selectedDate, setSelectedDate] = useState(getTodayISO());
  const [selectedSlot, setSelectedSlot] = useState<string>(CLINIC_TIME_SLOTS[2]);
  const [department, setDepartment] = useState<Department>('General Medicine');
  const [preferredDoctorId, setPreferredDoctorId] = useState('');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [patientName, setPatientName] = useState(user?.displayName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedToken, setConfirmedToken] = useState<{
    tokenNumber: string;
    department: Department;
    date: string;
    slot: string;
    status: string;
  } | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (user?.role === 'patient') {
      if (!patientName && user.displayName) setPatientName(user.displayName);
      if (!phone && user.phone) setPhone(user.phone.replace(/\D/g, '').slice(0, 10));
    }
  }, [user, patientName, phone]);

  useEffect(() => {
    let active = true;
    setDoctorsLoading(true);
    apiClient
      .getPublicDoctors()
      .then((res) => {
        if (!active) return;
        setDoctors(res.doctors);
        setDoctorsError(null);
      })
      .catch((err) => {
        if (!active) return;
        setDoctorsError(err instanceof Error ? err.message : 'Unable to load clinic doctors.');
      })
      .finally(() => {
        if (active) setDoctorsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const deptDoctors = useMemo(
    () => doctors.filter((d) => d.department === department),
    [doctors, department]
  );

  const scrollToSection = (id: string) => {
    setMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const openBookingModal = (preset?: { department?: Department; doctorId?: string }) => {
    setMenuOpen(false);
    setModalPreset({
      department: preset?.department ?? department,
      doctorId: preset?.doctorId ?? '',
    });
    setBookingModalOpen(true);
  };

  const handleBookFromService = (dept: Department) => {
    setDepartment(dept);
    setPreferredDoctorId('');
    openBookingModal({ department: dept, doctorId: '' });
  };

  const handleBookFromDoctor = (doc: Doctor) => {
    setDepartment(doc.department);
    setPreferredDoctorId(doc.id);
    openBookingModal({ department: doc.department, doctorId: doc.id });
  };

  const handleAppointmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!user || user.role !== 'patient') {
      pushToast({
        type: 'info',
        title: 'Sign in to confirm your token',
        message: 'Create a free patient account or sign in to submit your appointment.',
      });
      navigate('/patient');
      return;
    }

    if (patientName.trim().length < 2) {
      setFormError('Please enter the patient name.');
      return;
    }
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanPhone)) {
      setFormError('Please enter a valid 10-digit mobile number.');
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
        preferredDate: selectedDate,
        timeSlot: selectedSlot,
        source: 'web',
      });
      setConfirmedToken({
        tokenNumber: res.booking.tokenNumber,
        department: res.booking.department,
        date: res.booking.preferredDate ?? selectedDate,
        slot: res.booking.timeSlot ?? selectedSlot,
        status: res.booking.status,
      });
      pushToast({
        type: 'success',
        title: `Token ${res.booking.tokenNumber} submitted`,
        message: 'Status is Pending Verification until confirmed by the clinic.',
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const navLinks = [
    { label: 'Home', id: 'home' },
    { label: 'Services', id: 'services' },
    { label: 'Doctors', id: 'doctors' },
    { label: 'Live Queue', id: 'live-queue' },
    { label: 'Appointments', id: 'appointments' },
    { label: 'About Us', id: 'about' },
    { label: 'Contact', id: 'contact' },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#0F1F38] flex flex-col">
      {/* Sticky Frosted-Glass Navbar (ZERO staff links) */}
      <header
        className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${
          scrolled
            ? 'glass-nav border-b border-[#E2E8F0] shadow-xs text-[#0F1F38]'
            : 'bg-[#091324]/28 backdrop-blur-md border-b border-white/12 text-white'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('home');
            }}
            className="flex items-center gap-2.5 font-display font-bold text-lg tracking-tight whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-lg bg-[#0D7A75] text-white text-xs font-bold flex items-center justify-center">
              SC
            </span>
            <span>Smart Clinic</span>
          </a>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-6">
            {navLinks.map((link) => (
              <a
                key={link.id}
                href={`#${link.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  if (link.id === 'appointments') {
                    openBookingModal();
                  } else {
                    scrollToSection(link.id);
                  }
                }}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  scrolled
                    ? 'text-[#293E5C] hover:text-[#0D7A75]'
                    : 'text-white/90 hover:text-[#7FE0D8]'
                }`}
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {onEnter3D && (
              <button
                type="button"
                onClick={onEnter3D}
                className={`hidden sm:inline-flex px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer min-h-[40px] items-center whitespace-nowrap shrink-0 ${
                  scrolled
                    ? 'border-[#0D7A75]/40 text-[#0D7A75] hover:bg-[#EDF7F6]'
                    : 'border-white/35 text-white hover:bg-white/15'
                }`}
              >
                3D Clinic Tour
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/patient')}
              className={`px-4 py-2 text-sm font-semibold rounded-xl transition-colors cursor-pointer min-h-[40px] whitespace-nowrap shrink-0 ${
                scrolled
                  ? 'bg-[#0D7A75] hover:bg-[#095E5A] text-white'
                  : 'bg-white text-[#091324] hover:bg-[#EDF7F6]'
              }`}
            >
              {user?.role === 'patient' ? 'My Portal' : 'Patient Login'}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className={`lg:hidden p-2 rounded-lg cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center ${
                scrolled ? 'hover:bg-slate-100' : 'hover:bg-white/15'
              }`}
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {menuOpen && (
          <div className="lg:hidden bg-white border-t border-[#E2E8F0] text-[#0F1F38] px-6 py-4 space-y-1 shadow-lg">
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => {
                  if (link.id === 'appointments') {
                    openBookingModal();
                  } else {
                    scrollToSection(link.id);
                  }
                }}
                className="block w-full text-left py-3 text-sm font-medium text-[#293E5C] hover:text-[#0D7A75] border-b border-[#F1F5F9] last:border-b-0 cursor-pointer"
              >
                {link.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* 1. Pinned 3D Scroll-Driven Clinic Walkthrough Hero */}
        <ClinicScrollHero
          onBookClick={() => openBookingModal()}
          onExploreClick={() => scrollToSection('services')}
        />

        {/* 2. Services Section */}
        <section id="services" className="py-20 sm:py-24 px-6 bg-white">
          <div className="max-w-7xl mx-auto">
            <ScrollReveal className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D7A75]">
                Clinical Services
              </p>
              <h2 className="mt-2 font-display font-bold text-3xl sm:text-4xl text-[#0F1F38] tracking-tight">
                Thoughtful outpatient care across key specialties.
              </h2>
              <p className="mt-3 text-base text-[#52637A] leading-relaxed">
                Every visit follows a clear token flow so you spend less time wondering when you
                will be called and more time with your doctor.
              </p>
            </ScrollReveal>

            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {SERVICES.map((svc, idx) => {
                const Icon = svc.icon;
                return (
                  <ScrollReveal key={svc.title} delayMs={idx * 60}>
                    <div className="group h-full bg-[#FAFCFE] hover:bg-white border border-[#E2E8F0] hover:border-[#0D7A75]/40 rounded-2xl p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg flex flex-col justify-between">
                      <div>
                        <div className="w-11 h-11 rounded-xl bg-[#E6F4F3] text-[#0D7A75] flex items-center justify-center transition-transform duration-300 group-hover:scale-105">
                          <Icon className="w-5 h-5" />
                        </div>
                        <h3 className="mt-5 font-display font-semibold text-lg text-[#0F1F38]">
                          {svc.title}
                        </h3>
                        <p className="mt-2 text-sm text-[#52637A] leading-relaxed">
                          {svc.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleBookFromService(svc.department)}
                        className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D7A75] hover:text-[#095E5A] cursor-pointer w-fit"
                      >
                        <span>Book {svc.department}</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                      </button>
                    </div>
                  </ScrollReveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. Live Doctors Directory */}
        <section
          id="doctors"
          className="py-20 sm:py-24 px-6 bg-gradient-to-b from-[#EDF7F6]/70 via-[#F5F7FA] to-[#F5F7FA]"
        >
          <div className="max-w-7xl mx-auto">
            <ScrollReveal className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D7A75]">
                  Our Medical Team
                </p>
                <h2 className="mt-2 font-display font-bold text-3xl sm:text-4xl text-[#0F1F38] tracking-tight">
                  Specialists connected to our live clinic queue.
                </h2>
                <p className="mt-3 text-base text-[#52637A]">
                  Availability reflects live status from our clinic directory. Request a preferred
                  doctor when booking your token.
                </p>
              </div>
            </ScrollReveal>

            <div className="mt-12">
              {doctorsLoading ? (
                <CardSkeleton count={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" />
              ) : doctorsError ? (
                <div className="bg-white border border-red-200 rounded-2xl p-6 text-sm text-red-900">
                  {doctorsError}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {doctors.map((doc, idx) => (
                    <ScrollReveal key={doc.id} delayMs={idx * 70}>
                      <article className="h-full bg-white border border-[#E2E8F0] rounded-2xl p-6 flex flex-col justify-between hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <DoctorAvatar doctor={doc} size="lg" />
                            <span
                              className={`text-xs font-semibold whitespace-nowrap ${
                                doc.available ? 'text-emerald-700' : 'text-[#64748B]'
                              }`}
                            >
                              {doc.available ? 'Available' : 'Away'}
                            </span>
                          </div>

                          <h3 className="mt-5 font-display font-bold text-lg text-[#0F1F38]">
                            {doc.name}
                          </h3>
                          <p className="text-sm font-medium text-[#0D7A75]">{doc.department}</p>
                          <p className="mt-2 text-xs text-[#52637A] leading-relaxed">
                            {doc.qualification}
                          </p>

                          <dl className="mt-4 pt-4 border-t border-[#F1F5F9] space-y-1.5 text-xs text-[#52637A]">
                            <div className="flex justify-between gap-2">
                              <dt>Room</dt>
                              <dd className="font-mono font-medium text-[#0F1F38]">{doc.room}</dd>
                            </div>
                            <div className="flex justify-between gap-2">
                              <dt>Experience</dt>
                              <dd className="font-mono tabular-nums text-[#0F1F38]">
                                {doc.experienceYears} yrs
                              </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                              <dt>Languages</dt>
                              <dd className="text-right text-[#0F1F38]">
                                {doc.languages.map((l) => LANGUAGE_LABELS[l]).join(', ')}
                              </dd>
                            </div>
                          </dl>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleBookFromDoctor(doc)}
                          className="mt-5 w-full py-2.5 px-4 text-sm font-semibold text-[#0F1F38] bg-[#F5F7FA] hover:bg-[#0D7A75] hover:text-white rounded-xl transition-colors cursor-pointer min-h-[42px]"
                        >
                          Request Token
                        </button>
                      </article>
                    </ScrollReveal>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 4. Clear 4-Step Workflow */}
        <section id="how-it-works" className="py-20 px-6 bg-[#0F1F38] text-white">
          <div className="max-w-7xl mx-auto">
            <ScrollReveal className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7FE0D8]">
                How Token Booking Works
              </p>
              <h2 className="mt-2 font-display font-bold text-3xl sm:text-4xl text-white tracking-tight">
                A clear four-step journey from request to prescription.
              </h2>
            </ScrollReveal>

            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {WORKFLOW_STEPS.map((item, idx) => (
                <ScrollReveal key={item.step} delayMs={idx * 70}>
                  <div className="h-full glass-dark rounded-2xl p-6 space-y-3">
                    <span className="font-mono text-2xl font-bold text-[#7FE0D8] tabular-nums">
                      {item.step}
                    </span>
                    <h3 className="font-display font-semibold text-base text-white">
                      {item.title}
                    </h3>
                    <p className="text-sm text-white/78 leading-relaxed">{item.desc}</p>
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Real-Time Live OPD Queue Section */}
        <LiveOpdQueueSection
          onBookDepartment={(dept) => handleBookFromService(dept)}
        />

        {/* 6. Interactive Appointment Booking Section */}
        <section id="appointments" className="py-20 sm:py-24 px-6 bg-white">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <ScrollReveal className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D7A75]">
                  Appointments
                </p>
                <h2 className="mt-2 font-display font-bold text-3xl sm:text-4xl text-[#0F1F38] tracking-tight">
                  Reserve your preferred date and time slot.
                </h2>
                <p className="mt-3 text-base text-[#52637A] leading-relaxed">
                  Select a clinic department, preferred date, and slot below. All new requests
                  begin as <strong>Pending Verification</strong> until confirmed by our front desk.
                </p>
              </div>

              <div className="rounded-2xl overflow-hidden border border-[#E2E8F0] aspect-[16/10] bg-[#EDF7F6]">
                <img
                  src="/src/assets/images/clinic_consultation_room_1797868288064.jpg"
                  alt="Quiet outpatient consultation room"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="p-4 rounded-xl bg-[#EDF7F6] border border-[#CDE8E6] space-y-1">
                  <Mic className="w-4 h-4 text-[#0D7A75]" />
                  <p className="font-semibold text-[#0F1F38]">Voice Booking</p>
                  <p className="text-xs text-[#52637A]">
                    Kannada, English & Hindi inside your Patient Portal.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#EEF5FC] border border-[#CFE0F5] space-y-1">
                  <Clock className="w-4 h-4 text-[#1D63B8]" />
                  <p className="font-semibold text-[#0F1F38]">Wait Estimates</p>
                  <p className="text-xs text-[#52637A]">
                    Transparent arithmetic baseline (not real AI/ML prediction).
                  </p>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal className="lg:col-span-7" delayMs={100}>
              {confirmedToken ? (
                <div className="bg-[#EDF7F6] border border-[#0D7A75]/30 rounded-2xl p-8 space-y-5">
                  <CheckCircle2 className="w-10 h-10 text-[#0D7A75]" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#095E5A]">
                      Token Request Submitted
                    </p>
                    <p className="mt-1 font-mono text-4xl font-bold text-[#0F1F38] tabular-nums">
                      {confirmedToken.tokenNumber}
                    </p>
                    <p className="mt-2 text-sm text-[#293E5C]">
                      {confirmedToken.department} · {formatSlotDate(confirmedToken.date)} at{' '}
                      {confirmedToken.slot}
                    </p>
                    <p className="mt-1 text-xs text-[#52637A]">
                      Status: <strong>{confirmedToken.status}</strong> — Open your portal to track
                      live queue progress.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => navigate('/patient')}
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl cursor-pointer min-h-[44px]"
                    >
                      Track My Token
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmedToken(null)}
                      className="px-5 py-2.5 text-sm font-semibold text-[#0F1F38] bg-white border border-[#CBD5E1] rounded-xl cursor-pointer min-h-[44px]"
                    >
                      Book Another
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleAppointmentSubmit(e)}
                  className="bg-[#FAFCFE] border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6"
                >
                  {formError && (
                    <p className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">
                      {formError}
                    </p>
                  )}

                  {/* Date Selector */}
                  <AppointmentDatePicker
                    id="pub-date"
                    value={selectedDate}
                    onChange={setSelectedDate}
                  />

                  {/* Time Slot Selector */}
                  <div>
                    <label className="block text-sm font-semibold text-[#0F1F38] mb-2">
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
                            className={`py-2 px-2 rounded-lg border text-xs font-mono font-medium tabular-nums transition-colors cursor-pointer min-h-[38px] ${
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="pub-dept" className="block text-xs font-semibold text-[#0F1F38] mb-1.5">
                        Department
                      </label>
                      <select
                        id="pub-dept"
                        value={department}
                        onChange={(e) => {
                          setDepartment(e.target.value as Department);
                          setPreferredDoctorId('');
                        }}
                        className="w-full h-11 px-3 text-sm border border-[#CBD5E1] rounded-xl bg-white"
                      >
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="pub-doc" className="block text-xs font-semibold text-[#0F1F38] mb-1.5">
                        Preferred Doctor (optional)
                      </label>
                      <select
                        id="pub-doc"
                        value={preferredDoctorId}
                        onChange={(e) => setPreferredDoctorId(e.target.value)}
                        className="w-full h-11 px-3 text-sm border border-[#CBD5E1] rounded-xl bg-white"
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

                  {/* Patient Name, Phone, Language */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="pub-name" className="block text-xs font-semibold text-[#0F1F38] mb-1.5">
                        Patient Name
                      </label>
                      <input
                        id="pub-name"
                        type="text"
                        required={user?.role === 'patient'}
                        value={patientName}
                        onChange={(e) => setPatientName(e.target.value)}
                        placeholder="Full name"
                        className="w-full h-11 px-3 text-sm border border-[#CBD5E1] rounded-xl bg-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="pub-phone" className="block text-xs font-semibold text-[#0F1F38] mb-1.5">
                        Mobile Number
                      </label>
                      <input
                        id="pub-phone"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        required={user?.role === 'patient'}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="10-digit number"
                        className="w-full h-11 px-3 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-xl bg-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="pub-lang" className="block text-xs font-semibold text-[#0F1F38] mb-1.5">
                        Language
                      </label>
                      <select
                        id="pub-lang"
                        value={language}
                        onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                        className="w-full h-11 px-3 text-sm border border-[#CBD5E1] rounded-xl bg-white"
                      >
                        <option value="en">English</option>
                        <option value="kn">ಕನ್ನಡ (Kannada)</option>
                        <option value="hi">हिन्दी (Hindi)</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-[#E2E8F0]">
                    <p className="text-xs text-[#52637A]">
                      {user?.role === 'patient'
                        ? `Submitting as ${user.displayName}`
                        : 'Sign in or register as a patient to submit your token request.'}
                    </p>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] disabled:opacity-60 rounded-xl transition-colors cursor-pointer min-h-[46px] whitespace-nowrap"
                    >
                      <CalendarCheck2 className="w-4 h-4" />
                      <span>
                        {submitting
                          ? 'Submitting…'
                          : user?.role === 'patient'
                          ? 'Confirm Token Request'
                          : 'Continue to Patient Login'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </ScrollReveal>
          </div>
        </section>

        {/* 6. About Us & Clinic Facilities */}
        <section
          id="about"
          className="py-20 sm:py-24 px-6 bg-gradient-to-b from-[#F5F7FA] to-[#EDF7F6]/65"
        >
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <ScrollReveal className="lg:col-span-6 grid grid-cols-2 gap-4">
              <div className="rounded-2xl overflow-hidden border border-[#E2E8F0] aspect-[4/3] bg-white col-span-2">
                <img
                  src="/src/assets/images/clinic_corridor_depth_1797868286146.jpg"
                  alt="Sunlit Smart Clinic corridor"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="rounded-2xl overflow-hidden border border-[#E2E8F0] aspect-[4/3] bg-white">
                <img
                  src="/src/assets/images/clinic_lobby_hero_1797665410774.jpg"
                  alt="Reception lounge"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="rounded-2xl overflow-hidden border border-[#E2E8F0] aspect-[4/3] bg-white">
                <img
                  src="/src/assets/images/clinic_diagnostics_lab_1797868283357.jpg"
                  alt="Diagnostic and preventive suite"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>
            </ScrollReveal>

            <ScrollReveal className="lg:col-span-6 space-y-6" delayMs={100}>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D7A75]">
                  About Our Clinic
                </p>
                <h2 className="mt-2 font-display font-bold text-3xl sm:text-4xl text-[#0F1F38] tracking-tight">
                  Designed for calm visits, clarity, and patient privacy.
                </h2>
                <p className="mt-3 text-base text-[#52637A] leading-relaxed">
                  Smart Clinic pairs warm outpatient spaces with straightforward digital queue
                  management. Patients only see their own bookings and released prescriptions, with
                  voice booking support in regional languages.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  {
                    icon: ShieldCheck,
                    title: 'Private Account Access',
                    body: 'Your bookings and released prescriptions are linked strictly to your patient account.',
                  },
                  {
                    icon: Mic,
                    title: 'Regional Voice Support',
                    body: 'Guided voice token booking in Kannada, English, and Hindi when supported by your browser.',
                  },
                  {
                    icon: Clock,
                    title: 'Clear Queue Visibility',
                    body: 'Follow status changes from Pending Verification through Completed in real time.',
                  },
                  {
                    icon: HeartPulse,
                    title: 'Serene Clinic Spaces',
                    body: 'Daylit waiting areas, accessible ground-floor corridors, and private consultation rooms.',
                  },
                ].map((f) => {
                  const Icon = f.icon;
                  return (
                    <div
                      key={f.title}
                      className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-2"
                    >
                      <Icon className="w-5 h-5 text-[#0D7A75]" />
                      <h3 className="font-display font-semibold text-sm text-[#0F1F38]">
                        {f.title}
                      </h3>
                      <p className="text-xs text-[#52637A] leading-relaxed">{f.body}</p>
                    </div>
                  );
                })}
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* 7. Contact & Location */}
        <section id="contact" className="py-20 px-6 bg-white border-t border-[#E2E8F0]">
          <div className="max-w-7xl mx-auto">
            <ScrollReveal className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-[#FAFCFE] border border-[#E2E8F0] rounded-2xl p-6 space-y-3">
                <MapPin className="w-5 h-5 text-[#0D7A75]" />
                <h3 className="font-display font-semibold text-base text-[#0F1F38]">
                  Clinic Location (Demo)
                </h3>
                <p className="text-sm text-[#52637A] leading-relaxed">
                  142 Lakeview Residency Road, Indiranagar, Bengaluru 560038
                </p>
              </div>
              <div className="bg-[#FAFCFE] border border-[#E2E8F0] rounded-2xl p-6 space-y-3">
                <Clock className="w-5 h-5 text-[#0D7A75]" />
                <h3 className="font-display font-semibold text-base text-[#0F1F38]">
                  Outpatient Hours
                </h3>
                <p className="text-sm text-[#52637A] leading-relaxed">
                  Monday – Saturday: 9:00 AM – 5:00 PM
                  <br />
                  Sunday: Closed
                </p>
              </div>
              <div className="bg-[#FAFCFE] border border-[#E2E8F0] rounded-2xl p-6 space-y-3">
                <Phone className="w-5 h-5 text-[#0D7A75]" />
                <h3 className="font-display font-semibold text-base text-[#0F1F38]">
                  Patient Support (Demo)
                </h3>
                <p className="text-sm text-[#52637A] leading-relaxed">
                  +91 80 0000 0142
                  <br />
                  care@smartclinic.example
                </p>
              </div>
            </ScrollReveal>
          </div>
        </section>
      </main>

      {/* Clean Public Footer (ZERO staff links) */}
      <footer className="bg-[#091324] text-white/80 py-12 px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-md">
            <div className="flex items-center gap-2.5 text-white font-display font-bold text-lg">
              <span className="w-7 h-7 rounded-lg bg-[#0D7A75] text-white text-xs flex items-center justify-center">
                SC
              </span>
              <span>Smart Clinic</span>
            </div>
            <p className="text-xs text-white/65 leading-relaxed">
              Demonstration clinic booking prototype. Do not submit real medical records or
              sensitive personal information. Queue wait estimates use a simple arithmetic baseline,
              not a trained ML model.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs">
              {navLinks.map((link) => (
                <a
                  key={link.id}
                  href={`#${link.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(link.id);
                  }}
                  className="text-white/75 hover:text-[#7FE0D8] transition-colors"
                >
                  {link.label}
                </a>
              ))}
              <button
                type="button"
                onClick={() => navigate('/patient')}
                className="text-[#7FE0D8] hover:text-white font-semibold cursor-pointer"
              >
                Patient Login
              </button>
            </div>

            {PORTAL_MODE === 'all' && (
              <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px]">
                <span className="text-white/45 uppercase tracking-[0.1em] font-semibold">
                  Staff Access
                </span>
                <button
                  type="button"
                  onClick={() => navigate('/reception')}
                  className="text-white/65 hover:text-[#7FE0D8] transition-colors cursor-pointer"
                >
                  Reception Login
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/doctor')}
                  className="text-white/65 hover:text-[#7FE0D8] transition-colors cursor-pointer"
                >
                  Doctor Login
                </button>
              </div>
            )}
          </div>
        </div>
      </footer>

      <InstantBookingModal
        open={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        doctors={doctors}
        initialDepartment={modalPreset.department}
        initialDoctorId={modalPreset.doctorId}
        initialDate={selectedDate}
        initialSlot={selectedSlot}
        initialLanguage={language}
      />
    </div>
  );
}
