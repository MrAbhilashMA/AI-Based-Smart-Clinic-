/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AuthProvider, PORTAL_MODE, useAuth } from './context/AuthContext';
import { PortalLoginView } from './components/auth/PortalLoginView';
import { PatientLandingPage } from './components/patient/PatientLandingPage';
import { PatientPortalView } from './components/patient/PatientPortalView';
import {
  ReceptionPortalView,
  type ReceptionSection,
} from './components/receptionist/ReceptionPortalView';
import { DoctorPortalView } from './components/doctor/DoctorPortalView';
import { ToastContainer } from './components/shared/ToastContainer';
import { VirtualClinicExperience } from './components/virtual/VirtualClinicExperience';

interface ClinicErrorBoundaryProps {
  onSkipTo2D: () => void;
  children: React.ReactNode;
}

interface ClinicErrorBoundaryState {
  hasError: boolean;
}

class ClinicErrorBoundary extends React.Component<
  ClinicErrorBoundaryProps,
  ClinicErrorBoundaryState
> {
  state: ClinicErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ClinicErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('3D Virtual Clinic failed to render:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-screen bg-[#0F1F38] text-white flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-sm bg-white/10 border border-white/15 rounded-2xl p-6">
            <div className="w-11 h-11 mx-auto rounded-xl bg-[#0D7A75] font-display font-bold text-base flex items-center justify-center">
              SC
            </div>
            <h1 className="mt-4 font-display font-semibold text-base">
              Unable to load the 3D Virtual Clinic
            </h1>
            <p className="mt-1.5 text-xs text-white/75">
              You can retry loading the 3D clinic or continue using the standard patient portal.
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false })}
                className="px-4 py-2 text-xs font-semibold bg-[#0D7A75] hover:bg-[#095E5A] text-white rounded-xl cursor-pointer"
              >
                Retry 3D Clinic
              </button>
              <button
                type="button"
                onClick={this.props.onSkipTo2D}
                className="px-4 py-2 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-xl cursor-pointer"
              >
                Open 2D Portal
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ClinicHomeRoute() {
  const [prefer2D, setPrefer2D] = useState(false);

  if (prefer2D) {
    return <PatientLandingPage onEnter3D={() => setPrefer2D(false)} />;
  }

  return (
    <ClinicErrorBoundary onSkipTo2D={() => setPrefer2D(true)}>
      <VirtualClinicExperience onSkipTo2D={() => setPrefer2D(true)} />
    </ClinicErrorBoundary>
  );
}

function NotFoundView() {
  const { navigate, user } = useAuth();
  const homePath =
    PORTAL_MODE === 'reception' || user?.role === 'receptionist'
      ? '/reception/queue'
      : PORTAL_MODE === 'doctor' || user?.role === 'doctor'
      ? '/doctor'
      : '/';
  const homeLabel =
    homePath === '/reception/queue'
      ? 'Go to Queue Desk'
      : homePath === '/doctor'
      ? 'Go to Doctor Portal'
      : 'Go to Home';

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6 text-center">
      <div className="max-w-sm bg-white border border-[#E2E8F0] rounded-2xl p-8 shadow-sm">
        <p className="font-mono text-3xl font-bold text-[#0F1F38]">404</p>
        <h1 className="mt-2 font-display font-semibold text-lg text-[#0F1F38]">Page not found</h1>
        <p className="mt-1.5 text-sm text-[#52637A]">
          The requested page is unavailable at this address.
        </p>
        <button
          type="button"
          onClick={() => navigate(homePath)}
          className="mt-5 px-4 py-2 text-sm font-medium text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl cursor-pointer"
        >
          {homeLabel}
        </button>
      </div>
    </div>
  );
}

