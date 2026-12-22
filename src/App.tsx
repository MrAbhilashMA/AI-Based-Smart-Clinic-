/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AuthProvider, PORTAL_MODE, useAuth } from './context/AuthContext';
import { PortalLoginView } from './components/auth/PortalLoginView';
import { PatientLandingPage } from './components/patient/PatientLandingPage';
import { PatientPortalView } from './components/patient/PatientPortalView';
import { ReceptionPortalView } from './components/receptionist/ReceptionPortalView';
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
  const { navigate } = useAuth();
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
          onClick={() => navigate('/')}
          className="mt-5 px-4 py-2 text-sm font-medium text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl cursor-pointer"
        >
          Go to Home
        </button>
      </div>
    </div>
  );
}

function PortalRouter() {
  const { pathname, user } = useAuth();
  const normalized = pathname.replace(/\/+$/, '') || '/';

  // Single-portal deployment locks (for separate subdomain builds)
  if (PORTAL_MODE === 'patient') {
    if (normalized === '/') {
      return <ClinicHomeRoute />;
    }
    if (normalized === '/patient' || normalized === '/patient/voice') {
      if (user?.role === 'patient') {
        return <PatientPortalView initialTab={normalized === '/patient/voice' ? 'voice' : 'token'} />;
      }
      return <PortalLoginView portal="patient" />;
    }
    return <NotFoundView />;
  }

  if (PORTAL_MODE === 'reception') {
    if (normalized === '/' || normalized === '/reception') {
      return user?.role === 'receptionist' ? (
        <ReceptionPortalView />
      ) : (
        <PortalLoginView portal="reception" />
      );
    }
    return <NotFoundView />;
  }

  if (PORTAL_MODE === 'doctor') {
    if (normalized === '/' || normalized === '/doctor') {
      return user?.role === 'doctor' ? (
        <DoctorPortalView />
      ) : (
        <PortalLoginView portal="doctor" />
      );
    }
    return <NotFoundView />;
  }

  // Unified multi-route server mode (still strictly isolated per URL — NO cross-portal links)
  if (normalized === '/') {
    return <ClinicHomeRoute />;
  }
  if (normalized === '/patient' || normalized === '/patient/voice') {
    if (user?.role === 'patient') {
      return <PatientPortalView initialTab={normalized === '/patient/voice' ? 'voice' : 'token'} />;
    }
    return <PortalLoginView portal="patient" />;
  }

  if (normalized === '/reception') {
    if (user?.role === 'receptionist') {
      return <ReceptionPortalView />;
    }
    return <PortalLoginView portal="reception" />;
  }

  if (normalized === '/doctor') {
    if (user?.role === 'doctor') {
      return <DoctorPortalView />;
    }
    return <PortalLoginView portal="doctor" />;
  }

  return <NotFoundView />;
}

export default function App() {
  return (
    <AuthProvider>
      <PortalRouter />
      <ToastContainer />
    </AuthProvider>
  );
}
