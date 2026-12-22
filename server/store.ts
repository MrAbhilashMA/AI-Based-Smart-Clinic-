import fs from 'fs';
import path from 'path';
import { hashPassword } from './auth.ts';
import type {
  AppointmentRecord,
  AuditLogRecord,
  ClinicSettings,
  DoctorRecord,
  QueueEventRecord,
  ReceptionistPermissions,
  ServerDatabase,
  UserAccount,
  UserRole,
} from './types.ts';

/**
 * Server-Side Shared Repository
 * -------------------------------
 * Persists clinic state to data/clinic-db.json with atomic rename writes so
 * Patient (/patient), Reception (/reception), and Doctor (/doctor) share one
 * synchronized source of truth across browser tabs, devices, and refreshes.
 *
 * Production migration path: swap these repository methods with parameterized
 * Supabase / PostgreSQL queries using supabase/schema.sql.
 */

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'clinic-db.json');

// Verify DB path stays confined strictly inside DATA_DIR
if (!DB_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid database file path resolution');
}

function minutesAgoIso(minutesAgo: number): string {
  return new Date(Date.now() - minutesAgo * 60 * 1000).toISOString();
}

function daysAgoIso(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

function buildOptionalEnvHash(envVar: string): {
  hash: string | null;
  salt: string | null;
  source: UserAccount['source'];
} {
  const value = process.env[envVar]?.trim();
  if (value && value.length >= 6) {
    const { hash, salt } = hashPassword(value);
    return { hash, salt, source: 'env' };
  }
  return { hash: null, salt: null, source: 'unclaimed' };
}

export const DEFAULT_RECEPTIONIST_PERMISSIONS: ReceptionistPermissions = {
  canVerifyBookings: true,
  canCheckIn: true,
  canAssignDoctors: true,
  canToggleDoctorAvailability: true,
  canManagePharmacy: true,
  canViewAnalytics: true,
  canViewAudit: true,
};

export function createDefaultClinicSettings(): ClinicSettings {
  return {
    clinicName: 'Smart Clinic',
    tagline: 'Token Booking & Queue Management',
    phone: '+91 80 4123 7890',
    email: 'care@smartclinic.local',
    address: '100 Feet Road, Indiranagar, Bengaluru 560038',
    openingTime: '09:00',
    closingTime: '17:00',
    workingDays: [1, 2, 3, 4, 5, 6],
    holidays: [],
    slotDurationMinutes: 30,
    defaultConsultMinutes: 12,
    timeSlots: [
      '09:00 AM',
      '09:30 AM',
      '10:00 AM',
      '10:30 AM',
      '11:00 AM',
      '11:30 AM',
      '12:00 PM',
      '02:00 PM',
      '02:30 PM',
      '03:00 PM',
      '03:30 PM',
      '04:00 PM',
      '04:30 PM',
    ],
    departments: [
      {
        id: 'dept-general-medicine',
        name: 'General Medicine',
        code: 'GM',
        active: true,
        description: 'Primary care, fever, chronic conditions, and preventive health.',
        defaultConsultMinutes: 10,
      },
      {
        id: 'dept-cardiology',
        name: 'Cardiology',
        code: 'CARD',
        active: true,
        description: 'Heart health, ECG evaluations, and blood pressure management.',
        defaultConsultMinutes: 15,
      },
      {
        id: 'dept-pediatrics',
        name: 'Pediatrics',
        code: 'PED',
        active: true,
        description: 'Childhood wellness, vaccinations, and pediatric consultations.',
        defaultConsultMinutes: 12,
      },
      {
        id: 'dept-orthopedics',
        name: 'Orthopedics',
        code: 'ORTH',
        active: true,
        description: 'Bone, joint, sports injury, and mobility consultations.',
        defaultConsultMinutes: 14,
      },
    ],
    rooms: [
      { id: 'room-101', name: 'Room 101', department: 'General Medicine', floor: 'Ground Floor', active: true },
      { id: 'room-204', name: 'Room 204', department: 'Cardiology', floor: '2nd Floor', active: true },
      { id: 'room-106', name: 'Room 106', department: 'Pediatrics', floor: 'Ground Floor', active: true },
      { id: 'room-302', name: 'Room 302', department: 'Orthopedics', floor: '3rd Floor', active: true },
    ],
    updatedAt: new Date().toISOString(),
  };
}

function createSeedDoctors(): DoctorRecord[] {
  return [
    {
      id: 'doc-priya',
      name: 'Dr. Priya Sharma',
      department: 'General Medicine',
      room: 'Room 101',
      qualification: 'MD, Internal Medicine',
      experienceYears: 11,
      avgConsultMinutes: 10,
      available: true,
      avatarUrl: '/src/assets/images/doctor_portrait_1_1797665409709.jpg',
      initials: 'PS',
      accentColor: '#0D7A75',
      languages: ['en', 'kn', 'hi'],
    },
    {
      id: 'doc-rohan',
      name: 'Dr. Rohan Kulkarni',
      department: 'Cardiology',
      room: 'Room 204',
      qualification: 'DM, Cardiology',
      experienceYears: 14,
      avgConsultMinutes: 15,
      available: true,
      avatarUrl: '/src/assets/images/doctor_portrait_2_1797665413799.jpg',
      initials: 'RK',
      accentColor: '#1D63B8',
      languages: ['en', 'kn', 'hi'],
    },
    {
      id: 'doc-ananya',
      name: 'Dr. Ananya Rao',
      department: 'Pediatrics',
      room: 'Room 106',
      qualification: 'MD, Pediatrics',
      experienceYears: 9,
      avgConsultMinutes: 12,
      available: true,
      initials: 'AR',
      accentColor: '#1B7F6E',
      languages: ['en', 'kn'],
    },
    {
      id: 'doc-vikram',
      name: 'Dr. Vikram Shetty',
      department: 'Orthopedics',
      room: 'Room 302',
      qualification: 'MS, Orthopedics',
      experienceYears: 12,
      avgConsultMinutes: 14,
      available: false, // Seeded unavailable to demonstrate assignment guard
      initials: 'VS',
      accentColor: '#4A5D78',
      languages: ['en', 'hi'],
    },
  ];
}

function createSeedDatabase(): ServerDatabase {
  const now = new Date().toISOString();
  const adminCred = buildOptionalEnvHash('DEMO_ADMIN_PASSWORD');
  const receptionCred = buildOptionalEnvHash('DEMO_RECEPTION_PASSWORD');
  const doctorCred = buildOptionalEnvHash('DEMO_DOCTOR_PASSWORD');
  const patientCred = buildOptionalEnvHash('DEMO_PATIENT_PASSWORD');

  const users: UserAccount[] = [
    {
      id: 'usr-super-admin',
      loginId: 'admin@demo.clinic',
      displayName: 'Clinic Super Admin',
      role: 'super_admin',
      active: true,
      passwordHash: adminCred.hash,
      passwordSalt: adminCred.salt,
      source: adminCred.source,
      createdAt: daysAgoIso(30),
    },
    {
      id: 'usr-reception-1',
      loginId: 'reception@demo.clinic',
      displayName: 'Meenakshi Rao (Front Desk)',
      role: 'receptionist',
      department: 'All Departments',
      active: true,
      permissions: { ...DEFAULT_RECEPTIONIST_PERMISSIONS },
      passwordHash: receptionCred.hash,
      passwordSalt: receptionCred.salt,
      source: receptionCred.source,
      createdAt: daysAgoIso(30),
    },
    {
      id: 'usr-doc-priya',
      loginId: 'dr.priya@demo.clinic',
      displayName: 'Dr. Priya Sharma',
      role: 'doctor',
      doctorId: 'doc-priya',
      passwordHash: doctorCred.hash,
      passwordSalt: doctorCred.salt,
      source: doctorCred.source,
      createdAt: daysAgoIso(30),
    },
    {
      id: 'usr-doc-rohan',
      loginId: 'dr.rohan@demo.clinic',
      displayName: 'Dr. Rohan Kulkarni',
      role: 'doctor',
      doctorId: 'doc-rohan',
      passwordHash: doctorCred.hash,
      passwordSalt: doctorCred.salt,
      source: doctorCred.source,
      createdAt: daysAgoIso(30),
    },
    {
      id: 'usr-doc-ananya',
      loginId: 'dr.ananya@demo.clinic',
      displayName: 'Dr. Ananya Rao',
      role: 'doctor',
      doctorId: 'doc-ananya',
      passwordHash: doctorCred.hash,
      passwordSalt: doctorCred.salt,
      source: doctorCred.source,
      createdAt: daysAgoIso(30),
    },
    {
      id: 'usr-doc-vikram',
      loginId: 'dr.vikram@demo.clinic',
      displayName: 'Dr. Vikram Shetty',
      role: 'doctor',
      doctorId: 'doc-vikram',
      passwordHash: doctorCred.hash,
      passwordSalt: doctorCred.salt,
      source: doctorCred.source,
      createdAt: daysAgoIso(30),
    },
    {
      id: 'usr-pat-aditi',
      loginId: 'aditi@demo.clinic',
      displayName: 'Aditi Joshi',
      phone: '9845012345',
      role: 'patient',
      passwordHash: patientCred.hash,
      passwordSalt: patientCred.salt,
      source: patientCred.source,
      createdAt: daysAgoIso(60),
    },
    {
      id: 'usr-pat-suresh',
      loginId: 'suresh@demo.clinic',
      displayName: 'Suresh Nair',
      phone: '9845099881',
      role: 'patient',
      passwordHash: null,
      passwordSalt: null,
      source: 'unclaimed',
      createdAt: daysAgoIso(20),
    },
    {
      id: 'usr-pat-meera',
      loginId: 'meera@demo.clinic',
      displayName: 'Meera Deshmukh',
      phone: '9880144223',
      role: 'patient',
      passwordHash: null,
      passwordSalt: null,
      source: 'unclaimed',
      createdAt: daysAgoIso(18),
    },
    {
      id: 'usr-pat-kiran',
      loginId: 'kiran@demo.clinic',
      displayName: 'Kiran Gowda',
      phone: '9900255678',
      role: 'patient',
      passwordHash: null,
      passwordSalt: null,
      source: 'unclaimed',
      createdAt: daysAgoIso(15),
    },
    {
      id: 'usr-pat-harish',
      loginId: 'harish@demo.clinic',
      displayName: 'Harish Patel',
      phone: '9741188320',
      role: 'patient',
      passwordHash: null,
      passwordSalt: null,
      source: 'unclaimed',
      createdAt: daysAgoIso(12),
    },
    {
      id: 'usr-pat-kavitha',
      loginId: 'kavitha@demo.clinic',
      displayName: 'Kavitha Hegde',
      phone: '9844267119',
      role: 'patient',
      passwordHash: null,
      passwordSalt: null,
      source: 'unclaimed',
      createdAt: daysAgoIso(10),
    },
    {
      id: 'usr-pat-nikhil',
      loginId: 'nikhil@demo.clinic',
      displayName: 'Nikhil Verma',
      phone: '9611033445',
      role: 'patient',
      passwordHash: null,
      passwordSalt: null,
      source: 'unclaimed',
      createdAt: daysAgoIso(5),
    },
    {
      id: 'usr-pat-lakshmi',
      loginId: 'lakshmi@demo.clinic',
      displayName: 'Lakshmi Bhat',
      phone: '9986077412',
      role: 'patient',
      passwordHash: null,
      passwordSalt: null,
      source: 'unclaimed',
      createdAt: daysAgoIso(3),
    },
  ];

  const appointments: AppointmentRecord[] = [
    {
      id: 'bk-101',
      tokenNumber: 'SC-101',
      patientUserId: 'usr-pat-suresh',
      patientName: 'Suresh Nair',
      phone: '9845099881',
      language: 'en',
      department: 'General Medicine',
      preferredDoctorId: 'doc-priya',
      assignedDoctorId: 'doc-priya',
      source: 'web',
      status: 'Completed',
      createdAt: minutesAgoIso(95),
      verifiedAt: minutesAgoIso(88),
      verifiedByUserId: 'usr-reception-1',
      verifiedByName: 'Meenakshi Rao (Front Desk)',
      calledAt: minutesAgoIso(75),
      consultationStartedAt: minutesAgoIso(73),
      completedAt: minutesAgoIso(61),
    },
    {
      id: 'bk-102',
      tokenNumber: 'SC-102',
      patientUserId: 'usr-pat-meera',
      patientName: 'Meera Deshmukh',
      phone: '9880144223',
      language: 'kn',
      department: 'General Medicine',
      preferredDoctorId: 'doc-priya',
      assignedDoctorId: 'doc-priya',
      source: 'voice',
      status: 'In Consultation',
      createdAt: minutesAgoIso(68),
      verifiedAt: minutesAgoIso(60),
      verifiedByUserId: 'usr-reception-1',
      verifiedByName: 'Meenakshi Rao (Front Desk)',
      calledAt: minutesAgoIso(18),
      consultationStartedAt: minutesAgoIso(15),
    },
    {
      id: 'bk-103',
      tokenNumber: 'SC-103',
      patientUserId: 'usr-pat-kiran',
      patientName: 'Kiran Gowda',
      phone: '9900255678',
      language: 'kn',
      department: 'General Medicine',
      preferredDoctorId: 'doc-priya',
      assignedDoctorId: 'doc-priya',
      source: 'web',
      status: 'Called',
      createdAt: minutesAgoIso(52),
      verifiedAt: minutesAgoIso(45),
      verifiedByUserId: 'usr-reception-1',
      verifiedByName: 'Meenakshi Rao (Front Desk)',
      calledAt: minutesAgoIso(3),
    },
    {
      id: 'bk-104',
      tokenNumber: 'SC-104',
      patientUserId: 'usr-pat-aditi',
      patientName: 'Aditi Joshi',
      phone: '9845012345',
      language: 'en',
      department: 'General Medicine',
      preferredDoctorId: 'doc-priya',
      assignedDoctorId: 'doc-priya',
      source: 'web',
      status: 'Waiting',
      createdAt: minutesAgoIso(40),
      verifiedAt: minutesAgoIso(33),
      verifiedByUserId: 'usr-reception-1',
      verifiedByName: 'Meenakshi Rao (Front Desk)',
    },
    {
      id: 'bk-105',
      tokenNumber: 'SC-105',
      patientUserId: 'usr-pat-harish',
      patientName: 'Harish Patel',
      phone: '9741188320',
      language: 'hi',
      department: 'Cardiology',
      preferredDoctorId: 'doc-rohan',
      assignedDoctorId: 'doc-rohan',
      source: 'web',
      status: 'Waiting',
      createdAt: minutesAgoIso(34),
      verifiedAt: minutesAgoIso(25),
      verifiedByUserId: 'usr-reception-1',
      verifiedByName: 'Meenakshi Rao (Front Desk)',
    },
    {
      id: 'bk-106',
      tokenNumber: 'SC-106',
      patientUserId: 'usr-pat-kavitha',
      patientName: 'Kavitha Hegde',
      phone: '9844267119',
      language: 'kn',
      department: 'Pediatrics',
      preferredDoctorId: 'doc-ananya',
      assignedDoctorId: 'doc-ananya',
      source: 'voice',
      status: 'Verified',
      createdAt: minutesAgoIso(24),
      verifiedAt: minutesAgoIso(19),
      verifiedByUserId: 'usr-reception-1',
      verifiedByName: 'Meenakshi Rao (Front Desk)',
    },
    {
      id: 'bk-107',
      tokenNumber: 'SC-107',
      patientUserId: 'usr-pat-nikhil',
      patientName: 'Nikhil Verma',
      phone: '9611033445',
      language: 'hi',
      department: 'Cardiology',
      preferredDoctorId: 'doc-rohan',
      assignedDoctorId: null,
      source: 'web',
      status: 'Pending Verification',
      createdAt: minutesAgoIso(12),
    },
    {
      id: 'bk-108',
      tokenNumber: 'SC-108',
      patientUserId: 'usr-pat-lakshmi',
      patientName: 'Lakshmi Bhat',
      phone: '9986077412',
      language: 'kn',
      department: 'General Medicine',
      preferredDoctorId: 'doc-priya',
      assignedDoctorId: null,
      source: 'voice',
      status: 'Pending Verification',
      createdAt: minutesAgoIso(6),
    },
    {
      id: 'bk-hist-1',
      tokenNumber: 'SC-041',
      patientUserId: 'usr-pat-aditi',
      patientName: 'Aditi Joshi',
      phone: '9845012345',
      language: 'en',
      department: 'General Medicine',
      preferredDoctorId: 'doc-priya',
      assignedDoctorId: 'doc-priya',
      source: 'web',
      status: 'Completed',
      createdAt: daysAgoIso(19),
      verifiedAt: daysAgoIso(19),
      completedAt: daysAgoIso(19),
      isHistorical: true,
    },
  ];

  const prescriptions = [
    {
      id: 'rx-101',
      bookingId: 'bk-101',
      patientUserId: 'usr-pat-suresh',
      doctorId: 'doc-priya',
      doctorName: 'Dr. Priya Sharma',
      diagnosis: 'Seasonal upper respiratory irritation (fictional demo record)',
      notes: 'Demo consultation summary.',
      medicines: [
        { id: 'med-1', name: 'Demo Saline Lozenges', dosage: '1 tablet', frequency: 'Twice daily', duration: '5 days' },
        { id: 'med-2', name: 'Demo Honey Throat Syrup', dosage: '5 ml', frequency: 'At bedtime', duration: '3 days' },
      ],
      instructions: 'Stay hydrated and rest. Fictional demonstration data — not real medical advice.',
      followUpDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      releasedToPatient: true,
      recordedAt: minutesAgoIso(61),
      updatedAt: minutesAgoIso(61),
    },
    {
      id: 'rx-hist-1',
      bookingId: 'bk-hist-1',
      patientUserId: 'usr-pat-aditi',
      doctorId: 'doc-priya',
      doctorName: 'Dr. Priya Sharma',
      diagnosis: 'Routine preventive wellness check (fictional demo)',
      notes: 'Historical demo record created for prescription preview.',
      medicines: [
        { id: 'med-h1', name: 'Demo Multivitamin Tablet', dosage: '1 tablet', frequency: 'Once daily', duration: '30 days' },
        { id: 'med-h2', name: 'Demo Vitamin D3 Sachet', dosage: '1 sachet', frequency: 'Weekly', duration: '4 weeks' },
      ],
      instructions: 'Hydrate well and maintain daily walking. Fictional demo record — not real medical advice.',
      followUpDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      releasedToPatient: true,
      recordedAt: daysAgoIso(19),
      updatedAt: daysAgoIso(19),
    },
  ];

  const queueEvents: QueueEventRecord[] = [
    {
      id: 'qe-1',
      bookingId: 'bk-108',
      tokenNumber: 'SC-108',
      fromStatus: null,
      toStatus: 'Pending Verification',
      actorUserId: 'usr-pat-lakshmi',
      actorName: 'Lakshmi Bhat',
      actorRole: 'patient',
      note: 'Voice booking created — awaiting reception verification.',
      createdAt: minutesAgoIso(6),
    },
    {
      id: 'qe-2',
      bookingId: 'bk-102',
      tokenNumber: 'SC-102',
      fromStatus: 'Called',
      toStatus: 'In Consultation',
      actorUserId: 'usr-doc-priya',
      actorName: 'Dr. Priya Sharma',
      actorRole: 'doctor',
      note: 'Started consultation in Room 101.',
      createdAt: minutesAgoIso(15),
    },
  ];

  const auditLogs: AuditLogRecord[] = [
    {
      id: 'aud-1',
      timestamp: minutesAgoIso(6),
      actorUserId: 'usr-pat-lakshmi',
      actorName: 'Lakshmi Bhat',
      actorRole: 'patient',
      action: 'Booking Created (Voice)',
      entityType: 'appointment',
      entityId: 'bk-108',
      tokenNumber: 'SC-108',
      detail: 'Submitted voice token request for General Medicine (Pending Verification).',
    },
    {
      id: 'aud-2',
      timestamp: minutesAgoIso(12),
      actorUserId: 'usr-pat-nikhil',
      actorName: 'Nikhil Verma',
      actorRole: 'patient',
      action: 'Booking Created (Web)',
      entityType: 'appointment',
      entityId: 'bk-107',
      tokenNumber: 'SC-107',
      detail: 'Submitted web token request for Cardiology (Pending Verification).',
    },
    {
      id: 'aud-3',
      timestamp: minutesAgoIso(19),
      actorUserId: 'usr-reception-1',
      actorName: 'Meenakshi Rao (Front Desk)',
      actorRole: 'receptionist',
      action: 'Verified & Assigned',
      entityType: 'appointment',
      entityId: 'bk-106',
      tokenNumber: 'SC-106',
      detail: 'Verified Kavitha Hegde and assigned to Dr. Ananya Rao.',
    },
    {
      id: 'aud-4',
      timestamp: minutesAgoIso(61),
      actorUserId: 'usr-doc-priya',
      actorName: 'Dr. Priya Sharma',
      actorRole: 'doctor',
      action: 'Consultation Completed',
      entityType: 'appointment',
      entityId: 'bk-101',
      tokenNumber: 'SC-101',
      detail: 'Completed visit and released demo prescription for Suresh Nair.',
    },
  ];

  return {
    version: 1,
    nextTokenSequence: 109,
    users,
    patientProfiles: [
      {
        userId: 'usr-pat-aditi',
        fullName: 'Aditi Joshi',
        phone: '9845012345',
        preferredLanguage: 'en',
        createdAt: now,
        updatedAt: now,
      },
    ],
    doctors: createSeedDoctors(),
    appointments,
    prescriptions,
    queueEvents,
    auditLogs,
    clinicSettings: createDefaultClinicSettings(),
  };
}

let cachedDb: ServerDatabase | null = null;
let writeSeq = 0;
let dbMutex: Promise<void> = Promise.resolve();

/**
 * Serializes read-modify-write mutations so simultaneous requests cannot collide
 * on token generation or temp-file persistence.
 */
export async function withDbLock<T>(fn: () => T | Promise<T>): Promise<T> {
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const prev = dbMutex;
  dbMutex = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

export function allocateNextToken(db: ServerDatabase): string {
  const existing = new Set(db.appointments.map((a) => a.tokenNumber.toUpperCase()));
  let seq = typeof db.nextTokenSequence === 'number' && Number.isFinite(db.nextTokenSequence)
    ? Math.floor(db.nextTokenSequence)
    : 101;
  while (existing.has(`SC-${seq}`)) {
    seq += 1;
  }
  db.nextTokenSequence = seq + 1;
  return `SC-${seq}`;
}

function persistDb(db: ServerDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  writeSeq += 1;
  const tmpFile = path.resolve(DATA_DIR, `.clinic-db.${process.pid}.${writeSeq}.tmp`);
  if (!tmpFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temp database path');
  }
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function getDb(): ServerDatabase {
  if (cachedDb) return cachedDb;
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as ServerDatabase;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.users)) {
        // Always apply configured env passwords if supplied
        const envMap: Array<{ role?: UserRole; env: string }> = [
          { role: 'super_admin', env: 'DEMO_ADMIN_PASSWORD' },
          { role: 'receptionist', env: 'DEMO_RECEPTION_PASSWORD' },
          { role: 'doctor', env: 'DEMO_DOCTOR_PASSWORD' },
        ];
        let modified = false;
        if (!parsed.clinicSettings) {
          parsed.clinicSettings = createDefaultClinicSettings();
          modified = true;
        }
        if (!parsed.users.some((u) => u.role === 'super_admin')) {
          const adminCred = buildOptionalEnvHash('DEMO_ADMIN_PASSWORD');
          parsed.users.unshift({
            id: 'usr-super-admin',
            loginId: 'admin@demo.clinic',
            displayName: 'Clinic Super Admin',
            role: 'super_admin',
            active: true,
            passwordHash: adminCred.hash,
            passwordSalt: adminCred.salt,
            source: adminCred.source,
            createdAt: new Date().toISOString(),
          });
          modified = true;
        }
        for (const item of envMap) {
          const val = process.env[item.env]?.trim();
          if (val && val.length >= 6) {
            for (const u of parsed.users) {
              if (u.role === item.role && u.source !== 'env') {
                const { hash, salt } = hashPassword(val);
                u.passwordHash = hash;
                u.passwordSalt = salt;
                u.source = 'env';
                modified = true;
              }
            }
          }
        }
        const patVal = process.env.DEMO_PATIENT_PASSWORD?.trim();
        if (patVal && patVal.length >= 6) {
          const aditi = parsed.users.find((u) => u.id === 'usr-pat-aditi');
          if (aditi && aditi.source !== 'env') {
            const { hash, salt } = hashPassword(patVal);
            aditi.passwordHash = hash;
            aditi.passwordSalt = salt;
            aditi.source = 'env';
            modified = true;
          }
        }
        // Guarantee token sequence never collides with any existing SC-xxx token
        let maxSeq = 100;
        if (Array.isArray(parsed.appointments)) {
          for (const appt of parsed.appointments) {
            const match = typeof appt.tokenNumber === 'string' ? appt.tokenNumber.match(/^SC-(\d+)$/i) : null;
            if (match) {
              const num = Number(match[1]);
              if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
            }
          }
        }
        if (typeof parsed.nextTokenSequence !== 'number' || parsed.nextTokenSequence <= maxSeq) {
          parsed.nextTokenSequence = maxSeq + 1;
          modified = true;
        }
        cachedDb = parsed;
        if (modified) persistDb(cachedDb);
        return cachedDb;
      }
    }
  } catch {
    // Re-seed below if file is unreadable
  }
  cachedDb = createSeedDatabase();
  persistDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: ServerDatabase): void {
  cachedDb = db;
  persistDb(db);
}

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function appendAuditLog(
  db: ServerDatabase,
  entry: Omit<AuditLogRecord, 'id' | 'timestamp'>
): void {
  db.auditLogs.unshift({
    ...entry,
    id: makeId('aud'),
    timestamp: new Date().toISOString(),
  });
  if (db.auditLogs.length > 200) {
    db.auditLogs = db.auditLogs.slice(0, 200);
  }
}

export function appendQueueEvent(
  db: ServerDatabase,
  entry: Omit<QueueEventRecord, 'id' | 'createdAt'>
): void {
  db.queueEvents.unshift({
    ...entry,
    id: makeId('qe'),
    createdAt: new Date().toISOString(),
  });
  if (db.queueEvents.length > 250) {
    db.queueEvents = db.queueEvents.slice(0, 250);
  }
}
