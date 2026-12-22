export type UserRole = 'patient' | 'receptionist' | 'doctor';

export type BookingStatus =
  | 'Pending Verification'
  | 'Verified'
  | 'Waiting'
  | 'Called'
  | 'In Consultation'
  | 'Completed'
  | 'Cancelled';

export type BookingSource = 'web' | 'voice' | 'walk-in';
export type LanguageCode = 'en' | 'kn' | 'hi';

export type Department =
  | 'General Medicine'
  | 'Cardiology'
  | 'Pediatrics'
  | 'Orthopedics';

export interface UserAccount {
  id: string;
  loginId: string; // normalized lowercase email or username
  displayName: string;
  role: UserRole;
  phone?: string;
  doctorId?: string; // populated only for role === 'doctor'
  passwordHash: string | null; // null only if unclaimed demo staff account
  passwordSalt: string | null;
  source: 'env' | 'claimed' | 'registered' | 'unclaimed';
  createdAt: string;
}

export interface SafeUser {
  id: string;
  loginId: string;
  displayName: string;
  role: UserRole;
  phone?: string;
  doctorId?: string;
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
  experienceYears: number;
  avgConsultMinutes: number;
  available: boolean;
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
  entityType: 'appointment' | 'doctor' | 'prescription' | 'auth';
  entityId: string;
  tokenNumber?: string;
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
}
