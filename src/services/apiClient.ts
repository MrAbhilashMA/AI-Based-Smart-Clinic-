import type {
  AssignmentHistoryEntry,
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
  assignmentHistory?: AssignmentHistoryEntry[];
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
  scheduledCount?: number;
  waitingCount: number;
  calledCount?: number;
  inConsultationCount?: number;
  completedCount: number;
}

export interface ApiAuditLog {
  id: string;
  timestamp: string;
  actorUserId?: string;
  actorName: string;
  actorRole: PortalRole | 'system';
  action: string;
  entityType: 'appointment' | 'doctor' | 'prescription' | 'auth';
  entityId: string;
  tokenNumber?: string;
  fromStatus?: BookingStatus | null;
  toStatus?: BookingStatus | null;
  detail: string;
}

export type AnalyticsRange = 'today' | '7d' | '30d' | 'custom';

export interface ReceptionAnalyticsResponse {
  range: AnalyticsRange;
  from: string;
  to: string;
  generatedAt: string;
  summary: {
    total: number;
    pending: number;
    scheduled: number;
    activeQueue: number;
    completed: number;
    cancelled: number;
    walkIns: number;
    web: number;
    voice: number;
    completionRate: number;
  };
  byDoctor: Array<{
    doctorId: string;
    name: string;
    shortName: string;
    department: Department;
    available: boolean;
    total: number;
    waiting: number;
    inConsultation: number;
    scheduled: number;
    completed: number;
    cancelled: number;
  }>;
  byStatus: Array<{
    status: BookingStatus;
    count: number;
  }>;
  byDepartment: Array<{
    department: Department;
    total: number;
    active: number;
    scheduled: number;
    completed: number;
    cancelled: number;
  }>;
  bySource: Array<{
    source: 'web' | 'voice' | 'walk-in';
    label: string;
    count: number;
  }>;
  dailyTrend: Array<{
    date: string;
    label: string;
    total: number;
    completed: number;
    active: number;
    cancelled: number;
  }>;
}

export interface PublicOpdToken {
  tokenNumber: string;
  status: 'In Consultation' | 'Called' | 'Waiting';
  department: Department;
  doctorName: string | null;
  room: string | null;
  position: number | null;
  estimatedWaitMinutes: number;
  isApproximate: true;
}

export interface DepartmentOpdQueue {
  department: Department;
  availableDoctors: number;
  totalDoctors: number;
  avgConsultMinutes: number;
  consulting: PublicOpdToken[];
  called: PublicOpdToken[];
  nextWaiting: PublicOpdToken | null;
  upcomingWaiting: PublicOpdToken[];
  waitingCount: number;
  estimatedWaitMinutes: number;
  completedToday: number;
}

export interface PublicOpdQueueResponse {
  version: number;
  updatedAt: string;
  date: string;
  clinicStatus: {
    isOpen: boolean;
    isSunday: boolean;
    hoursLabel: string;
    message: string;
  };
  totals: {
    consulting: number;
    called: number;
    waiting: number;
    completedToday: number;
  };
  departments: Record<Department, DepartmentOpdQueue>;
}

export interface ReceptionAuditLogsResponse {
  items: ApiAuditLog[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  filters: {
    from: string | null;
    to: string | null;
    role: string;
    entityType: string;
    search: string;
  };
  generatedAt: string;
}

export interface ReceptionOverviewResponse {
  metrics: {
    total: number;
    pending: number;
    scheduled?: number;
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
  scheduledUpcoming?: ApiAppointment[];
  metrics: {
    assigned: number;
    waiting: number;
    scheduled?: number;
    inConsultation: ApiAppointment | null;
    completed: number;
  };
}

// Configurable base URL so each portal can be deployed on its own subdomain
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';

export function getApiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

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
  getPublicOpdQueue: (opts?: { signal?: AbortSignal }) =>
    request<PublicOpdQueueResponse>('/api/public/opd-queue', { signal: opts?.signal }),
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
  getReceptionOverview: (opts?: { includeAudit?: boolean; signal?: AbortSignal }) =>
    request<ReceptionOverviewResponse>(
      opts?.includeAudit === false
        ? '/api/reception/overview?includeAudit=0'
        : '/api/reception/overview',
      { signal: opts?.signal }
    ),

  getReceptionAnalytics: (
    params: {
      range: AnalyticsRange;
      from?: string;
      to?: string;
    },
    opts?: { signal?: AbortSignal }
  ) => {
    const qs = new URLSearchParams({ range: params.range });
    if (params.range === 'custom') {
      if (params.from) qs.set('from', params.from);
      if (params.to) qs.set('to', params.to);
    }
    return request<ReceptionAnalyticsResponse>(`/api/reception/analytics?${qs.toString()}`, {
      signal: opts?.signal,
    });
  },

  getReceptionAuditLogs: (
    params: {
      page?: number;
      pageSize?: number;
      from?: string;
      to?: string;
      role?: string;
      entityType?: string;
      search?: string;
    },
    opts?: { signal?: AbortSignal }
  ) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.role && params.role !== 'all') qs.set('role', params.role);
    if (params.entityType && params.entityType !== 'all') qs.set('entityType', params.entityType);
    if (params.search?.trim()) qs.set('search', params.search.trim());
    return request<ReceptionAuditLogsResponse>(`/api/reception/audit-logs?${qs.toString()}`, {
      signal: opts?.signal,
    });
  },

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
      preferredDate?: string;
      timeSlot?: string;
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
