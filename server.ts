import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {
  type AuthenticatedRequest,
  createAuthMiddleware,
  extractBearerToken,
  hashPassword,
  issueSessionToken,
  revokeSessionToken,
  toSafeUser,
  verifyPassword,
} from './server/auth.ts';
import {
  appendAuditLog,
  appendQueueEvent,
  getDb,
  makeId,
  saveDb,
} from './server/store.ts';
import { estimateWaitTime } from './server/waitTimeEstimator.ts';
import type {
  AppointmentRecord,
  Department,
  LanguageCode,
  PrescriptionMedicine,
  UserAccount,
  UserRole,
} from './server/types.ts';

const PORT = Number(process.env.PORT || 3000);
const VALID_DEPARTMENTS: Department[] = [
  'General Medicine',
  'Cardiology',
  'Pediatrics',
  'Orthopedics',
];
const VALID_LANGUAGES: LanguageCode[] = ['en', 'kn', 'hi'];
const ACTIVE_STATUSES = new Set([
  'Pending Verification',
  'Verified',
  'Waiting',
  'Called',
  'In Consultation',
]);

function normalizeLoginId(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function sanitizePhone(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\D/g, '') : '';
}

function sanitizeText(raw: unknown, maxLen: number): string {
  return typeof raw === 'string' ? raw.trim().slice(0, maxLen) : '';
}

function normalizeTokenInput(raw: unknown): string {
  const cleaned = sanitizeText(raw, 24).toUpperCase().replace(/\s+/g, '');
  if (/^\d{2,6}$/.test(cleaned)) {
    return `SC-${cleaned}`;
  }
  const compactMatch = cleaned.match(/^SC-?(\d{2,6})$/);
  if (compactMatch) {
    return `SC-${compactMatch[1]}`;
  }
  return cleaned;
}

function isValidDepartment(val: unknown): val is Department {
  return typeof val === 'string' && VALID_DEPARTMENTS.includes(val as Department);
}

function isValidLanguage(val: unknown): val is LanguageCode {
  return typeof val === 'string' && VALID_LANGUAGES.includes(val as LanguageCode);
}

function sanitizeMedicines(raw: unknown): PrescriptionMedicine[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: PrescriptionMedicine[] = [];
  for (const item of raw.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const name = sanitizeText(rec.name, 120);
    if (!name) continue;
    cleaned.push({
      id: sanitizeText(rec.id, 64) || makeId('med'),
      name,
      dosage: sanitizeText(rec.dosage, 80) || 'As directed',
      frequency: sanitizeText(rec.frequency, 80) || 'Once daily',
      duration: sanitizeText(rec.duration, 60) || '5 days',
    });
  }
  return cleaned;
}

function mapExpectedPortalToRole(portal: unknown): UserRole | null {
  if (portal === 'patient') return 'patient';
  if (portal === 'reception' || portal === 'receptionist') return 'receptionist';
  if (portal === 'doctor') return 'doctor';
  return null;
}

function findDuplicateWarning(
  target: AppointmentRecord,
  all: AppointmentRecord[]
): string | null {
  if (!ACTIVE_STATUSES.has(target.status)) return null;
  const dup = all.find(
    (other) =>
      other.id !== target.id &&
      !other.isHistorical &&
      ACTIVE_STATUSES.has(other.status) &&
      other.phone === target.phone &&
      other.department === target.department
  );
  if (dup) {
    return `Possible duplicate: ${dup.tokenNumber} (${dup.status}) shares phone & department.`;
  }
  return null;
}

