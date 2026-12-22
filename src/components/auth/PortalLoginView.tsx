import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CalendarCheck2,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  Mic,
  ShieldCheck,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { apiClient, SetupAccountInfo } from '../../services/apiClient';
import { PORTAL_MODE, useAuth } from '../../context/AuthContext';
import type { LanguageCode } from '../../types/clinic';

interface PortalLoginViewProps {
  portal: 'patient' | 'reception' | 'doctor';
  showLandingHero?: boolean;
}

export function PortalLoginView({ portal, showLandingHero = false }: PortalLoginViewProps) {
  const { pathname, login, registerPatient, setupDemoAccount, navigate } = useAuth();
  const postLoginTarget = (targetPortal: 'patient' | 'reception' | 'doctor') => {
    if (targetPortal === 'reception' && /^\/reception\/(queue|doctors|analytics|audit)\/?$/i.test(pathname)) {
      return pathname;
    }
    if (targetPortal === 'reception') return '/reception/queue';
    return targetPortal === 'patient' ? '/patient' : `/${targetPortal}`;
  };

  const [mode, setMode] = useState<'login' | 'register' | 'setup'>('login');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>('en');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [accounts, setAccounts] = useState<SetupAccountInfo[]>([]);

  useEffect(() => {
    let active = true;
    apiClient
      .getSetupStatus(portal)
      .then((res) => {
        if (!active) return;
        setAccounts(res.accounts);
        if (portal !== 'patient' && res.accounts.some((a) => !a.configured)) {
          const firstUnconfigured = res.accounts.find((a) => !a.configured);
          if (firstUnconfigured && !loginId) {
            setLoginId(firstUnconfigured.loginId);
          }
          setMode('setup');
        } else if (portal !== 'patient' && res.accounts[0] && !loginId) {
          setLoginId(res.accounts[0].loginId);
        }
      })
      .catch(() => {
        // Ignore preview fetch error quietly
      });
    return () => {
      active = false;
    };
  }, [portal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'register' && portal === 'patient') {
        await registerPatient({
          fullName,
          loginId,
          phone,
          password,
          preferredLanguage,
        });
        navigate('/patient', true);
      } else if (mode === 'setup') {
        if (portal !== 'patient' && password !== confirmPassword) {
          setError('Passwords do not match. Please re-enter the same password.');
          setSubmitting(false);
          return;
        }
        await setupDemoAccount(portal, loginId, password);
        navigate(postLoginTarget(portal), true);
      } else {
        await login(portal, loginId, password);
        navigate(postLoginTarget(portal), true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setError(msg);
      if (err && typeof err === 'object' && 'needsSetup' in err && err.needsSetup) {
        setMode('setup');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Dedicated Patient-Facing Landing + Login/Registration ONLY
  // NEVER mentions or links to Receptionist or Doctor portals!
  if (portal === 'patient') {
    return (
      <div className="min-h-screen bg-[#F5F7FA] text-[#0F1F38] flex flex-col">
        <header className="glass-nav border-b border-[#E2E8F0] sticky top-0 z-20">
          <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="flex items-center gap-2.5 text-lg font-bold font-display tracking-tight text-[#0F1F38] whitespace-nowrap"
            >
              <span className="w-8 h-8 rounded-lg bg-[#0D7A75] text-white text-xs font-bold flex items-center justify-center">
                SC
              </span>
              <span>Smart Clinic</span>
            </a>

            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="hidden sm:inline-flex px-3 py-2 text-sm font-medium text-[#52637A] hover:text-[#0F1F38] cursor-pointer whitespace-nowrap"
              >
                Clinic Home
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className="px-3.5 py-2 text-sm font-medium text-[#293E5C] hover:text-[#0F1F38] cursor-pointer whitespace-nowrap"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl transition-colors cursor-pointer whitespace-nowrap min-h-[40px]"
              >
                Create Account
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 lg:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Patient Hero Copy */}
            <div className="lg:col-span-7 space-y-6">
              <div>
                <p className="text-sm font-medium text-[#0D7A75]">Patient Appointment Portal</p>
                <h1 className="mt-2.5 font-display font-bold text-[#0F1F38] tracking-tight leading-[1.1] text-[clamp(2rem,3.4vw,2.9rem)]">
                  Book your clinic token and follow your queue live.
                </h1>
                <p className="mt-4 text-base text-[#52637A] leading-relaxed max-w-xl">
                  Request appointments online or by voice in Kannada, English, or Hindi. Check your
                  queue status, see estimated wait times, and view released prescriptions securely.
                </p>
              </div>

              {showLandingHero && !heroImgFailed && (
                <div className="rounded-xl overflow-hidden border border-[#E2E8F0] bg-white aspect-[16/9]">
                  <img
                    src="/src/assets/images/clinic_lobby_hero_1797665410774.jpg"
                    alt="Bright modern outpatient clinic waiting area"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
                  <CalendarCheck2 className="w-5 h-5 text-[#0D7A75]" />
                  <p className="mt-2.5 text-sm font-semibold text-[#0F1F38]">Easy Token Booking</p>
                  <p className="mt-1 text-xs text-[#52637A] leading-relaxed">
                    Choose your department and optional preferred doctor in seconds.
                  </p>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
                  <Mic className="w-5 h-5 text-[#0D7A75]" />
                  <p className="mt-2.5 text-sm font-semibold text-[#0F1F38]">Voice Booking</p>
                  <p className="mt-1 text-xs text-[#52637A] leading-relaxed">
                    Guided prompts in Kannada, English, and Hindi with manual options.
                  </p>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
                  <ShieldCheck className="w-5 h-5 text-[#0D7A75]" />
                  <p className="mt-2.5 text-sm font-semibold text-[#0F1F38]">Private Records</p>
                  <p className="mt-1 text-xs text-[#52637A] leading-relaxed">
                    Your appointments and released prescriptions stay linked to your account.
                  </p>
                </div>
              </div>
            </div>

            {/* Patient Login / Register Card */}
            <section className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 shadow-sm">
              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                    mode === 'login' ? 'bg-white text-[#0F1F38] shadow-sm' : 'text-[#52637A]'
                  }`}
                >
                  Patient Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                    mode === 'register' ? 'bg-white text-[#0F1F38] shadow-sm' : 'text-[#52637A]'
                  }`}
                >
                  Register
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <>
                    <div>
                      <label htmlFor="p-fullname" className="block text-xs font-medium text-[#0F1F38] mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="p-fullname"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g., Arjun Mehta"
                        className="w-full h-11 px-3.5 text-sm border border-[#CBD5E1] rounded-lg focus:border-[#0D7A75] focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="p-phone" className="block text-xs font-medium text-[#0F1F38] mb-1.5">
                          Mobile Number
                        </label>
                        <input
                          id="p-phone"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder="10-digit number"
                          className="w-full h-11 px-3.5 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg focus:border-[#0D7A75] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="p-lang" className="block text-xs font-medium text-[#0F1F38] mb-1.5">
                          Language
                        </label>
                        <select
                          id="p-lang"
                          value={preferredLanguage}
                          onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
                          className="w-full h-11 px-3 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                        >
                          <option value="en">English</option>
                          <option value="kn">ಕನ್ನಡ (Kannada)</option>
                          <option value="hi">हिन्दी (Hindi)</option>
                        </select>
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="p-loginid" className="block text-xs font-medium text-[#0F1F38] mb-1.5">
                    Email or Username
                  </label>
                  <input
                    id="p-loginid"
                    type="text"
                    autoComplete="username"
                    required
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 px-3.5 text-sm border border-[#CBD5E1] rounded-lg focus:border-[#0D7A75] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="p-password" className="block text-xs font-medium text-[#0F1F38] mb-1.5">
                    {mode === 'setup' ? 'Choose Demo Password (min 6 chars)' : 'Password'}
                  </label>
                  <input
                    id="p-password"
                    type="password"
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full h-11 px-3.5 text-sm border border-[#CBD5E1] rounded-lg focus:border-[#0D7A75] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {submitting
                    ? 'Please wait…'
                    : mode === 'register'
                    ? 'Create Patient Account'
                    : mode === 'setup'
                    ? 'Set Password & Sign In'
                    : 'Sign In to Patient Portal'}
                </button>
              </form>

              {accounts.length > 0 && mode === 'login' && (
                <div className="mt-5 pt-4 border-t border-[#E2E8F0] text-xs text-[#52637A] space-y-2">
                  <p>
                    Demo patient record available:{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setLoginId(accounts[0].loginId);
                        if (!accounts[0].configured) setMode('setup');
                      }}
                      className="font-mono font-medium text-[#0D7A75] hover:underline cursor-pointer"
                    >
                      {accounts[0].loginId}
                    </button>
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    {accounts[0].configured
                      ? 'Demo prototype using server-verified hashed passwords.'
                      : 'Click the demo ID above to set its first-run password, or register your own account.'}
                  </p>
                </div>
              )}

              <p className="mt-5 text-[11px] text-[#64748B] leading-relaxed">
                Demo prototype notice: Do not enter real medical records or sensitive personal
                passwords. Queue wait estimates use a transparent arithmetic baseline, not a
                trained ML model.
              </p>
            </section>
          </div>
        </main>
      </div>
    );
  }

  // Dedicated Staff Login Views (/reception or /doctor)
  const isReception = portal === 'reception';
  const title = isReception ? 'Receptionist Portal' : 'Doctor Portal';
  const subtitle = isReception
    ? 'Front Desk Verification & Queue Assignment'
    : 'Clinical Queue & Consultation Workspace';
  const accentBtn = isReception
    ? 'bg-[#0F1F38] hover:bg-[#1B3156]'
    : 'bg-[#1D63B8] hover:bg-[#174E92]';
  const accentRing = isReception ? 'focus:border-[#0F1F38]' : 'focus:border-[#1D63B8]';
  const accentText = isReception ? 'text-[#0D7A75]' : 'text-[#1D63B8]';
  const accentCardActive = isReception
    ? 'border-[#0F1F38] bg-[#F4F7FA]'
    : 'border-[#1D63B8] bg-[#EEF5FC]';
  const panelBg = isReception ? 'bg-[#0F1F38]' : 'bg-[#123A6B]';
  const panelImage = isReception
    ? '/src/assets/images/clinic_lobby_hero_1797665410774.jpg'
    : '/src/assets/images/clinic_consultation_room_1797868288064.jpg';
  const panelHighlights = isReception
    ? [
        {
          icon: ClipboardCheck,
          title: 'Verify & Schedule',
          desc: 'Confirm incoming requests into Scheduled bookings before check-in.',
        },
        {
          icon: UserCheck,
          title: 'Check In & Assign',
          desc: 'Move arrived patients to Waiting and assign available department doctors.',
        },
        {
          icon: ShieldCheck,
          title: 'Audit & Pharmacy',
          desc: 'Track doctor load, duplicate alerts, dispensing status, and full audit logs.',
        },
      ]
    : [
        {
          icon: Stethoscope,
          title: 'Checked-In Active Queue',
          desc: 'Strictly shows your assigned patients checked in for today.',
        },
        {
          icon: CalendarCheck2,
          title: 'Upcoming Awareness',
          desc: 'View future Scheduled bookings separately without cluttering today’s queue.',
        },
        {
          icon: FileText,
          title: 'Draft & Release Rx',
          desc: 'Record consultation notes, control patient release, and print cleanly.',
        },
      ];
  const Icon = isReception ? Lock : Stethoscope;

  const selectedAccountInfo = accounts.find((a) => a.loginId === loginId.trim().toLowerCase());
  const needsFirstRunSetup = Boolean(selectedAccountInfo && !selectedAccountInfo.configured);
  const isSetupMode = needsFirstRunSetup || mode === 'setup';

  const selectStaffAccount = (acct: SetupAccountInfo) => {
    setLoginId(acct.loginId);
    setPassword('');
    setConfirmPassword('');
    setError(null);
    setMode(!acct.configured ? 'setup' : 'login');
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#0F1F38] flex flex-col">
      {/* Clean Branded Top Bar */}
      <header className="glass-nav border-b border-[#E2E8F0] sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 font-display font-bold text-lg tracking-tight text-[#0F1F38] cursor-pointer whitespace-nowrap"
          >
            <span className="w-8 h-8 rounded-lg bg-[#0D7A75] text-white text-xs font-bold flex items-center justify-center">
              SC
            </span>
            <span>Smart Clinic</span>
            <span className="hidden sm:inline-block ml-1 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] rounded-md bg-[#E9EEF4] text-[#334155]">
              {isReception ? 'Front Desk' : 'Doctor'}
            </span>
          </button>

          {PORTAL_MODE === 'all' && (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-[#334155] hover:text-[#0F1F38] hover:bg-[#E9EEF4]/70 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Clinic Home</span>
            </button>
          )}
        </div>
      </header>

      {/* Split Branded Login Layout */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 lg:py-12">
        <div className="w-full max-w-5xl bg-white border border-[#E2E8F0] rounded-2xl shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Panel: Clinic Visual & Role Overview */}
          <div className={`lg:col-span-5 relative ${panelBg} text-white p-7 sm:p-9 flex flex-col justify-between overflow-hidden min-h-[260px]`}>
            {!heroImgFailed && (
              <img
                src={panelImage}
                alt={isReception ? 'Smart Clinic front desk lobby' : 'Smart Clinic consultation room'}
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="absolute inset-0 w-full h-full object-cover opacity-22"
              />
            )}
            <div
              className={`absolute inset-0 ${
                isReception
                  ? 'bg-gradient-to-br from-[#0F1F38]/92 via-[#0F1F38]/84 to-[#0D7A75]/75'
                  : 'bg-gradient-to-br from-[#0F2A4D]/94 via-[#123A6B]/86 to-[#1D63B8]/72'
              }`}
            />

            <div className="relative z-10 space-y-6">
              <div className="inline-flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-[#7FE0D8]" />
                </span>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7FE0D8]">
                    Authorized Staff Access
                  </p>
                  <h1 className="font-display font-bold text-xl leading-tight">{title}</h1>
                </div>
              </div>

              <p className="text-sm text-white/82 leading-relaxed">{subtitle}</p>

              <ul className="space-y-4 pt-2">
                {panelHighlights.map((item) => {
                  const ItemIcon = item.icon;
                  return (
                    <li key={item.title} className="flex items-start gap-3">
                      <span className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                        <ItemIcon className="w-4 h-4 text-[#7FE0D8]" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-white">{item.title}</p>
                        <p className="text-xs text-white/75 leading-relaxed mt-0.5">{item.desc}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="relative z-10 pt-6 mt-6 border-t border-white/15 flex items-center gap-2 text-[11px] text-white/72">
              <ShieldCheck className="w-4 h-4 text-[#7FE0D8] shrink-0" />
              <span>Server-verified RBAC · scrypt hashing · In-memory sessions</span>
            </div>
          </div>

          {/* Right Panel: Sign-In / First-Run Setup Form */}
          <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
              <div>
                <p className={`text-xs font-semibold uppercase tracking-[0.12em] ${accentText}`}>
                  {isSetupMode ? 'First-Run Setup' : 'Staff Sign In'}
                </p>
                <h2 className="mt-1 font-display font-bold text-2xl text-[#0F1F38] tracking-tight">
                  {isSetupMode ? 'Set your demo password' : `Sign in to ${title}`}
                </h2>
              </div>
              <span
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border ${
                  isSetupMode
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-[#EDF7F6] text-[#095E5A] border-[#CDE8E6]'
                }`}
              >
                {isSetupMode ? 'One-time setup' : 'Protected'}
              </span>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {accounts.length > 0 && (
              <div className="mb-5 space-y-2">
                <p className="text-xs font-semibold text-[#52637A]">
                  Demo Staff Account{accounts.length > 1 ? `s (${accounts.length})` : ''}
                </p>
                <div className={`grid gap-2 ${accounts.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                  {accounts.map((a) => {
                    const selected = loginId.trim().toLowerCase() === a.loginId;
                    return (
                      <button
                        key={a.loginId}
                        type="button"
                        onClick={() => selectStaffAccount(a)}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                          selected
                            ? accentCardActive
                            : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1] hover:bg-[#FAFCFE]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F1F38] leading-snug">
                            {a.displayName}
                          </p>
                          <p className="text-xs font-mono text-[#52637A] mt-0.5 break-all">
                            {a.loginId}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold rounded-md shrink-0 whitespace-nowrap ${
                            a.configured
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {a.configured ? 'Configured' : 'Setup'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="s-loginid" className="block text-xs font-semibold text-[#0F1F38] mb-1.5">
                  Staff Login ID
                </label>
                <input
                  id="s-loginid"
                  type="text"
                  autoComplete="username"
                  required
                  value={loginId}
                  onChange={(e) => {
                    setLoginId(e.target.value);
                    const acct = accounts.find((a) => a.loginId === e.target.value.trim().toLowerCase());
                    setMode(acct && !acct.configured ? 'setup' : 'login');
                  }}
                  placeholder={isReception ? 'reception@demo.clinic' : 'dr.priya@demo.clinic'}
                  className={`w-full h-11 px-3.5 text-sm font-mono border border-[#CBD5E1] rounded-xl ${accentRing} focus:outline-none`}
                />
              </div>

              <div className={`grid gap-4 ${isSetupMode ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                <div>
                  <label htmlFor="s-password" className="block text-xs font-semibold text-[#0F1F38] mb-1.5">
                    {isSetupMode ? 'Create Password (min 6 chars)' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="s-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                      required
                      minLength={isSetupMode ? 6 : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isSetupMode ? 'At least 6 characters' : 'Enter password'}
                      className={`w-full h-11 pl-3.5 pr-10 text-sm border border-[#CBD5E1] rounded-xl ${accentRing} focus:outline-none`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F1F38] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isSetupMode && (
                  <div>
                    <label
                      htmlFor="s-confirm-password"
                      className="block text-xs font-semibold text-[#0F1F38] mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="s-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className={`w-full h-11 px-3.5 text-sm border border-[#CBD5E1] rounded-xl ${accentRing} focus:outline-none`}
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`w-full h-12 text-sm font-semibold text-white ${accentBtn} disabled:opacity-60 rounded-xl transition-colors cursor-pointer inline-flex items-center justify-center gap-2`}
              >
                {isSetupMode ? <KeyRound className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>
                  {submitting
                    ? 'Verifying…'
                    : isSetupMode
                    ? 'Set Password & Enter Portal'
                    : `Sign In to ${title}`}
                </span>
              </button>
            </form>

            <p className="mt-5 text-[11px] text-[#64748B] leading-relaxed">
              {isSetupMode
                ? 'First-run demo setup hashes your chosen password with scrypt on the server and locks setup for this account. In production, configure credentials via Supabase Auth or environment variables.'
                : 'Session tokens are signed on the server and kept strictly in browser memory (never localStorage).'}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
