import type {
  BookingStatus,
  Department,
  Doctor,
  LanguageCode,
  PharmacyStatus,
  PrescriptionMedicine,
  WaitTimeEstimate,
} from '../types/clinic';

export type PortalRole = 'patient' | 'receptionist' | 'doctor';

export interface AuthUser {
  id: string;
  loginId: string;
  displayName: string;
  role: PortalRole;
  phone?: string;
  doctorId?: string;
}

export interface SetupAccountInfo {
  loginId: string;
  displayName: string;
  configured: boolean;
  doctorId?: string;
}

export interface ApiPrescription {
  id: string;
  bookingId: string;
  patientUserId: string;
  doctorId: string;
  doctorName: string;
  diagnosis: string;
  notes: string;
  medicines: PrescriptionMedicine[];
  instructions: string;
  followUpDate: string;
  releasedToPatient: boolean;
  recordedAt: string;
  updatedAt: string;
}

export interface ApiQueueEvent {
  id: string;
  bookingId: string;
  tokenNumber: string;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  actorUserId: string;
  actorName: string;
  actorRole: PortalRole;
  note: string;
  createdAt: string;
}

export interface ApiAppointment {
  id: string;
  tokenNumber: string;
  patientUserId: string;
  patientName: string;
  phone: string;
  language: LanguageCode;
  department: Department;
  preferredDoctorId: string | null;
  assignedDoctorId: string | null;
  preferredDate?: string;
  timeSlot?: string;
  source: 'web' | 'voice' | 'walk-in';
  status: BookingStatus;
  createdAt: string;
  verifiedAt?: string;
  verifiedByName?: string;
  checkedInAt?: string;
  calledAt?: string;
  consultationStartedAt?: string;
  completedAt?: string;
  pharmacyStatus?: PharmacyStatus;
  dispensedAt?: string;
  hasPrescription?: boolean;
  hasReleasedPrescription?: boolean;
  rejectionReason?: string;
  isHistorical?: boolean;
  duplicateWarning?: string | null;
  waitEstimate?: WaitTimeEstimate;
  assignedDoctor?: Doctor | null;
  preferredDoctor?: Doctor | null;
  prescription?: ApiPrescription | null;
  events?: ApiQueueEvent[];
}

export interface ReceptionDoctorStat extends Doctor {
  activeCount: number;
  waitingCount: number;
  completedCount: number;
}

export interface ApiAuditLog {
  id: string;
  timestamp: string;
  actorUserId: string;
  actorName: string;
  actorRole: PortalRole | 'system';
  action: string;
  entityType: 'appointment' | 'doctor' | 'prescription' | 'auth';
  entityId: string;
  tokenNumber?: string;
  detail: string;
}

export interface ReceptionOverviewResponse {
  metrics: {
    total: number;
    pending: number;
    verified: number;
    waiting: number;
    duplicates: number;
    availableDoctors: number;
  };
  bookings: ApiAppointment[];
  doctors: ReceptionDoctorStat[];
  auditLogs: ApiAuditLog[];
}

export interface DoctorQueueResponse {
  doctor: Doctor;
  queue: ApiAppointment[];
  metrics: {
    assigned: number;
    waiting: number;
    inConsultation: ApiAppointment | null;
    completed: number;
  };
}

// Configurable base URL so each portal can be deployed on its own subdomain
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';

// Bearer token held strictly in JS memory (never written to localStorage or sessionStorage)
let inMemoryToken: string | null = null;
let unauthorizedHandler: ((message: string) => void) | null = null;

export function setApiToken(token: string | null): void {
  inMemoryToken = token;
}

export function getApiToken(): string | null {
  return inMemoryToken;
}