function ForbiddenView({ requiredPortal }: { requiredPortal: 'patient' | 'reception' | 'doctor' }) {
  const { navigate, logout, user } = useAuth();
  const targetRolePath =
    user?.role === 'receptionist'
      ? '/reception/queue'
      : user?.role === 'doctor'
      ? '/doctor'
      : '/patient';

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6 text-center">
      <div className="max-w-md bg-white border border-[#E2E8F0] rounded-2xl p-8 shadow-sm space-y-4">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center">
          <ShieldAlert className="w-6 h-6 text-red-700" />
        </div>
        <div>
          <p className="font-mono text-sm font-bold text-red-700">403 · Forbidden</p>
          <h1 className="mt-1 font-display font-bold text-xl text-[#0F1F38]">
            Access denied for this portal
          </h1>
          <p className="mt-2 text-sm text-[#52637A] leading-relaxed">
            You are signed in as <strong>{user?.displayName}</strong> ({user?.role}), which does
            not have permission to open the <strong>{requiredPortal}</strong> portal.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => navigate(targetRolePath, true)}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-[#0F1F38] hover:bg-[#1B3156] rounded-xl cursor-pointer"
          >
            Go to My Portal
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="px-4 py-2.5 text-sm font-medium text-[#293E5C] bg-white border border-[#CBD5E1] hover:bg-slate-50 rounded-xl cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}

function PatientRouteGuard({ initialTab }: { initialTab: 'token' | 'voice' }) {
  const { user } = useAuth();
  if (!user) return <PortalLoginView portal="patient" />;
  if (user.role !== 'patient') return <ForbiddenView requiredPortal="patient" />;
  return <PatientPortalView initialTab={initialTab} />;
}

function DoctorRouteGuard() {
  const { user } = useAuth();
  if (!user) return <PortalLoginView portal="doctor" />;
  if (user.role !== 'doctor') return <ForbiddenView requiredPortal="doctor" />;
  return <DoctorPortalView />;
}

const VALID_RECEPTION_SECTIONS = new Set<ReceptionSection>([
  'queue',
  'doctors',
  'analytics',
  'audit',
]);

function ReceptionRouteGuard() {
  const { user } = useAuth();
  const params = useParams<{ section?: string }>();
  const rawSection = params.section?.toLowerCase();

  if (rawSection && !VALID_RECEPTION_SECTIONS.has(rawSection as ReceptionSection)) {
    return <NotFoundView />;
  }

  if (!user) return <PortalLoginView portal="reception" />;
  if (user.role !== 'receptionist') return <ForbiddenView requiredPortal="reception" />;

  const section: ReceptionSection = rawSection
    ? (rawSection as ReceptionSection)
    : 'queue';

  return <ReceptionPortalView section={section} />;
}

function PortalRouter() {
  // Single-portal deployment locks (for separate subdomain builds)
  if (PORTAL_MODE === 'patient') {
    return (
      <Routes>
        <Route path="/" element={<ClinicHomeRoute />} />
        <Route path="/patient" element={<PatientRouteGuard initialTab="token" />} />
        <Route path="/patient/voice" element={<PatientRouteGuard initialTab="voice" />} />
        <Route path="*" element={<NotFoundView />} />
      </Routes>
    );
  }

  if (PORTAL_MODE === 'reception') {
    return (
      <Routes>
        <Route path="/" element={<Navigate to="/reception/queue" replace />} />
        <Route path="/reception" element={<Navigate to="/reception/queue" replace />} />
        <Route path="/reception/:section" element={<ReceptionRouteGuard />} />
        <Route path="/reception/:section/*" element={<NotFoundView />} />
        <Route path="*" element={<NotFoundView />} />
      </Routes>
    );
  }

  if (PORTAL_MODE === 'doctor') {
    return (
      <Routes>
        <Route path="/" element={<DoctorRouteGuard />} />
        <Route path="/doctor" element={<DoctorRouteGuard />} />
        <Route path="*" element={<NotFoundView />} />
      </Routes>
    );
  }

  // Unified multi-route server mode (strict role isolation + 403/404 handling)
  return (
    <Routes>
      <Route path="/" element={<ClinicHomeRoute />} />
      <Route path="/patient" element={<PatientRouteGuard initialTab="token" />} />
      <Route path="/patient/voice" element={<PatientRouteGuard initialTab="voice" />} />
      <Route path="/reception" element={<Navigate to="/reception/queue" replace />} />
      <Route path="/reception/:section" element={<ReceptionRouteGuard />} />
      <Route path="/reception/:section/*" element={<NotFoundView />} />
      <Route path="/doctor" element={<DoctorRouteGuard />} />
      <Route path="*" element={<NotFoundView />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PortalRouter />
        <ToastContainer />
      </AuthProvider>
    </BrowserRouter>
  );
}
