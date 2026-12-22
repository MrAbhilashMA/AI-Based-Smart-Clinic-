export type AppRole = 'landing' | 'patient' | 'receptionist' | 'doctor' | 'voice';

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

export type Department =
  | 'General Medicine'
  | 'Cardiology'
  | 'Pediatrics'
  | 'Orthopedics';

export interface Doctor {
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

export interface ConsultationRecord {
  diagnosis: string;
  notes: string;
  medicines: PrescriptionMedicine[];
  instructions: string;
  followUpDate: string;
  recordedAt: string;
  recordedByDoctorName: string;
  recordedByDoctorId: string;
}

export type PharmacyStatus = 'none' | 'processing' | 'dispensed';

export interface Booking {
  id: string;
  tokenNumber: string;
  patientName: string;
  phone: string;
  language: LanguageCode;
  department: Department;
  preferredDoctorId: string | null;
  assignedDoctorId: string | null;
  preferredDate?: string;
  timeSlot?: string;
  source: BookingSource;
  status: BookingStatus;
  createdAt: string;
  verifiedAt?: string;
  checkedInAt?: string;
  calledAt?: string;
  consultationStartedAt?: string;
  completedAt?: string;
  pharmacyStatus?: PharmacyStatus;
  dispensedAt?: string;
  notes?: string;
  rejectionReason?: string;
  assignmentHistory?: AssignmentHistoryEntry[];
  consultation?: ConsultationRecord;
  isHistorical?: boolean;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actor: 'Patient' | 'Receptionist' | 'Doctor' | 'Voice Kiosk' | 'System';
  action: string;
  detail: string;
  tokenNumber?: string;
  read?: boolean;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  message?: string;
}

export interface ClinicState {
  version: number;
  nextTokenSequence: number;
  doctors: Doctor[];
  bookings: Booking[];
  activityLog: ActivityLogEntry[];
  activePatientPhone: string;
  activePatientBookingId: string | null;
  activeDoctorId: string;
  lastUpdated: string;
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
