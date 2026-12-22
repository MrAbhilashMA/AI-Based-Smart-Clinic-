export type UserRole = 'patient' | 'receptionist' | 'doctor' | 'super_admin';

export type BookingStatus =
  | 'Pending Verification'
  | 'Scheduled'
  | 'Verified'
  | 'Waiting'
  | 'Called'
  | 'In Consultation'
  | 'Completed'
  | 'Cancelled';

export interface AssignmentHistoryEntry {
  id: string;
  doctorId: string;
  doctorName: string;
  previousDoctorId: string | null;
  previousDoctorName: string | null;
  action: 'assigned' | 'reassigned';
  assignedByUserId: string;
  assignedByName: string;
  assignedAt: string;
}

export type BookingSource = 'web' | 'voice' | 'walk-in';
export type LanguageCode = 'en' | 'kn' | 'hi';

export type Department = string;

export interface ReceptionistPermissions {
  canVerifyBookings: boolean;
  canCheckIn: boolean;
  canAssignDoctors: boolean;
  canToggleDoctorAvailability: boolean;
  canManagePharmacy: boolean;
  canViewAnalytics: boolean;
  canViewAudit: boolean;
}

export interface UserAccount {
  id: string;
  loginId: string; // normalized lowercase email or username
  displayName: string;
  role: UserRole;
  phone?: string;
  doctorId?: string; // populated only for role === 'doctor'
  department?: string; // optional assigned clinic/department for receptionists
  active?: boolean; // defaults to true when omitted
  permissions?: ReceptionistPermissions;
  passwordHash: string | null; // null only if unclaimed demo staff account
  passwordSalt: string | null;
  source: 'env' | 'claimed' | 'registered' | 'unclaimed' | 'admin';
  createdAt: string;
  updatedAt?: string;
}

export interface SafeUser {
  id: string;
  loginId: string;
  displayName: string;
  role: UserRole;
  phone?: string;
  doctorId?: string;
  department?: string;
  active?: boolean;
  permissions?: ReceptionistPermissions;
}

export interface PatientProfile {
  userId: string;
  fullName: string;
  phone: string;
  preferredLanguage: LanguageCode;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DoctorRecord {
  id: string;
  name: string;
  department: Department;
  room: string;
  qualification: string;
  specialization?: string;
  experienceYears: number;
  avgConsultMinutes: number;
  available: boolean;
  active?: boolean; // defaults to true when omitted
  consultationTimings?: string;
  workingDays?: number[]; // 0 = Sun .. 6 = Sat
  phone?: string;
  avatarUrl?: string;
  initials: string;
  accentColor: string;
  languages: LanguageCode[];
}

export interface PrescriptionMedicine {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
}

export interface PrescriptionRecord {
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

export type PharmacyStatus = 'none' | 'processing' | 'dispensed';

export interface AppointmentRecord {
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
  reasonForVisit?: string;
  source: BookingSource;
  status: BookingStatus;
  createdAt: string;
  verifiedAt?: string;
  verifiedByUserId?: string;
  verifiedByName?: string;
  checkedInAt?: string;
  calledAt?: string;
  consultationStartedAt?: string;
  completedAt?: string;
  pharmacyStatus?: PharmacyStatus;
  dispensedAt?: string;
  rejectionReason?: string;
  assignmentHistory?: AssignmentHistoryEntry[];
  isHistorical?: boolean;
}

export interface QueueEventRecord {
  id: string;
  bookingId: string;
  tokenNumber: string;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole;
  note: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  action: string;
  entityType: 'appointment' | 'doctor' | 'prescription' | 'auth' | 'receptionist' | 'clinic' | 'user';
  entityId: string;
  tokenNumber?: string;
  fromStatus?: BookingStatus | null;
  toStatus?: BookingStatus;
  detail: string;
}

export interface WaitTimeEstimate {
  estimatedMinutes: number;
  patientsAhead: number;
  avgConsultMinutes: number;
  basisLabel: string;
  formulaText: string;
  confidenceNote: string;
  isDemoEstimate: true;
  modelType: 'arithmetic-baseline';
}

export interface ClinicDepartmentConfig {
  id: string;
  name: string;
  code: string;
  active: boolean;
  description?: string;
  defaultConsultMinutes: number;
}

export interface ClinicRoomConfig {
  id: string;
  name: string;
  department: string;
  floor?: string;
  active: boolean;
}

export interface ClinicHoliday {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
}

export interface ClinicSettings {
  clinicName: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  openingTime: string; // HH:MM (24h)
  closingTime: string; // HH:MM (24h)
  workingDays: number[]; // 0 = Sun .. 6 = Sat
  holidays: ClinicHoliday[];
  slotDurationMinutes: number;
  defaultConsultMinutes: number;
  timeSlots: string[];
  departments: ClinicDepartmentConfig[];
  rooms: ClinicRoomConfig[];
  updatedAt: string;
}

export interface ServerDatabase {
  version: number;
  nextTokenSequence: number;
  users: UserAccount[];
  patientProfiles: PatientProfile[];
  doctors: DoctorRecord[];
  appointments: AppointmentRecord[];
  prescriptions: PrescriptionRecord[];
  queueEvents: QueueEventRecord[];
  auditLogs: AuditLogRecord[];
  clinicSettings?: ClinicSettings;
}