export function setUnauthorizedHandler(handler: ((message: string) => void) | null): void {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  needsSetup?: boolean;

  constructor(message: string, status: number, needsSetup?: boolean) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.needsSetup = needsSetup;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  const usedToken = inMemoryToken;
  if (usedToken) {
    headers.Authorization = `Bearer ${usedToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response
  }

  if (!res.ok) {
    const message = typeof data.error === 'string' ? data.error : `Request failed (${res.status})`;
    if (
      res.status === 401 &&
      usedToken &&
      inMemoryToken === usedToken &&
      !path.startsWith('/api/auth/logout') &&
      !path.startsWith('/api/auth/login') &&
      !path.startsWith('/api/auth/register') &&
      !path.startsWith('/api/auth/setup-account') &&
      !path.startsWith('/api/public/')
    ) {
      inMemoryToken = null;
      unauthorizedHandler?.(message);
    }
    throw new ApiError(message, res.status, Boolean(data.needsSetup));
  }

  return data as T;
}

export const apiClient = {
  // Public
  getPublicDoctors: () => request<{ doctors: Doctor[] }>('/api/doctors/public'),
  getSetupStatus: (portal: 'patient' | 'reception' | 'doctor') =>
    request<{ portal: string; accounts: SetupAccountInfo[] }>(
      `/api/auth/setup-status?portal=${encodeURIComponent(portal)}`
    ),

  // Auth
  registerPatient: (body: {
    fullName: string;
    loginId: string;
    phone: string;
    password: string;
    preferredLanguage: LanguageCode;
    dateOfBirth?: string;
    gender?: string;
    address?: string;
  }) =>
    request<{ user: AuthUser; token: string; expiresAt: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  lookupTokenStatus: (tokenNumber: string, phone: string) =>
    request<{
      booking: {
        tokenNumber: string;
        status: BookingStatus;
        department: Department;
        preferredDate?: string;
        timeSlot?: string;
        createdAt: string;
        checkedInAt?: string;
        pharmacyStatus?: PharmacyStatus;
        dispensedAt?: string;
        hasReleasedPrescription?: boolean;
        assignedDoctor: { id?: string; name: string; room: string; department: Department } | null;
        waitEstimate: WaitTimeEstimate;
      };
    }>('/api/public/token-status', {
      method: 'POST',
      body: JSON.stringify({ tokenNumber, phone }),
    }),

  login: (body: {
    portal: 'patient' | 'reception' | 'doctor';
    loginId: string;
    password: string;
  }) =>
    request<{ user: AuthUser; token: string; expiresAt: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  setupDemoAccount: (body: {
    portal: 'patient' | 'reception' | 'doctor';
    loginId: string;
    password: string;
  }) =>
    request<{ user: AuthUser; token: string; expiresAt: string }>('/api/auth/setup-account', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  me: () => request<{ user: AuthUser }>('/api/auth/me'),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Patient Portal
  getPatientBookings: () =>
    request<{ bookings: ApiAppointment[]; doctors: Doctor[] }>('/api/patient/bookings'),

  createPatientBooking: (body: {
    patientName: string;
    phone: string;
    department: Department;
    language: LanguageCode;
    preferredDoctorId: string | null;
    preferredDate?: string;
    timeSlot?: string;
    reasonForVisit?: string;
    source: 'web' | 'voice';
  }) =>
    request<{ booking: ApiAppointment }>('/api/patient/bookings', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  cancelPatientBooking: (id: string) =>
    request<{ booking: ApiAppointment }>(`/api/patient/bookings/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
    }),

  // Receptionist Portal
  getReceptionOverview: () => request<ReceptionOverviewResponse>('/api/reception/overview'),

  verifyBooking: (id: string) =>
    request<{ booking: ApiAppointment }>(`/api/reception/bookings/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
    }),

  checkInBooking: (id: string) =>
    request<{ booking: ApiAppointment }>(`/api/reception/bookings/${encodeURIComponent(id)}/check-in`, {
      method: 'POST',
    }),

  updatePharmacyStatus: (id: string, status: 'processing' | 'dispensed') =>
    request<{ booking: ApiAppointment }>(`/api/reception/bookings/${encodeURIComponent(id)}/pharmacy`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),

  rejectBooking: (id: string, reason: string) =>
    request<{ booking: ApiAppointment }>(`/api/reception/bookings/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  editBooking: (
    id: string,
    body: {
      patientName: string;
      phone: string;
      language: LanguageCode;
      department: Department;
      preferredDoctorId: string | null;
    }
  ) =>
    request<{ booking: ApiAppointment }>(`/api/reception/bookings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  assignDoctor: (id: string, doctorId: string, verifyToo: boolean) =>
    request<{ booking: ApiAppointment }>(`/api/reception/bookings/${encodeURIComponent(id)}/assign`, {
      method: 'POST',
      body: JSON.stringify({ doctorId, verifyToo }),
    }),

  toggleDoctorAvailability: (doctorId: string, available: boolean) =>
    request<{ doctor: Doctor }>(
      `/api/reception/doctors/${encodeURIComponent(doctorId)}/availability`,
      {
        method: 'PATCH',
        body: JSON.stringify({ available }),
      }
    ),

  registerWalkIn: (body: {
    patientName: string;
    phone: string;
    department: Department;
    language: LanguageCode;
    preferredDate?: string;
    timeSlot?: string;
    assignedDoctorId?: string | null;
    verifyImmediately: boolean;
  }) =>
    request<{ booking: ApiAppointment }>('/api/reception/walk-in', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Doctor Portal
  getDoctorQueue: () => request<DoctorQueueResponse>('/api/doctor/queue'),

  callNextPatient: () =>
    request<{ booking: ApiAppointment }>('/api/doctor/queue/call-next', { method: 'POST' }),

  callPatient: (id: string) =>
    request<{ booking: ApiAppointment }>(`/api/doctor/bookings/${encodeURIComponent(id)}/call`, {
      method: 'POST',
    }),

  startConsultation: (id: string) =>
    request<{ booking: ApiAppointment }>(`/api/doctor/bookings/${encodeURIComponent(id)}/start`, {
      method: 'POST',
    }),

  savePrescription: (
    id: string,
    body: {
      diagnosis: string;
      notes: string;
      medicines: PrescriptionMedicine[];
      instructions: string;
      followUpDate: string;
      releasedToPatient: boolean;
    }
  ) =>
    request<{ prescription: ApiPrescription }>(
      `/api/doctor/bookings/${encodeURIComponent(id)}/prescription`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    ),

  completeConsultation: (
    id: string,
    prescription?: {
      diagnosis: string;
      notes: string;
      medicines: PrescriptionMedicine[];
      instructions: string;
      followUpDate: string;
      releasedToPatient: boolean;
    }
  ) =>
    request<{ booking: ApiAppointment }>(`/api/doctor/bookings/${encodeURIComponent(id)}/complete`, {
      method: 'POST',
      body: JSON.stringify({ prescription }),
    }),

  skipPatient: (id: string, reason: string) =>
    request<{ booking: ApiAppointment }>(`/api/doctor/bookings/${encodeURIComponent(id)}/skip`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
};