function publicDoctorFields(doc: ReturnType<typeof getDb>['doctors'][number]) {
  return {
    id: doc.id,
    name: doc.name,
    department: doc.department,
    room: doc.room,
    qualification: doc.qualification,
    experienceYears: doc.experienceYears,
    avgConsultMinutes: doc.avgConsultMinutes,
    available: doc.available,
    avatarUrl: doc.avatarUrl,
    initials: doc.initials,
    accentColor: doc.accentColor,
    languages: doc.languages,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  // CORS allowlist for multi-subdomain portal deployments (no wildcard '*' on auth routes)
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const { requireAuth, requireRole } = createAuthMiddleware((id) =>
    getDb().users.find((u) => u.id === id)
  );

  // Health check (minimal non-sensitive info)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: 'express-local-repository' });
  });

  // Public doctor directory (safe non-PII metadata for booking forms)
  app.get('/api/doctors/public', (_req, res) => {
    const db = getDb();
    res.json({ doctors: db.doctors.map(publicDoctorFields) });
  });

  // Safe token status lookup requiring exact match of BOTH tokenNumber AND registered 10-digit phone.
  // Returns minimal non-clinical status info only (no DOB, address, diagnosis, or prescription).
  app.post('/api/public/token-status', (req, res) => {
    const rawToken = normalizeTokenInput(req.body?.tokenNumber);
    const phone = sanitizePhone(req.body?.phone);
    if (!/^SC-\d{2,6}$/.test(rawToken)) {
      res.status(400).json({ error: 'Enter a valid token number (for example, SC-101).' });
      return;
    }
    if (!/^\d{10}$/.test(phone)) {
      res.status(400).json({ error: 'Enter the 10-digit mobile number linked to this token.' });
      return;
    }
    const db = getDb();
    const booking = db.appointments.find(
      (a) => a.tokenNumber.toUpperCase() === rawToken && a.phone === phone
    );
    if (!booking) {
      res.status(404).json({
        error: 'No booking matched that token number and mobile number. Please check both details.',
      });
      return;
    }
    const assignedDoctor = booking.assignedDoctorId
      ? db.doctors.find((d) => d.id === booking.assignedDoctorId)
      : undefined;
    const hasReleasedPrescription = db.prescriptions.some(
      (p) => p.bookingId === booking.id && p.releasedToPatient
    );
    res.json({
      booking: {
        tokenNumber: booking.tokenNumber,
        status: booking.status,
        department: booking.department,
        preferredDate: booking.preferredDate,
        timeSlot: booking.timeSlot,
        createdAt: booking.createdAt,
        checkedInAt: booking.checkedInAt,
        pharmacyStatus: booking.pharmacyStatus ?? 'none',
        dispensedAt: booking.dispensedAt,
        hasReleasedPrescription,
        assignedDoctor: assignedDoctor
          ? {
              id: assignedDoctor.id,
              name: assignedDoctor.name,
              room: assignedDoctor.room,
              department: assignedDoctor.department,
            }
          : null,
        waitEstimate: estimateWaitTime(booking, db.appointments, db.doctors),
      },
    });
  });

  // Public check of whether demo staff/patient accounts need first-run password setup
  // NEVER returns password hashes, salts, or plaintext credentials.
  app.get('/api/auth/setup-status', (req, res) => {
    const portal = req.query.portal;
    const role = mapExpectedPortalToRole(portal);
    if (!role) {
      res.status(400).json({ error: 'Invalid portal parameter.' });
      return;
    }
    const db = getDb();
    const candidates = db.users
      .filter((u) => u.role === role)
      .filter((u) => (role === 'patient' ? u.id === 'usr-pat-aditi' : true))
      .map((u) => ({
        loginId: u.loginId,
        displayName: u.displayName,
        configured: Boolean(u.passwordHash && u.passwordSalt),
        doctorId: u.doctorId,
      }));
    res.json({ portal, accounts: candidates });
  });

  // Patient self-registration (ALWAYS assigns role: 'patient')
  app.post('/api/auth/register', (req, res) => {
    const fullName = sanitizeText(req.body?.fullName, 100);
    const loginId = normalizeLoginId(req.body?.loginId);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const phone = sanitizePhone(req.body?.phone);
    const preferredLanguage = isValidLanguage(req.body?.preferredLanguage)
      ? req.body.preferredLanguage
      : 'en';
    const rawDob = sanitizeText(req.body?.dateOfBirth, 16);
    const dateOfBirth = /^\d{4}-\d{2}-\d{2}$/.test(rawDob) ? rawDob : undefined;
    const gender = sanitizeText(req.body?.gender, 32) || undefined;
    const address = sanitizeText(req.body?.address, 240) || undefined;

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(loginId) && !/^[a-z0-9._-]{3,40}$/.test(loginId)) {
      res.status(400).json({ error: 'Enter a valid email or username (at least 3 characters).' });
      return;
    }
    if (!/^\d{10}$/.test(phone)) {
      res.status(400).json({ error: 'Enter a valid 10-digit mobile phone number.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const db = getDb();
    if (db.users.some((u) => u.loginId === loginId)) {
      res.status(409).json({ error: 'An account with this login ID already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();
    const newUser: UserAccount = {
      id: makeId('usr-pat'),
      loginId,
      displayName: fullName,
      phone,
      role: 'patient', // Strictly forced — cannot register as staff
      passwordHash: hash,
      passwordSalt: salt,
      source: 'registered',
      createdAt: now,
    };

    db.users.push(newUser);
    db.patientProfiles.push({
      userId: newUser.id,
      fullName,
      phone,
      preferredLanguage,
      dateOfBirth,
      gender,
      address,
      createdAt: now,
      updatedAt: now,
    });

    appendAuditLog(db, {
      actorUserId: newUser.id,
      actorName: fullName,
      actorRole: 'patient',
      action: 'Patient Registered',
      entityType: 'auth',
      entityId: newUser.id,
      detail: `Created new patient account (${loginId}).`,
    });
    saveDb(db);

    const session = issueSessionToken(newUser);
    res.status(201).json({
      user: toSafeUser(newUser),
      token: session.token,
      expiresAt: session.expiresAt,
    });
  });

  // One-time first-run password setup for unclaimed seeded demo accounts
  app.post('/api/auth/setup-account', (req, res) => {
    const portalRole = mapExpectedPortalToRole(req.body?.portal);
    const loginId = normalizeLoginId(req.body?.loginId);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!portalRole) {
      res.status(400).json({ error: 'Invalid portal specified.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Choose a password with at least 6 characters.' });
      return;
    }

    const db = getDb();
    const account = db.users.find((u) => u.loginId === loginId && u.role === portalRole);
    if (!account) {
      res.status(404).json({ error: 'Demo account not found for this portal.' });
      return;
    }
    if (account.passwordHash && account.passwordSalt) {
      res.status(403).json({
        error: 'This account already has a password configured. Please sign in normally.',
      });
      return;
    }

    const { hash, salt } = hashPassword(password);
    account.passwordHash = hash;
    account.passwordSalt = salt;
    account.source = 'claimed';

    appendAuditLog(db, {
      actorUserId: account.id,
      actorName: account.displayName,
      actorRole: account.role,
      action: 'Demo Account Password Configured',
      entityType: 'auth',
      entityId: account.id,
      detail: `First-run password configured for ${account.loginId}.`,
    });
    saveDb(db);

    const session = issueSessionToken(account);
    res.json({
      user: toSafeUser(account),
      token: session.token,
      expiresAt: session.expiresAt,
    });
  });

  // Role-specific Login
  app.post('/api/auth/login', (req, res) => {
    const portalRole = mapExpectedPortalToRole(req.body?.portal);
    const loginId = normalizeLoginId(req.body?.loginId);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!portalRole) {
      res.status(400).json({ error: 'Portal context is required.' });
      return;
    }
    if (!loginId || !password) {
      res.status(400).json({ error: 'Enter both login ID and password.' });
      return;
    }

    const db = getDb();
    const account = db.users.find((u) => u.loginId === loginId);

    // Reject if user doesn't exist OR belongs to a different portal role
    if (!account || account.role !== portalRole) {
      res.status(401).json({ error: 'Invalid login ID or password for this portal.' });
      return;
    }

    if (!account.passwordHash || !account.passwordSalt) {
      res.status(409).json({
        error: 'This demo account does not have a password yet. Complete first-run setup first.',
        needsSetup: true,
      });
      return;
    }

    if (!verifyPassword(password, account.passwordHash, account.passwordSalt)) {
      res.status(401).json({ error: 'Invalid login ID or password for this portal.' });
      return;
    }

    const session = issueSessionToken(account);
    res.json({
      user: toSafeUser(account),
      token: session.token,
      expiresAt: session.expiresAt,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) revokeSessionToken(token);
    res.json({ ok: true });
  });

  // =========================================================================
  // PATIENT PORTAL ROUTES (strictly scoped to req.user.id)
  // =========================================================================
  app.get('/api/patient/bookings', requireRole('patient'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const userId = req.user!.id;

    const myBookings = db.appointments
      .filter((a) => a.patientUserId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((a) => {
        const assignedDoctor = a.assignedDoctorId
          ? db.doctors.find((d) => d.id === a.assignedDoctorId)
          : undefined;
        const preferredDoctor = a.preferredDoctorId
          ? db.doctors.find((d) => d.id === a.preferredDoctorId)
          : undefined;
        // Only expose prescriptions explicitly released to THIS patient
        const prescription = db.prescriptions.find(
          (p) =>
            p.bookingId === a.id &&
            p.patientUserId === userId &&
            p.releasedToPatient
        );
        const waitEstimate = estimateWaitTime(a, db.appointments, db.doctors);
        const events = db.queueEvents
          .filter((ev) => ev.bookingId === a.id)
          .sort((x, y) => new Date(x.createdAt).getTime() - new Date(y.createdAt).getTime());

        return {
          ...a,
          assignedDoctor: assignedDoctor ? publicDoctorFields(assignedDoctor) : null,
          preferredDoctor: preferredDoctor ? publicDoctorFields(preferredDoctor) : null,
          waitEstimate,
          prescription: prescription ?? null,
          events,
        };
      });

    res.json({
      bookings: myBookings,
      doctors: db.doctors.map(publicDoctorFields),
    });
  });

  app.post('/api/patient/bookings', requireRole('patient'), (req: AuthenticatedRequest, res) => {
    const patientName = sanitizeText(req.body?.patientName, 100);
    const phone = sanitizePhone(req.body?.phone);
    const department = req.body?.department;
    const language = isValidLanguage(req.body?.language) ? req.body.language : 'en';
    const preferredDoctorId =
      typeof req.body?.preferredDoctorId === 'string' && req.body.preferredDoctorId.trim()
        ? req.body.preferredDoctorId.trim()
        : null;
    const source = req.body?.source === 'voice' ? 'voice' : 'web';
    const rawDate = sanitizeText(req.body?.preferredDate, 20);
    const preferredDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);
    const timeSlot = sanitizeText(req.body?.timeSlot, 32) || undefined;
    const reasonForVisit = sanitizeText(req.body?.reasonForVisit, 240) || undefined;

    if (patientName.length < 2) {
      res.status(400).json({ error: 'Enter a valid patient name (at least 2 characters).' });
      return;
    }
    if (!/^\d{10}$/.test(phone)) {
      res.status(400).json({ error: 'Enter a valid 10-digit mobile phone number.' });
      return;
    }
    if (!isValidDepartment(department)) {
      res.status(400).json({ error: 'Please select a valid clinic department.' });
      return;
    }

    const db = getDb();
    if (preferredDoctorId && !db.doctors.some((d) => d.id === preferredDoctorId)) {
      res.status(400).json({ error: 'Selected preferred doctor does not exist.' });
      return;
    }

    const tokenNumber = `SC-${db.nextTokenSequence++}`;
    const now = new Date().toISOString();
    const newBooking: AppointmentRecord = {
      id: makeId('bk'),
      tokenNumber,
      patientUserId: req.user!.id,
      patientName,
      phone,
      language,
      department,
      preferredDoctorId,
      assignedDoctorId: null, // Hard rule: NEVER enters doctor queue until verified & assigned
      preferredDate,
      timeSlot,
      reasonForVisit,
      source,
      status: 'Pending Verification',
      createdAt: now,
    };

    db.appointments.unshift(newBooking);
    appendQueueEvent(db, {
      bookingId: newBooking.id,
      tokenNumber,
      fromStatus: null,
      toStatus: 'Pending Verification',
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'patient',
      note: `Created via ${source === 'voice' ? 'voice booking' : 'web form'}.`,
    });
    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'patient',
      action: `Booking Created (${source === 'voice' ? 'Voice' : 'Web'})`,
      entityType: 'appointment',
      entityId: newBooking.id,
      tokenNumber,
      detail: `${patientName} requested token ${tokenNumber} for ${department}.`,
    });
    saveDb(db);

    res.status(201).json({
      booking: {
        ...newBooking,
        waitEstimate: estimateWaitTime(newBooking, db.appointments, db.doctors),
        duplicateWarning: findDuplicateWarning(newBooking, db.appointments),
      },
    });
  });

  app.post('/api/patient/bookings/:id/cancel', requireRole('patient'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const booking = db.appointments.find((a) => a.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.patientUserId !== req.user!.id) {
      res.status(403).json({ error: 'You may only cancel your own bookings.' });
      return;
    }
    if (!['Pending Verification', 'Verified', 'Waiting'].includes(booking.status)) {
      res.status(400).json({ error: `Cannot cancel a booking in status "${booking.status}".` });
      return;
    }

    const prevStatus = booking.status;
    booking.status = 'Cancelled';
    booking.assignedDoctorId = null;
    booking.rejectionReason = 'Cancelled by patient';

    appendQueueEvent(db, {
      bookingId: booking.id,
      tokenNumber: booking.tokenNumber,
      fromStatus: prevStatus,
      toStatus: 'Cancelled',
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'patient',
      note: 'Cancelled by patient.',
    });
    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'patient',
      action: 'Booking Cancelled',
      entityType: 'appointment',
      entityId: booking.id,
      tokenNumber: booking.tokenNumber,
      detail: `${booking.patientName} cancelled ${booking.tokenNumber}.`,
    });
    saveDb(db);

    res.json({ booking });
  });

  // =========================================================================
  // RECEPTIONIST PORTAL ROUTES (strictly requireRole('receptionist'))
  // =========================================================================
  app.get('/api/reception/overview', requireRole('receptionist'), (_req, res) => {
    const db = getDb();
    const live = db.appointments
      .filter((a) => !a.isHistorical)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((a) => {
        const rx = db.prescriptions.find((p) => p.bookingId === a.id);
        return {
          ...a,
          pharmacyStatus: a.pharmacyStatus ?? 'none',
          hasPrescription: Boolean(rx),
          hasReleasedPrescription: Boolean(rx?.releasedToPatient),
          duplicateWarning: findDuplicateWarning(a, db.appointments),
          waitEstimate: estimateWaitTime(a, db.appointments, db.doctors),
        };
      });

    const doctors = db.doctors.map((d) => {
      const assigned = live.filter((a) => a.assignedDoctorId === d.id);
      return {
        ...publicDoctorFields(d),
        activeCount: assigned.filter((a) =>
          ['Verified', 'Waiting', 'Called', 'In Consultation'].includes(a.status)
        ).length,
        waitingCount: assigned.filter((a) => ['Verified', 'Waiting'].includes(a.status)).length,
        completedCount: assigned.filter((a) => a.status === 'Completed').length,
      };
    });

    const metrics = {
      total: live.length,
      pending: live.filter((a) => a.status === 'Pending Verification').length,
      verified: live.filter((a) =>
        ['Verified', 'Waiting', 'Called', 'In Consultation'].includes(a.status)
      ).length,
      waiting: live.filter((a) => ['Waiting', 'Called'].includes(a.status)).length,
      duplicates: live.filter((a) => Boolean(a.duplicateWarning)).length,
      availableDoctors: doctors.filter((d) => d.available).length,
    };

    res.json({
      metrics,
      bookings: live,
      doctors,
      auditLogs: db.auditLogs.slice(0, 60),
    });
  });

  app.post('/api/reception/bookings/:id/verify', requireRole('receptionist'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const booking = db.appointments.find((a) => a.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.status !== 'Pending Verification') {
      res.status(400).json({ error: `Booking is already ${booking.status}.` });
      return;
    }

    const now = new Date().toISOString();
    booking.status = 'Verified';
    booking.verifiedAt = now;
    booking.verifiedByUserId = req.user!.id;
    booking.verifiedByName = req.user!.displayName;

    appendQueueEvent(db, {
      bookingId: booking.id,
      tokenNumber: booking.tokenNumber,
      fromStatus: 'Pending Verification',
      toStatus: 'Verified',
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'receptionist',
      note: 'Identity and details verified by front desk.',
    });
    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'receptionist',
      action: 'Booking Verified',
      entityType: 'appointment',
      entityId: booking.id,
      tokenNumber: booking.tokenNumber,
      detail: `${req.user!.displayName} verified ${booking.tokenNumber} (${booking.patientName}).`,
    });
    saveDb(db);

    res.json({ booking });
  });

  // Explicit reception check-in step (Verified -> Waiting) so verification, check-in, and assignment stay distinct
  app.post('/api/reception/bookings/:id/check-in', requireRole('receptionist'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const booking = db.appointments.find((a) => a.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.status !== 'Verified') {
      res.status(400).json({ error: `Only Verified bookings can be checked in (currently "${booking.status}").` });
      return;
    }

    const now = new Date().toISOString();
    booking.status = 'Waiting';
    booking.checkedInAt = now;

    appendQueueEvent(db, {
      bookingId: booking.id,
      tokenNumber: booking.tokenNumber,
      fromStatus: 'Verified',
      toStatus: 'Waiting',
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'receptionist',
      note: 'Checked in at reception and seated in waiting area.',
    });
    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'receptionist',
      action: 'Patient Checked In',
      entityType: 'appointment',
      entityId: booking.id,
      tokenNumber: booking.tokenNumber,
      detail: `${req.user!.displayName} checked in ${booking.tokenNumber} (${booking.patientName}) to Waiting Room.`,
    });
    saveDb(db);

    res.json({ booking });
  });

  // Authorized pharmacy dispensing status transition (requires Completed visit + released prescription)
  app.post('/api/reception/bookings/:id/pharmacy', requireRole('receptionist'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const booking = db.appointments.find((a) => a.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const targetStatus = req.body?.status;
    if (targetStatus !== 'processing' && targetStatus !== 'dispensed') {
      res.status(400).json({ error: 'Pharmacy status must be "processing" or "dispensed".' });
      return;
    }
    if (booking.status !== 'Completed') {
      res.status(400).json({ error: 'Pharmacy dispensing requires a Completed consultation.' });
      return;
    }
    const rx = db.prescriptions.find((p) => p.bookingId === booking.id && p.releasedToPatient);
    if (!rx) {
      res.status(400).json({
        error: 'No doctor-released prescription is attached to this consultation.',
      });
      return;
    }

    if (booking.pharmacyStatus === 'dispensed' && targetStatus === 'processing') {
      res.status(400).json({ error: 'Medicines have already been dispensed for this token.' });
      return;
    }

    const now = new Date().toISOString();
    booking.pharmacyStatus = targetStatus;
    if (targetStatus === 'dispensed') {
      booking.dispensedAt = now;
    }

    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'receptionist',
      action: targetStatus === 'dispensed' ? 'Medicines Dispensed' : 'Pharmacy Processing Started',
      entityType: 'appointment',
      entityId: booking.id,
      tokenNumber: booking.tokenNumber,
      detail: `${req.user!.displayName} marked ${booking.tokenNumber} pharmacy status as ${targetStatus}.`,
    });
    saveDb(db);

    res.json({ booking });
  });

  app.post('/api/reception/bookings/:id/reject', requireRole('receptionist'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const booking = db.appointments.find((a) => a.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.status === 'Completed' || booking.status === 'Cancelled') {
      res.status(400).json({ error: `Cannot reject a ${booking.status} booking.` });
      return;
    }

    const reason = sanitizeText(req.body?.reason, 200) || 'Rejected by reception';
    const prevStatus = booking.status;
    booking.status = 'Cancelled';
    booking.assignedDoctorId = null;
    booking.rejectionReason = reason;

    appendQueueEvent(db, {
      bookingId: booking.id,
      tokenNumber: booking.tokenNumber,
      fromStatus: prevStatus,
      toStatus: 'Cancelled',
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'receptionist',
      note: reason,
    });
    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'receptionist',
      action: 'Booking Rejected',
      entityType: 'appointment',
      entityId: booking.id,
      tokenNumber: booking.tokenNumber,
      detail: `${booking.tokenNumber} rejected by ${req.user!.displayName}: ${reason}`,
    });
    saveDb(db);

    res.json({ booking });
  });

  app.patch('/api/reception/bookings/:id', requireRole('receptionist'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const booking = db.appointments.find((a) => a.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.status === 'Completed' || booking.status === 'Cancelled') {
      res.status(400).json({ error: `Cannot edit a ${booking.status} booking.` });
      return;
    }

    const patientName = sanitizeText(req.body?.patientName, 100);
    const phone = sanitizePhone(req.body?.phone);
    const department = req.body?.department;
    const language = req.body?.language;
    const preferredDoctorId =
      typeof req.body?.preferredDoctorId === 'string' && req.body.preferredDoctorId.trim()
        ? req.body.preferredDoctorId.trim()
        : null;

    if (patientName.length < 2) {
      res.status(400).json({ error: 'Patient name must be at least 2 characters.' });
      return;
    }
    if (!/^\d{10}$/.test(phone)) {
      res.status(400).json({ error: 'Phone number must be 10 digits.' });
      return;
    }
    if (!isValidDepartment(department) || !isValidLanguage(language)) {
      res.status(400).json({ error: 'Invalid department or language.' });
      return;
    }

    booking.patientName = patientName;
    booking.phone = phone;
    booking.department = department;
    booking.language = language;
    booking.preferredDoctorId = preferredDoctorId;

    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'receptionist',
      action: 'Booking Edited',
      entityType: 'appointment',
      entityId: booking.id,
      tokenNumber: booking.tokenNumber,
      detail: `Updated contact/department details for ${booking.tokenNumber} (${patientName}).`,
    });
    saveDb(db);

    res.json({ booking });
  });

  app.post('/api/reception/bookings/:id/assign', requireRole('receptionist'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const booking = db.appointments.find((a) => a.id === req.params.id);
    const doctorId = sanitizeText(req.body?.doctorId, 64);
    const verifyToo = Boolean(req.body?.verifyToo);
    const doctor = db.doctors.find((d) => d.id === doctorId);

    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (!doctor) {
      res.status(404).json({ error: 'Selected doctor not found.' });
      return;
    }
    if (!doctor.available) {
      res.status(400).json({ error: `${doctor.name} is currently unavailable for assignment.` });
      return;
    }
    if (booking.status === 'Completed' || booking.status === 'Cancelled') {
      res.status(400).json({ error: `Cannot assign a ${booking.status} booking.` });
      return;
    }
    if (booking.status === 'Pending Verification' && !verifyToo) {
      res.status(400).json({
        error: 'Bookings must be verified before entering a doctor’s active queue.',
      });
      return;
    }

    const now = new Date().toISOString();
    const prevStatus = booking.status;
    const isReassign = Boolean(booking.assignedDoctorId && booking.assignedDoctorId !== doctor.id);

    booking.assignedDoctorId = doctor.id;
    booking.department = doctor.department;
    if (!booking.verifiedAt) {
      booking.verifiedAt = now;
      booking.verifiedByUserId = req.user!.id;
      booking.verifiedByName = req.user!.displayName;
    }
    if (booking.status === 'Pending Verification' || booking.status === 'Verified') {
      booking.status = 'Waiting';
      booking.checkedInAt = booking.checkedInAt ?? now;
    }

    appendQueueEvent(db, {
      bookingId: booking.id,
      tokenNumber: booking.tokenNumber,
      fromStatus: prevStatus,
      toStatus: booking.status,
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'receptionist',
      note: `${isReassign ? 'Reassigned' : 'Assigned'} to ${doctor.name}.`,
    });
    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'receptionist',
      action: isReassign ? 'Doctor Reassigned' : 'Verified & Assigned',
      entityType: 'appointment',
      entityId: booking.id,
      tokenNumber: booking.tokenNumber,
      detail: `${booking.tokenNumber} (${booking.patientName}) ${
        isReassign ? 'reassigned' : 'assigned'
      } to ${doctor.name} by ${req.user!.displayName}.`,
    });
    saveDb(db);

    res.json({ booking });
  });

  app.patch('/api/reception/doctors/:id/availability', requireRole('receptionist'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const doctor = db.doctors.find((d) => d.id === req.params.id);
    if (!doctor) {
      res.status(404).json({ error: 'Doctor not found.' });
      return;
    }
    const nextAvailable =
      typeof req.body?.available === 'boolean' ? req.body.available : !doctor.available;
    doctor.available = nextAvailable;

    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'receptionist',
      action: 'Doctor Availability Updated',
      entityType: 'doctor',
      entityId: doctor.id,
      detail: `${doctor.name} marked ${nextAvailable ? 'Available' : 'Unavailable'} by ${
        req.user!.displayName
      }.`,
    });
    saveDb(db);

    res.json({ doctor: publicDoctorFields(doctor) });
  });

  app.post('/api/reception/walk-in', requireRole('receptionist'), (req: AuthenticatedRequest, res) => {
    const patientName = sanitizeText(req.body?.patientName, 100);
    const phone = sanitizePhone(req.body?.phone);
    const department = req.body?.department;
    const language = isValidLanguage(req.body?.language) ? req.body.language : 'en';
    const rawDate = sanitizeText(req.body?.preferredDate, 20);
    const preferredDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);
    const timeSlot = sanitizeText(req.body?.timeSlot, 32) || 'Walk-in';
    const requestedDoctorId =
      typeof req.body?.assignedDoctorId === 'string' && req.body.assignedDoctorId.trim()
        ? req.body.assignedDoctorId.trim()
        : null;
    const autoVerify = Boolean(req.body?.verifyImmediately);

    if (patientName.length < 2) {
      res.status(400).json({ error: 'Enter a valid patient name (at least 2 characters).' });
      return;
    }
    if (!/^\d{10}$/.test(phone)) {
      res.status(400).json({ error: 'Enter a valid 10-digit mobile phone number.' });
      return;
    }
    if (!isValidDepartment(department)) {
      res.status(400).json({ error: 'Select a valid clinic department.' });
      return;
    }

    const db = getDb();
    let assignedDoctorId: string | null = null;
    let finalDepartment = department;
    if (requestedDoctorId) {
      const doctor = db.doctors.find((d) => d.id === requestedDoctorId);
      if (!doctor) {
        res.status(404).json({ error: 'Selected doctor not found.' });
        return;
      }
      if (!doctor.available) {
        res.status(400).json({ error: `${doctor.name} is currently unavailable.` });
        return;
      }
      if (!autoVerify) {
        res.status(400).json({
          error: 'Verify the walk-in patient before assigning to an active doctor queue.',
        });
        return;
      }
      assignedDoctorId = doctor.id;
      finalDepartment = doctor.department;
    }

    // Prefer a registered/claimed patient account with the same phone over an unclaimed walk-in profile
    const matchingPatients = db.users.filter((u) => u.role === 'patient' && u.phone === phone);
    let patientUser =
      matchingPatients.find((u) => u.source === 'registered' || u.source === 'claimed' || u.source === 'env') ??
      matchingPatients[0];
    const now = new Date().toISOString();
    if (!patientUser) {
      patientUser = {
        id: makeId('usr-walkin'),
        loginId: `walkin.${phone}.${Date.now().toString(36)}@local.clinic`,
        displayName: patientName,
        phone,
        role: 'patient',
        passwordHash: null,
        passwordSalt: null,
        source: 'unclaimed',
        createdAt: now,
      };
      db.users.push(patientUser);
      db.patientProfiles.push({
        userId: patientUser.id,
        fullName: patientName,
        phone,
        preferredLanguage: language,
        createdAt: now,
        updatedAt: now,
      });
    }

    const tokenNumber = `SC-${db.nextTokenSequence++}`;
    const status: AppointmentRecord['status'] = assignedDoctorId
      ? 'Waiting'
      : autoVerify
      ? 'Verified'
      : 'Pending Verification';

    const newBooking: AppointmentRecord = {
      id: makeId('bk'),
      tokenNumber,
      patientUserId: patientUser.id,
      patientName,
      phone,
      language,
      department: finalDepartment,
      preferredDoctorId: requestedDoctorId,
      assignedDoctorId,
      preferredDate,
      timeSlot,
      source: 'walk-in',
      status,
      createdAt: now,
      ...(status === 'Waiting' ? { checkedInAt: now } : {}),
      ...(autoVerify
        ? {
            verifiedAt: now,
            verifiedByUserId: req.user!.id,
            verifiedByName: req.user!.displayName,
          }
        : {}),
    };

    db.appointments.unshift(newBooking);
    appendQueueEvent(db, {
      bookingId: newBooking.id,
      tokenNumber,
      fromStatus: null,
      toStatus: status,
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'receptionist',
      note: 'Registered as walk-in patient at reception.',
    });
    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'receptionist',
      action: 'Walk-in Registered',
      entityType: 'appointment',
      entityId: newBooking.id,
      tokenNumber,
      detail: `${req.user!.displayName} registered walk-in ${patientName} (${tokenNumber}) — ${status}.`,
    });
    saveDb(db);

    res.status(201).json({
      booking: {
        ...newBooking,
        duplicateWarning: findDuplicateWarning(newBooking, db.appointments),
        waitEstimate: estimateWaitTime(newBooking, db.appointments, db.doctors),
      },
    });
  });

  // =========================================================================
  // DOCTOR PORTAL ROUTES (strictly scoped to req.user.doctorId)
  // =========================================================================
  function rankStatus(s: AppointmentRecord['status']): number {
    if (s === 'In Consultation') return 0;
    if (s === 'Called') return 1;
    if (s === 'Waiting') return 2;
    if (s === 'Verified') return 3;
    if (s === 'Completed') return 4;
    return 5;
  }

  app.get('/api/doctor/queue', requireRole('doctor'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const doctorId = req.user!.doctorId;
    const doctor = db.doctors.find((d) => d.id === doctorId);
    if (!doctor) {
      res.status(404).json({ error: 'Linked doctor profile not found.' });
      return;
    }

    // NEVER return Pending Verification or another doctor's patients
    const queue = db.appointments
      .filter(
        (a) =>
          !a.isHistorical &&
          a.assignedDoctorId === doctorId &&
          a.status !== 'Pending Verification'
      )
      .sort((a, b) => {
        const diff = rankStatus(a.status) - rankStatus(b.status);
        if (diff !== 0) return diff;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      })
      .map((a) => {
        const rx = db.prescriptions.find(
          (p) => p.bookingId === a.id && p.doctorId === doctorId
        );
        return {
          ...a,
          waitEstimate: estimateWaitTime(a, db.appointments, db.doctors),
          prescription: rx ?? null,
        };
      });

    res.json({
      doctor: publicDoctorFields(doctor),
      queue,
      metrics: {
        assigned: queue.filter((a) => a.status !== 'Cancelled').length,
        waiting: queue.filter((a) => ['Verified', 'Waiting', 'Called'].includes(a.status)).length,
        inConsultation: queue.find((a) => a.status === 'In Consultation') ?? null,
        completed: queue.filter((a) => a.status === 'Completed').length,
      },
    });
  });

  app.post('/api/doctor/queue/call-next', requireRole('doctor'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const doctorId = req.user!.doctorId!;
    const doctor = db.doctors.find((d) => d.id === doctorId)!;

    const next = db.appointments
      .filter(
        (a) =>
          !a.isHistorical &&
          a.assignedDoctorId === doctorId &&
          (a.status === 'Waiting' || a.status === 'Verified')
      )
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())[0];

    if (!next) {
      res.status(404).json({ error: 'No waiting patients remaining in your queue.' });
      return;
    }

    const prevStatus = next.status;
    next.status = 'Called';
    next.calledAt = new Date().toISOString();

    appendQueueEvent(db, {
      bookingId: next.id,
      tokenNumber: next.tokenNumber,
      fromStatus: prevStatus,
      toStatus: 'Called',
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'doctor',
      note: `Called to ${doctor.room}.`,
    });
    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'doctor',
      action: 'Patient Called',
      entityType: 'appointment',
      entityId: next.id,
      tokenNumber: next.tokenNumber,
      detail: `${doctor.name} called ${next.tokenNumber} (${next.patientName}) to ${doctor.room}.`,
    });
    saveDb(db);

    res.json({ booking: next });
  });

  app.post('/api/doctor/bookings/:id/call', requireRole('doctor'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const doctorId = req.user!.doctorId!;
    const booking = db.appointments.find((a) => a.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.assignedDoctorId !== doctorId || booking.status === 'Pending Verification') {
      res.status(403).json({ error: 'Access denied. This patient is not assigned to you.' });
      return;
    }
    if (!['Verified', 'Waiting'].includes(booking.status)) {
      res.status(400).json({ error: `Cannot call patient from status "${booking.status}".` });
      return;
    }

    const prev = booking.status;
    booking.status = 'Called';
    booking.calledAt = new Date().toISOString();

    appendQueueEvent(db, {
      bookingId: booking.id,
      tokenNumber: booking.tokenNumber,
      fromStatus: prev,
      toStatus: 'Called',
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'doctor',
      note: 'Patient called for consultation.',
    });
    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'doctor',
      action: 'Patient Called',
      entityType: 'appointment',
      entityId: booking.id,
      tokenNumber: booking.tokenNumber,
      detail: `${req.user!.displayName} called ${booking.tokenNumber}.`,
    });
    saveDb(db);

    res.json({ booking });
  });

  app.post('/api/doctor/bookings/:id/start', requireRole('doctor'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const doctorId = req.user!.doctorId!;
    const booking = db.appointments.find((a) => a.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.assignedDoctorId !== doctorId || booking.status === 'Pending Verification') {
      res.status(403).json({ error: 'Access denied. This patient is not assigned to you.' });
      return;
    }
    if (booking.status === 'Completed' || booking.status === 'Cancelled') {
      res.status(400).json({ error: `Cannot start consultation for a ${booking.status} booking.` });
      return;
    }

    const active = db.appointments.find(
      (a) =>
        !a.isHistorical &&
        a.assignedDoctorId === doctorId &&
        a.status === 'In Consultation' &&
        a.id !== booking.id
    );
    if (active) {
      res.status(400).json({
        error: `Complete ${active.tokenNumber} (${active.patientName}) before starting another consultation.`,
      });
      return;
    }

    const now = new Date().toISOString();
    const prev = booking.status;
    booking.status = 'In Consultation';
    booking.calledAt = booking.calledAt ?? now;
    booking.consultationStartedAt = now;

    appendQueueEvent(db, {
      bookingId: booking.id,
      tokenNumber: booking.tokenNumber,
      fromStatus: prev,
      toStatus: 'In Consultation',
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'doctor',
      note: 'Consultation started.',
    });
    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'doctor',
      action: 'Consultation Started',
      entityType: 'appointment',
      entityId: booking.id,
      tokenNumber: booking.tokenNumber,
      detail: `${req.user!.displayName} started consultation with ${booking.tokenNumber}.`,
    });
    saveDb(db);

    res.json({ booking });
  });

  app.post('/api/doctor/bookings/:id/prescription', requireRole('doctor'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const doctorId = req.user!.doctorId!;
    const booking = db.appointments.find((a) => a.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.assignedDoctorId !== doctorId || booking.status === 'Pending Verification') {
      res.status(403).json({ error: 'Access denied. You cannot edit records for this patient.' });
      return;
    }

    const diagnosis = sanitizeText(req.body?.diagnosis, 300);
    const notes = sanitizeText(req.body?.notes, 1000);
    const instructions = sanitizeText(req.body?.instructions, 500);
    const followUpDate = sanitizeText(req.body?.followUpDate, 20);
    const medicines = sanitizeMedicines(req.body?.medicines);
    const releasedToPatient = Boolean(req.body?.releasedToPatient ?? true);

    if (!diagnosis) {
      res.status(400).json({ error: 'Diagnosis / visit summary is required.' });
      return;
    }
    if (medicines.length === 0) {
      res.status(400).json({ error: 'Add at least one medicine entry.' });
      return;
    }

    const now = new Date().toISOString();
    let rx = db.prescriptions.find((p) => p.bookingId === booking.id);
    if (rx) {
      rx.diagnosis = diagnosis;
      rx.notes = notes;
      rx.medicines = medicines;
      rx.instructions = instructions;
      rx.followUpDate = followUpDate;
      rx.releasedToPatient = releasedToPatient;
      rx.updatedAt = now;
    } else {
      rx = {
        id: makeId('rx'),
        bookingId: booking.id,
        patientUserId: booking.patientUserId,
        doctorId,
        doctorName: req.user!.displayName,
        diagnosis,
        notes,
        medicines,
        instructions,
        followUpDate,
        releasedToPatient,
        recordedAt: now,
        updatedAt: now,
      };
      db.prescriptions.push(rx);
    }

    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'doctor',
      action: releasedToPatient ? 'Prescription Released' : 'Prescription Draft Saved',
      entityType: 'prescription',
      entityId: rx.id,
      tokenNumber: booking.tokenNumber,
      detail: `${req.user!.displayName} saved demo prescription for ${booking.tokenNumber} (${
        releasedToPatient ? 'visible to patient' : 'doctor draft only'
      }).`,
    });
    saveDb(db);

    res.json({ prescription: rx });
  });

  app.post('/api/doctor/bookings/:id/complete', requireRole('doctor'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const doctorId = req.user!.doctorId!;
    const booking = db.appointments.find((a) => a.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.assignedDoctorId !== doctorId || booking.status === 'Pending Verification') {
      res.status(403).json({ error: 'Access denied. This patient is not assigned to you.' });
      return;
    }

    const now = new Date().toISOString();
    const prev = booking.status;
    booking.status = 'Completed';
    booking.completedAt = now;

    // Optional inline prescription payload on completion
    if (req.body?.prescription && typeof req.body.prescription === 'object') {
      const p = req.body.prescription as Record<string, unknown>;
      const diagnosis = sanitizeText(p.diagnosis, 300);
      const medicines = sanitizeMedicines(p.medicines);
      if (diagnosis && medicines.length > 0) {
        const releasedToPatient = Boolean(p.releasedToPatient ?? true);
        let rx = db.prescriptions.find((r) => r.bookingId === booking.id);
        if (rx) {
          rx.diagnosis = diagnosis;
          rx.notes = sanitizeText(p.notes, 1000);
          rx.medicines = medicines;
          rx.instructions = sanitizeText(p.instructions, 500);
          rx.followUpDate = sanitizeText(p.followUpDate, 20);
          rx.releasedToPatient = releasedToPatient;
          rx.updatedAt = now;
        } else {
          rx = {
            id: makeId('rx'),
            bookingId: booking.id,
            patientUserId: booking.patientUserId,
            doctorId,
            doctorName: req.user!.displayName,
            diagnosis,
            notes: sanitizeText(p.notes, 1000),
            medicines,
            instructions: sanitizeText(p.instructions, 500),
            followUpDate: sanitizeText(p.followUpDate, 20),
            releasedToPatient,
            recordedAt: now,
            updatedAt: now,
          };
          db.prescriptions.push(rx);
        }
        appendAuditLog(db, {
          actorUserId: req.user!.id,
          actorName: req.user!.displayName,
          actorRole: 'doctor',
          action: releasedToPatient ? 'Prescription Released' : 'Prescription Draft Saved',
          entityType: 'prescription',
          entityId: rx.id,
          tokenNumber: booking.tokenNumber,
          detail: `${req.user!.displayName} saved demo prescription on completion for ${booking.tokenNumber} (${
            releasedToPatient ? 'visible to patient' : 'doctor draft only'
          }).`,
        });
      }
    }

    appendQueueEvent(db, {
      bookingId: booking.id,
      tokenNumber: booking.tokenNumber,
      fromStatus: prev,
      toStatus: 'Completed',
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'doctor',
      note: 'Consultation completed.',
    });
    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'doctor',
      action: 'Consultation Completed',
      entityType: 'appointment',
      entityId: booking.id,
      tokenNumber: booking.tokenNumber,
      detail: `${req.user!.displayName} completed ${booking.tokenNumber}.`,
    });
    saveDb(db);

    res.json({ booking });
  });

  app.post('/api/doctor/bookings/:id/skip', requireRole('doctor'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const doctorId = req.user!.doctorId!;
    const booking = db.appointments.find((a) => a.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.assignedDoctorId !== doctorId || booking.status === 'Pending Verification') {
      res.status(403).json({ error: 'Access denied. This patient is not assigned to you.' });
      return;
    }
    if (booking.status === 'Completed' || booking.status === 'Cancelled') {
      res.status(400).json({ error: `Cannot skip a ${booking.status} booking.` });
      return;
    }

    const reason = sanitizeText(req.body?.reason, 200) || 'Skipped / cancelled by doctor';
    const prev = booking.status;
    booking.status = 'Cancelled';
    booking.rejectionReason = reason;

    appendQueueEvent(db, {
      bookingId: booking.id,
      tokenNumber: booking.tokenNumber,
      fromStatus: prev,
      toStatus: 'Cancelled',
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'doctor',
      note: reason,
    });
    appendAuditLog(db, {
      actorUserId: req.user!.id,
      actorName: req.user!.displayName,
      actorRole: 'doctor',
      action: 'Patient Skipped',
      entityType: 'appointment',
      entityId: booking.id,
      tokenNumber: booking.tokenNumber,
      detail: `${req.user!.displayName} skipped/cancelled ${booking.tokenNumber}: ${reason}`,
    });
    saveDb(db);

    res.json({ booking });
  });

  // Unknown API route fallback
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Vite middleware in dev, static SPA fallback in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Clinic AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
