import { ClinicState } from '../types/clinic';
import { createSeedState } from '../data/seedData';

/**
 * Isolated Persistence Layer
 * --------------------------
 * Currently backed by browser localStorage for frontend-only demonstration.
 * This is NOT a secure multi-user production database.
 *
 * To migrate to Node.js/Express + SQLite later:
 * Replace loadClinicState / saveClinicState / resetClinicState with fetch()
 * calls against /api/clinic/state, /api/bookings, /api/doctors, etc.
 */

const STORAGE_KEY = 'smart_clinic_ai_demo_state_v1';

export function loadClinicState(): ClinicState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createSeedState();
    }
    const parsed = JSON.parse(raw) as ClinicState;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.doctors) ||
      !Array.isArray(parsed.bookings) ||
      !Array.isArray(parsed.activityLog)
    ) {
      return createSeedState();
    }
    return parsed;
  } catch {
    return createSeedState();
  }
}

export function saveClinicState(state: ClinicState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function resetClinicState(): ClinicState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage removal errors in restricted frames
  }
  const fresh = createSeedState();
  saveClinicState(fresh);
  return fresh;
}

export function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

export function formatDateShort(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}
