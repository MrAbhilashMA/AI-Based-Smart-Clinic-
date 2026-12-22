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
  allocateNextToken,
  appendAuditLog,
  appendQueueEvent,
  getDb,
  makeId,
  saveDb,
  withDbLock,
} from './server/store.ts';
import {
  canTransitionStatus,
  DOCTOR_ACTIVE_QUEUE_STATUSES,
  findDoctorScheduleConflict,
  findDuplicateWarning,
  getEffectiveAppointmentDate,
  getTodayLocalISO,
  isFutureAppointment,
  PRE_CHECKIN_STATUSES,
  TERMINAL_STATUSES,
  toLocalDateISO,
} from './server/transitions.ts';
import { buildPublicOpdQueueSnapshot } from './server/opdQueue.ts';
import { estimateWaitTime } from './server/waitTimeEstimator.ts';
import type {
  AppointmentRecord,
  AssignmentHistoryEntry,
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

function shiftLocalDateISO(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return toLocalDateISO(dt);
}

function diffLocalDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const a = new Date(fy, fm - 1, fd).getTime();
  const b = new Date(ty, tm - 1, td).getTime();
  return Math.round((b - a) / 86400000);
}

function formatShortDayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

/**
 * Redacts phone numbers and email/login identifiers from audit descriptions so
 * the Audit Log view does not unnecessarily expose personal contact data.
 */
function redactAuditDetail(detail: string): string {
  return detail
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[redacted-email]')
    .replace(/(?<!\w)(?:\+?91[-\s]?)?\d{10}(?!\w)/g, '[redacted-phone]');
}

function resolveAuditStatusChange(
  entry: ReturnType<typeof getDb>['auditLogs'][number],
  queueEvents: ReturnType<typeof getDb>['queueEvents']
): { fromStatus: string | null; toStatus: string | null } {
  if (entry.toStatus) {
    return { fromStatus: entry.fromStatus ?? null, toStatus: entry.toStatus };
  }
  if (entry.entityType !== 'appointment') {
    return { fromStatus: null, toStatus: null };
  }
  const auditMs = new Date(entry.timestamp).getTime();
  if (Number.isNaN(auditMs)) return { fromStatus: null, toStatus: null };

  let best: (typeof queueEvents)[number] | null = null;
  let bestDiff = Infinity;
  for (const ev of queueEvents) {
    if (ev.bookingId !== entry.entityId) continue;
    if (entry.actorUserId && ev.actorUserId !== entry.actorUserId) continue;
    const evMs = new Date(ev.createdAt).getTime();
    if (Number.isNaN(evMs)) continue;
    const diff = Math.abs(evMs - auditMs);
    if (diff <= 2500 && diff < bestDiff) {
      best = ev;
      bestDiff = diff;
    }
  }
  if (!best) return { fromStatus: null, toStatus: null };
  return { fromStatus: best.fromStatus ?? null, toStatus: best.toStatus };
}

function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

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

function recordAssignmentHistory(
  booking: AppointmentRecord,
  entry: Omit<AssignmentHistoryEntry, 'id' | 'assignedAt'>,
  assignedAt: string
): void {
  if (!Array.isArray(booking.assignmentHistory)) {
    booking.assignmentHistory = [];
  }
  booking.assignmentHistory.push({
    ...entry,
    id: makeId('asgn'),
    assignedAt,
  });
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

  // =========================================================================
  // PUBLIC LIVE OPD QUEUE SNAPSHOT & SSE STREAM (Zero PII)
  // =========================================================================
  let opdQueueVersion = 1;
  const MAX_SSE_PER_IP = 6;
  const MAX_SSE_TOTAL = 200;
  const sseClients = new Set<{ res: express.Response; ip: string }>();
  const sseConnectionsByIp = new Map<string, number>();

  function formatSseEvent(event: string, id: number, data: unknown): string {
    return `event: ${event}\nid: ${id}\ndata: ${JSON.stringify(data)}\n\n`;
  }

  function broadcastOpdQueueUpdate(): void {
    opdQueueVersion += 1;
    if (sseClients.size === 0) return;
    const snapshot = buildPublicOpdQueueSnapshot(getDb(), opdQueueVersion);
    const frame = formatSseEvent('queue_snapshot', opdQueueVersion, snapshot);
    for (const client of sseClients) {
      try {
        client.res.write(frame);
      } catch {
        // Broken pipe cleanup handled on close/error
      }
    }
  }

  function isSseOriginAllowed(req: express.Request): boolean {
    const origin = req.headers.origin;
    if (!origin) return true; // Same-origin or direct EventSource
    if (allowedOrigins.includes(origin)) return true;
    const host = req.get('host');
    if (host) {
      try {
        const parsed = new URL(origin);
        if (parsed.host === host) return true;
      } catch {
        return false;
      }
    }
    return allowedOrigins.length === 0 && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  }

  app.get('/api/public/opd-queue', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const snapshot = buildPublicOpdQueueSnapshot(getDb(), opdQueueVersion);
    res.json(snapshot);
  });

  app.get('/api/public/opd-queue/stream', (req, res) => {
    if (!isSseOriginAllowed(req)) {
      res.status(403).json({ error: 'Unauthorized stream origin.' });
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const currentForIp = sseConnectionsByIp.get(clientIp) ?? 0;
    if (sseClients.size >= MAX_SSE_TOTAL || currentForIp >= MAX_SSE_PER_IP) {
      res.status(429).json({ error: 'Too many live queue stream connections. Please retry shortly.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const client = { res, ip: clientIp };
    sseClients.add(client);
    sseConnectionsByIp.set(clientIp, currentForIp + 1);

    // Send initial complete queue snapshot immediately upon connection
    const initialSnapshot = buildPublicOpdQueueSnapshot(getDb(), opdQueueVersion);
    res.write(formatSseEvent('queue_snapshot', opdQueueVersion, initialSnapshot));

    const heartbeat = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        // Handled by close/error
      }
    }, 20000);

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      clearInterval(heartbeat);
      sseClients.delete(client);
      const count = sseConnectionsByIp.get(clientIp) ?? 1;
      if (count <= 1) {
        sseConnectionsByIp.delete(clientIp);
      } else {
        sseConnectionsByIp.set(clientIp, count - 1);
      }
    };

    req.on('close', cleanup);
    res.on('error', cleanup);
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

  app.post('/api/patient/bookings', requireRole('patient'), async (req: AuthenticatedRequest, res) => {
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
    const todayIso = getTodayLocalISO();
    if (rawDate && !isValidCalendarDate(rawDate)) {
      res.status(400).json({ error: 'Enter a valid appointment date (YYYY-MM-DD).' });
      return;
    }
    const preferredDate = rawDate || todayIso;
    if (preferredDate < todayIso) {
      res.status(400).json({ error: 'Appointment date cannot be in the past.' });
      return;
    }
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

    await withDbLock(() => {
      const db = getDb();
      if (preferredDoctorId) {
        const prefDoc = db.doctors.find((d) => d.id === preferredDoctorId);
        if (!prefDoc) {
          res.status(400).json({ error: 'Selected preferred doctor does not exist.' });
          return;
        }
        if (prefDoc.department !== department) {
          res.status(400).json({
            error: `${prefDoc.name} belongs to ${prefDoc.department}, not ${department}.`,
          });
          return;
        }
      }

      const tokenNumber = allocateNextToken(db);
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

      const duplicateWarning = findDuplicateWarning(newBooking, db.appointments);
      db.appointments.unshift(newBooking);
      appendQueueEvent(db, {
        bookingId: newBooking.id,
        tokenNumber,
        fromStatus: null,
        toStatus: 'Pending Verification',
        actorUserId: req.user!.id,
        actorName: req.user!.displayName,
        actorRole: 'patient',
        note: `Created via ${source === 'voice' ? 'voice booking' : 'web form'} for ${preferredDate}${
          timeSlot ? ` (${timeSlot})` : ''
        }.`,
      });
      appendAuditLog(db, {
        actorUserId: req.user!.id,
        actorName: req.user!.displayName,
        actorRole: 'patient',
        action: `Booking Created (${source === 'voice' ? 'Voice' : 'Web'})`,
        entityType: 'appointment',
        entityId: newBooking.id,
        tokenNumber,
        fromStatus: null,
        toStatus: 'Pending Verification',
        detail: `${patientName} requested token ${tokenNumber} for ${department} on ${preferredDate}${
          timeSlot ? ` at ${timeSlot}` : ''
        }.${duplicateWarning ? ` [${duplicateWarning}]` : ''}`,
      });
      saveDb(db);
      broadcastOpdQueueUpdate();

      res.status(201).json({
        booking: {
          ...newBooking,
          waitEstimate: estimateWaitTime(newBooking, db.appointments, db.doctors),
          duplicateWarning,
        },
      });
    });
  });

  app.post('/api/patient/bookings/:id/cancel', requireRole('patient'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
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
      if (
        !['Pending Verification', 'Scheduled', 'Verified', 'Waiting'].includes(booking.status) ||
        !canTransitionStatus(booking.status, 'Cancelled')
      ) {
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
        fromStatus: prevStatus,
        toStatus: 'Cancelled',
        detail: `${booking.patientName} cancelled ${booking.tokenNumber}.`,
      });
      saveDb(db);
      broadcastOpdQueueUpdate();

      res.json({ booking });
    });
  });

  // =========================================================================
  // RECEPTIONIST PORTAL ROUTES (strictly requireRole('receptionist'))
  // =========================================================================
  app.get('/api/reception/overview', requireRole('receptionist'), (req, res) => {
    const db = getDb();
    const todayIso = getTodayLocalISO();
    const includeAudit = req.query.includeAudit !== '0';
    const live = db.appointments
      .filter((a) => !a.isHistorical)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((a) => {
        const rx = db.prescriptions.find((p) => p.bookingId === a.id);
        return {
          ...a,
          preferredDate: a.preferredDate ?? getEffectiveAppointmentDate(a),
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
        activeCount: assigned.filter(
          (a) =>
            DOCTOR_ACTIVE_QUEUE_STATUSES.has(a.status) &&
            getEffectiveAppointmentDate(a) <= todayIso
        ).length,
        scheduledCount: assigned.filter(
          (a) =>
            (PRE_CHECKIN_STATUSES.has(a.status) || isFutureAppointment(a, todayIso)) &&
            !TERMINAL_STATUSES.has(a.status)
        ).length,
        waitingCount: assigned.filter(
          (a) => a.status === 'Waiting' && getEffectiveAppointmentDate(a) <= todayIso
        ).length,
        calledCount: assigned.filter(
          (a) => a.status === 'Called' && getEffectiveAppointmentDate(a) <= todayIso
        ).length,
        inConsultationCount: assigned.filter(
          (a) => a.status === 'In Consultation' && getEffectiveAppointmentDate(a) <= todayIso
        ).length,
        completedCount: assigned.filter(
          (a) => a.status === 'Completed' && getEffectiveAppointmentDate(a) === todayIso
        ).length,
      };
    });

    const metrics = {
      total: live.length,
      pending: live.filter((a) => a.status === 'Pending Verification').length,
      scheduled: live.filter((a) => PRE_CHECKIN_STATUSES.has(a.status)).length,
      verified: live.filter((a) =>
        ['Scheduled', 'Verified', 'Waiting', 'Called', 'In Consultation'].includes(a.status)
      ).length,
      waiting: live.filter((a) => ['Waiting', 'Called'].includes(a.status)).length,
      duplicates: live.filter((a) => Boolean(a.duplicateWarning)).length,
      availableDoctors: doctors.filter((d) => d.available).length,
    };

    res.json({
      metrics,
      bookings: live,
      doctors,
      ...(includeAudit ? { auditLogs: db.auditLogs.slice(0, 60) } : { auditLogs: [] }),
    });
  });

  // Dedicated Queue Analytics endpoint computed strictly from persisted appointments
  app.get('/api/reception/analytics', requireRole('receptionist'), (req, res) => {
    const db = getDb();
    const todayIso = getTodayLocalISO();
    const rawRange = typeof req.query.range === 'string' ? req.query.range.toLowerCase() : '7d';
    const range: 'today' | '7d' | '30d' | 'custom' =
      rawRange === 'today' || rawRange === '7d' || rawRange === '30d' || rawRange === 'custom'
        ? rawRange
        : '7d';

    let fromIso = todayIso;
    let toIso = todayIso;
    if (range === 'today') {
      fromIso = todayIso;
      toIso = todayIso;
    } else if (range === '7d') {
      fromIso = shiftLocalDateISO(todayIso, -6);
      toIso = todayIso;
    } else if (range === '30d') {
      fromIso = shiftLocalDateISO(todayIso, -29);
      toIso = todayIso;
    } else {
      const qFrom = sanitizeText(req.query.from, 16);
      const qTo = sanitizeText(req.query.to, 16);
      if (!isValidCalendarDate(qFrom) || !isValidCalendarDate(qTo)) {
        res.status(400).json({ error: 'Provide valid start and end dates (YYYY-MM-DD).' });
        return;
      }
      if (qFrom > qTo) {
        res.status(400).json({ error: 'Start date cannot be after end date.' });
        return;
      }
      if (diffLocalDays(qFrom, qTo) > 366) {
        res.status(400).json({ error: 'Custom date range cannot exceed 366 days.' });
        return;
      }
      fromIso = qFrom;
      toIso = qTo;
    }

    const matched = db.appointments.filter((a) => {
      const eff = getEffectiveAppointmentDate(a);
      return eff >= fromIso && eff <= toIso;
    });

    const completedTotal = matched.filter((a) => a.status === 'Completed').length;
    const cancelledTotal = matched.filter((a) => a.status === 'Cancelled').length;
    const completionDenom = matched.length - cancelledTotal;

    const summary = {
      total: matched.length,
      pending: matched.filter((a) => a.status === 'Pending Verification').length,
      scheduled: matched.filter((a) => PRE_CHECKIN_STATUSES.has(a.status)).length,
      activeQueue: matched.filter((a) => DOCTOR_ACTIVE_QUEUE_STATUSES.has(a.status)).length,
      completed: completedTotal,
      cancelled: cancelledTotal,
      walkIns: matched.filter((a) => a.source === 'walk-in').length,
      web: matched.filter((a) => a.source === 'web').length,
      voice: matched.filter((a) => a.source === 'voice').length,
      completionRate:
        completionDenom > 0 ? Math.round((completedTotal / completionDenom) * 100) : 0,
    };

    const byDoctor = db.doctors.map((d) => {
      const docRows = matched.filter((a) => a.assignedDoctorId === d.id);
      return {
        doctorId: d.id,
        name: d.name,
        shortName: d.name.replace(/^Dr\.\s+/i, ''),
        department: d.department,
        available: d.available,
        total: docRows.length,
        waiting: docRows.filter((a) => a.status === 'Waiting' || a.status === 'Called').length,
        inConsultation: docRows.filter((a) => a.status === 'In Consultation').length,
        scheduled: docRows.filter((a) => PRE_CHECKIN_STATUSES.has(a.status)).length,
        completed: docRows.filter((a) => a.status === 'Completed').length,
        cancelled: docRows.filter((a) => a.status === 'Cancelled').length,
      };
    });

    const orderedStatuses = [
      'Pending Verification',
      'Scheduled',
      'Verified',
      'Waiting',
      'Called',
      'In Consultation',
      'Completed',
      'Cancelled',
    ] as const;
    const byStatus = orderedStatuses
      .map((status) => ({
        status,
        count: matched.filter((a) => a.status === status).length,
      }))
      .filter((item) => item.count > 0);

    const byDepartment = VALID_DEPARTMENTS.map((dept) => {
      const deptRows = matched.filter((a) => a.department === dept);
      return {
        department: dept,
        total: deptRows.length,
        active: deptRows.filter((a) => DOCTOR_ACTIVE_QUEUE_STATUSES.has(a.status)).length,
        scheduled: deptRows.filter((a) => PRE_CHECKIN_STATUSES.has(a.status)).length,
        completed: deptRows.filter((a) => a.status === 'Completed').length,
        cancelled: deptRows.filter((a) => a.status === 'Cancelled').length,
      };
    });

    const bySource = [
      { source: 'web', label: 'Web', count: summary.web },
      { source: 'voice', label: 'Voice', count: summary.voice },
      { source: 'walk-in', label: 'Walk-in', count: summary.walkIns },
    ];

    const spanDays = diffLocalDays(fromIso, toIso);
    let dailyTrend: Array<{
      date: string;
      label: string;
      total: number;
      completed: number;
      active: number;
      cancelled: number;
    }> = [];

    if (spanDays >= 0 && spanDays <= 31) {
      for (let i = 0; i <= spanDays; i++) {
        const dIso = shiftLocalDateISO(fromIso, i);
        const dayRows = matched.filter((a) => getEffectiveAppointmentDate(a) === dIso);
        dailyTrend.push({
          date: dIso,
          label: formatShortDayLabel(dIso),
          total: dayRows.length,
          completed: dayRows.filter((a) => a.status === 'Completed').length,
          active: dayRows.filter(
            (a) =>
              DOCTOR_ACTIVE_QUEUE_STATUSES.has(a.status) ||
              PRE_CHECKIN_STATUSES.has(a.status) ||
              a.status === 'Pending Verification'
          ).length,
          cancelled: dayRows.filter((a) => a.status === 'Cancelled').length,
        });
      }
    } else {
      const dateSet = Array.from(
        new Set(matched.map((a) => getEffectiveAppointmentDate(a)))
      ).sort();
      dailyTrend = dateSet.map((dIso) => {
        const dayRows = matched.filter((a) => getEffectiveAppointmentDate(a) === dIso);
        return {
          date: dIso,
          label: formatShortDayLabel(dIso),
          total: dayRows.length,
          completed: dayRows.filter((a) => a.status === 'Completed').length,
          active: dayRows.filter(
            (a) =>
              DOCTOR_ACTIVE_QUEUE_STATUSES.has(a.status) ||
              PRE_CHECKIN_STATUSES.has(a.status) ||
              a.status === 'Pending Verification'
          ).length,
          cancelled: dayRows.filter((a) => a.status === 'Cancelled').length,
        };
      });
    }

    res.json({
      range,
      from: fromIso,
      to: toIso,
      generatedAt: new Date().toISOString(),
      summary,
      byDoctor,
      byStatus,
      byDepartment,
      bySource,
      dailyTrend,
    });
  });

  // Server-side paginated Audit Log endpoint with date-range, role, entity, and privacy redaction
  app.get('/api/reception/audit-logs', requireRole('receptionist'), (req, res) => {
    const db = getDb();
    const rawPage = Number(req.query.page ?? 1);
    const rawPageSize = Number(req.query.pageSize ?? 15);
    const pageSize = Number.isFinite(rawPageSize)
      ? Math.max(5, Math.min(50, Math.floor(rawPageSize)))
      : 15;

    const qFrom = sanitizeText(req.query.from, 16);
    const qTo = sanitizeText(req.query.to, 16);
    if (qFrom && !isValidCalendarDate(qFrom)) {
      res.status(400).json({ error: 'Invalid "from" date (expected YYYY-MM-DD).' });
      return;
    }
    if (qTo && !isValidCalendarDate(qTo)) {
      res.status(400).json({ error: 'Invalid "to" date (expected YYYY-MM-DD).' });
      return;
    }
    if (qFrom && qTo && qFrom > qTo) {
      res.status(400).json({ error: 'Start date cannot be after end date.' });
      return;
    }

    const rawRole = typeof req.query.role === 'string' ? req.query.role.toLowerCase() : 'all';
    const roleFilter = ['all', 'patient', 'receptionist', 'doctor', 'system'].includes(rawRole)
      ? rawRole
      : 'all';

    const rawEntity =
      typeof req.query.entityType === 'string' ? req.query.entityType.toLowerCase() : 'all';
    const entityFilter = ['all', 'appointment', 'doctor', 'prescription', 'auth'].includes(rawEntity)
      ? rawEntity
      : 'all';

    const search = sanitizeText(req.query.search, 80).toLowerCase();

    // Preserve newest-first ordering from db.auditLogs without mutating persisted records
    const filtered = db.auditLogs
      .filter((entry) => {
        if (roleFilter !== 'all' && entry.actorRole !== roleFilter) return false;
        if (entityFilter !== 'all' && entry.entityType !== entityFilter) return false;
        if (qFrom || qTo) {
          const dt = new Date(entry.timestamp);
          if (Number.isNaN(dt.getTime())) return false;
          const entryDate = toLocalDateISO(dt);
          if (qFrom && entryDate < qFrom) return false;
          if (qTo && entryDate > qTo) return false;
        }
        return true;
      })
      .map((entry) => {
        const statusChange = resolveAuditStatusChange(entry, db.queueEvents);
        const safeDetail = redactAuditDetail(entry.detail);
        return {
          id: entry.id,
          timestamp: entry.timestamp,
          actorName: entry.actorName,
          actorRole: entry.actorRole,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId,
          tokenNumber: entry.tokenNumber,
          fromStatus: statusChange.fromStatus,
          toStatus: statusChange.toStatus,
          detail: safeDetail,
        };
      })
      .filter((entry) => {
        if (!search) return true;
        return (
          entry.action.toLowerCase().includes(search) ||
          entry.actorName.toLowerCase().includes(search) ||
          (entry.tokenNumber ?? '').toLowerCase().includes(search) ||
          entry.entityType.toLowerCase().includes(search) ||
          entry.detail.toLowerCase().includes(search)
        );
      });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Number.isFinite(rawPage)
      ? Math.max(1, Math.min(totalPages, Math.floor(rawPage)))
      : 1;
    const startIdx = (page - 1) * pageSize;
    const items = filtered.slice(startIdx, startIdx + pageSize);

    res.json({
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
      },
      filters: {
        from: qFrom || null,
        to: qTo || null,
        role: roleFilter,
        entityType: entityFilter,
        search,
      },
      generatedAt: new Date().toISOString(),
    });
  });

  app.post('/api/reception/bookings/:id/verify', requireRole('receptionist'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
      const db = getDb();
      const booking = db.appointments.find((a) => a.id === req.params.id);
      if (!booking) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }
      if (!canTransitionStatus(booking.status, 'Scheduled')) {
        res.status(400).json({
          error: `Only Pending Verification bookings can be verified (currently "${booking.status}").`,
        });
        return;
      }

      const now = new Date().toISOString();
      const effectiveDate = getEffectiveAppointmentDate(booking);
      const isFuture = isFutureAppointment(booking);
      booking.status = 'Scheduled';
      booking.verifiedAt = now;
      booking.verifiedByUserId = req.user!.id;
      booking.verifiedByName = req.user!.displayName;

      appendQueueEvent(db, {
        bookingId: booking.id,
        tokenNumber: booking.tokenNumber,
        fromStatus: 'Pending Verification',
        toStatus: 'Scheduled',
        actorUserId: req.user!.id,
        actorName: req.user!.displayName,
        actorRole: 'receptionist',
        note: isFuture
          ? `Verified and scheduled for ${effectiveDate}. Awaiting check-in on visit date.`
          : 'Identity and details verified by front desk. Awaiting patient check-in.',
      });
      appendAuditLog(db, {
        actorUserId: req.user!.id,
        actorName: req.user!.displayName,
        actorRole: 'receptionist',
        action: 'Booking Verified',
        entityType: 'appointment',
        entityId: booking.id,
        tokenNumber: booking.tokenNumber,
        fromStatus: 'Pending Verification',
        toStatus: 'Scheduled',
        detail: `${req.user!.displayName} verified ${booking.tokenNumber} (${booking.patientName}) → Scheduled (${effectiveDate}).`,
      });
      saveDb(db);
      broadcastOpdQueueUpdate();

      res.json({ booking });
    });
  });

  // Explicit reception check-in step (Scheduled / legacy Verified -> Waiting)
  // Blocks future appointments so they never enter today's waiting queue prematurely.
  app.post('/api/reception/bookings/:id/check-in', requireRole('receptionist'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
      const db = getDb();
      const booking = db.appointments.find((a) => a.id === req.params.id);
      if (!booking) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }
      if (!PRE_CHECKIN_STATUSES.has(booking.status) || !canTransitionStatus(booking.status, 'Waiting')) {
        res.status(400).json({
          error: `Only Scheduled or Verified bookings can be checked in (currently "${booking.status}").`,
        });
        return;
      }
      const effectiveDate = getEffectiveAppointmentDate(booking);
      if (isFutureAppointment(booking)) {
        res.status(400).json({
          error: `Cannot check in a future appointment scheduled for ${effectiveDate}. Check in on the appointment date.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const prevStatus = booking.status;
      booking.status = 'Waiting';
      booking.checkedInAt = now;

      appendQueueEvent(db, {
        bookingId: booking.id,
        tokenNumber: booking.tokenNumber,
        fromStatus: prevStatus,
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
        fromStatus: prevStatus,
        toStatus: 'Waiting',
        detail: `${req.user!.displayName} checked in ${booking.tokenNumber} (${booking.patientName}) to Waiting Room.`,
      });
      saveDb(db);
      broadcastOpdQueueUpdate();

      res.json({ booking });
    });
  });

  // Authorized pharmacy dispensing status transition (requires Completed visit + released prescription)
  app.post('/api/reception/bookings/:id/pharmacy', requireRole('receptionist'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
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
  });

  app.post('/api/reception/bookings/:id/reject', requireRole('receptionist'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
      const db = getDb();
      const booking = db.appointments.find((a) => a.id === req.params.id);
      if (!booking) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }
      if (!canTransitionStatus(booking.status, 'Cancelled')) {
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
        fromStatus: prevStatus,
        toStatus: 'Cancelled',
        detail: `${booking.tokenNumber} rejected by ${req.user!.displayName}: ${reason}`,
      });
      saveDb(db);
      broadcastOpdQueueUpdate();

      res.json({ booking });
    });
  });

  app.patch('/api/reception/bookings/:id', requireRole('receptionist'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
      const db = getDb();
      const booking = db.appointments.find((a) => a.id === req.params.id);
      if (!booking) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }
      if (TERMINAL_STATUSES.has(booking.status)) {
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
      const rawDate = sanitizeText(req.body?.preferredDate, 20);
      const nextPreferredDate = rawDate ? rawDate : booking.preferredDate;
      const nextTimeSlot =
        req.body?.timeSlot !== undefined
          ? sanitizeText(req.body.timeSlot, 32) || undefined
          : booking.timeSlot;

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
      if (rawDate && !isValidCalendarDate(rawDate)) {
        res.status(400).json({ error: 'Enter a valid appointment date (YYYY-MM-DD).' });
        return;
      }
      if (preferredDoctorId) {
        const prefDoc = db.doctors.find((d) => d.id === preferredDoctorId);
        if (!prefDoc || prefDoc.department !== department) {
          res.status(400).json({ error: 'Selected preferred doctor must exist in the chosen department.' });
          return;
        }
      }
      if (booking.assignedDoctorId) {
        const assignedDoc = db.doctors.find((d) => d.id === booking.assignedDoctorId);
        if (assignedDoc && assignedDoc.department !== department) {
          res.status(400).json({
            error: `Cannot change department while assigned to ${assignedDoc.name} (${assignedDoc.department}). Reject/rebook or reassign first.`,
          });
          return;
        }
        if (
          DOCTOR_ACTIVE_QUEUE_STATUSES.has(booking.status) &&
          nextPreferredDate &&
          nextPreferredDate > getTodayLocalISO()
        ) {
          res.status(400).json({
            error: 'Cannot reschedule a checked-in or in-consultation booking to a future date.',
          });
          return;
        }
        const conflict = findDoctorScheduleConflict(
          {
            id: booking.id,
            preferredDate: nextPreferredDate,
            createdAt: booking.createdAt,
            timeSlot: nextTimeSlot,
          },
          booking.assignedDoctorId,
          db.appointments
        );
        if (conflict) {
          res.status(409).json({
            error: `Schedule conflict: ${assignedDoc?.name ?? 'Assigned doctor'} already has ${
              conflict.tokenNumber
            } on ${getEffectiveAppointmentDate(conflict)} at ${conflict.timeSlot}.`,
          });
          return;
        }
      }

      booking.patientName = patientName;
      booking.phone = phone;
      booking.department = department;
      booking.language = language;
      booking.preferredDoctorId = preferredDoctorId;
      booking.preferredDate = nextPreferredDate;
      booking.timeSlot = nextTimeSlot;

      appendAuditLog(db, {
        actorUserId: req.user!.id,
        actorName: req.user!.displayName,
        actorRole: 'receptionist',
        action: 'Booking Edited',
        entityType: 'appointment',
        entityId: booking.id,
        tokenNumber: booking.tokenNumber,
        detail: `Updated details for ${booking.tokenNumber} (${patientName}, ${department}${
          nextPreferredDate ? `, ${nextPreferredDate}` : ''
        }${nextTimeSlot ? ` ${nextTimeSlot}` : ''}).`,
      });
      saveDb(db);
      broadcastOpdQueueUpdate();

      res.json({ booking });
    });
  });

  app.post('/api/reception/bookings/:id/assign', requireRole('receptionist'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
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
      if (doctor.department !== booking.department) {
        res.status(400).json({
          error: `${doctor.name} (${doctor.department}) does not match booking department (${booking.department}).`,
        });
        return;
      }
      if (TERMINAL_STATUSES.has(booking.status) || booking.status === 'In Consultation') {
        res.status(400).json({ error: `Cannot assign or reassign a ${booking.status} booking.` });
        return;
      }
      if (booking.status === 'Pending Verification' && !verifyToo) {
        res.status(400).json({
          error: 'Bookings must be verified before assigning a doctor.',
        });
        return;
      }

      if (booking.assignedDoctorId === doctor.id && booking.status !== 'Pending Verification') {
        res.json({ booking });
        return;
      }

      // Prevent overlapping concrete time-slot appointments for the same doctor
      const conflict = findDoctorScheduleConflict(booking, doctor.id, db.appointments);
      if (conflict) {
        res.status(409).json({
          error: `Schedule conflict: ${doctor.name} already has ${conflict.tokenNumber} (${conflict.patientName}) assigned on ${getEffectiveAppointmentDate(
            conflict
          )} at ${conflict.timeSlot}.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const prevStatus = booking.status;
      const previousDoctorId = booking.assignedDoctorId;
      const previousDoctor = previousDoctorId
        ? db.doctors.find((d) => d.id === previousDoctorId)
        : undefined;
      const isReassign = Boolean(previousDoctorId && previousDoctorId !== doctor.id);

      booking.assignedDoctorId = doctor.id;

      // Preserve check-in discipline: assigning a doctor NEVER forces a booking into Waiting.
      // Only Pending Verification (with verifyToo) advances to Scheduled.
      // Reassigning a Called patient resets them to Waiting so the new doctor calls them.
      if (booking.status === 'Pending Verification') {
        booking.status = 'Scheduled';
        booking.verifiedAt = now;
        booking.verifiedByUserId = req.user!.id;
        booking.verifiedByName = req.user!.displayName;
      } else if (booking.status === 'Called' && isReassign) {
        booking.status = 'Waiting';
      }

      recordAssignmentHistory(
        booking,
        {
          doctorId: doctor.id,
          doctorName: doctor.name,
          previousDoctorId,
          previousDoctorName: previousDoctor?.name ?? null,
          action: isReassign ? 'reassigned' : 'assigned',
          assignedByUserId: req.user!.id,
          assignedByName: req.user!.displayName,
        },
        now
      );

      appendQueueEvent(db, {
        bookingId: booking.id,
        tokenNumber: booking.tokenNumber,
        fromStatus: prevStatus,
        toStatus: booking.status,
        actorUserId: req.user!.id,
        actorName: req.user!.displayName,
        actorRole: 'receptionist',
        note: isReassign
          ? `Reassigned from ${previousDoctor?.name ?? 'previous doctor'} to ${doctor.name}.`
          : `Assigned to ${doctor.name}${
              booking.status === 'Scheduled' ? ' (remains Scheduled until patient check-in).' : '.'
            }`,
      });
      appendAuditLog(db, {
        actorUserId: req.user!.id,
        actorName: req.user!.displayName,
        actorRole: 'receptionist',
        action: isReassign ? 'Doctor Reassigned' : prevStatus === 'Pending Verification' ? 'Verified & Assigned' : 'Doctor Assigned',
        entityType: 'appointment',
        entityId: booking.id,
        tokenNumber: booking.tokenNumber,
        fromStatus: prevStatus,
        toStatus: booking.status,
        detail: `${booking.tokenNumber} (${booking.patientName}) ${
          isReassign
            ? `reassigned from ${previousDoctor?.name ?? previousDoctorId} to ${doctor.name}`
            : `assigned to ${doctor.name}`
        } by ${req.user!.displayName} [${booking.status}].`,
      });
      saveDb(db);
      broadcastOpdQueueUpdate();

      res.json({ booking });
    });
  });

  app.patch('/api/reception/doctors/:id/availability', requireRole('receptionist'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
      const db = getDb();
      const doctor = db.doctors.find((d) => d.id === req.params.id);
      if (!doctor) {
        res.status(404).json({ error: 'Doctor not found.' });
        return;
      }
      if (typeof req.body?.available !== 'boolean') {
        res.status(400).json({ error: 'Availability value must be a boolean (true or false).' });
        return;
      }
      const nextAvailable = req.body.available;
      if (doctor.available === nextAvailable) {
        res.status(400).json({
          error: `${doctor.name} is already marked ${nextAvailable ? 'Available' : 'Unavailable'}.`,
        });
        return;
      }
      if (!nextAvailable) {
        const activeConsult = db.appointments.find(
          (a) =>
            !a.isHistorical &&
            a.assignedDoctorId === doctor.id &&
            a.status === 'In Consultation'
        );
        if (activeConsult) {
          res.status(409).json({
            error: `Cannot pause ${doctor.name} while consultation ${activeConsult.tokenNumber} is in progress. Complete or skip the consultation first.`,
          });
          return;
        }
      }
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
      broadcastOpdQueueUpdate();

      res.json({ doctor: publicDoctorFields(doctor) });
    });
  });

  app.post('/api/reception/walk-in', requireRole('receptionist'), async (req: AuthenticatedRequest, res) => {
    const patientName = sanitizeText(req.body?.patientName, 100);
    const phone = sanitizePhone(req.body?.phone);
    const department = req.body?.department;
    const language = isValidLanguage(req.body?.language) ? req.body.language : 'en';
    const rawDate = sanitizeText(req.body?.preferredDate, 20);
    const todayIso = getTodayLocalISO();
    if (rawDate && !isValidCalendarDate(rawDate)) {
      res.status(400).json({ error: 'Enter a valid appointment date (YYYY-MM-DD).' });
      return;
    }
    const preferredDate = rawDate || todayIso;
    if (preferredDate < todayIso) {
      res.status(400).json({ error: 'Appointment date cannot be in the past.' });
      return;
    }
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

    await withDbLock(() => {
      const db = getDb();
      let assignedDoctorId: string | null = null;
      let assignedDoctorName: string | null = null;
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
        if (doctor.department !== department) {
          res.status(400).json({
            error: `${doctor.name} (${doctor.department}) does not match selected department (${department}).`,
          });
          return;
        }
        if (!autoVerify) {
          res.status(400).json({
            error: 'Verify the walk-in patient before assigning to a doctor.',
          });
          return;
        }
        const conflict = findDoctorScheduleConflict(
          { id: '', preferredDate, createdAt: new Date().toISOString(), timeSlot },
          doctor.id,
          db.appointments
        );
        if (conflict) {
          res.status(409).json({
            error: `Schedule conflict: ${doctor.name} already has ${conflict.tokenNumber} assigned on ${preferredDate} at ${timeSlot}.`,
          });
          return;
        }
        assignedDoctorId = doctor.id;
        assignedDoctorName = doctor.name;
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

      const tokenNumber = allocateNextToken(db);
      const isFuture = preferredDate > todayIso;
      const status: AppointmentRecord['status'] = !autoVerify
        ? 'Pending Verification'
        : isFuture
        ? 'Scheduled'
        : assignedDoctorId
        ? 'Waiting'
        : 'Scheduled';

      const newBooking: AppointmentRecord = {
        id: makeId('bk'),
        tokenNumber,
        patientUserId: patientUser.id,
        patientName,
        phone,
        language,
        department,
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

      if (assignedDoctorId && assignedDoctorName) {
        recordAssignmentHistory(
          newBooking,
          {
            doctorId: assignedDoctorId,
            doctorName: assignedDoctorName,
            previousDoctorId: null,
            previousDoctorName: null,
            action: 'assigned',
            assignedByUserId: req.user!.id,
            assignedByName: req.user!.displayName,
          },
          now
        );
      }

      const duplicateWarning = findDuplicateWarning(newBooking, db.appointments);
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
        fromStatus: null,
        toStatus: status,
        detail: `${req.user!.displayName} registered walk-in ${patientName} (${tokenNumber}) — ${status} (${preferredDate}).${
          duplicateWarning ? ` [${duplicateWarning}]` : ''
        }`,
      });
      saveDb(db);
      broadcastOpdQueueUpdate();

      res.status(201).json({
        booking: {
          ...newBooking,
          duplicateWarning,
          waitEstimate: estimateWaitTime(newBooking, db.appointments, db.doctors),
        },
      });
    });
  });

  // =========================================================================
  // DOCTOR PORTAL ROUTES (strictly scoped to req.user.doctorId)
  // =========================================================================
  function rankStatus(s: AppointmentRecord['status']): number {
    if (s === 'In Consultation') return 0;
    if (s === 'Called') return 1;
    if (s === 'Waiting') return 2;
    if (s === 'Scheduled' || s === 'Verified') return 3;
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

    const todayIso = getTodayLocalISO();

    // Active consultation queue: STRICTLY checked-in patients for today (never Pending Verification, Scheduled, Verified, or future dates)
    const queue = db.appointments
      .filter((a) => {
        if (a.isHistorical || a.assignedDoctorId !== doctorId) return false;
        const effectiveDate = getEffectiveAppointmentDate(a);
        if (DOCTOR_ACTIVE_QUEUE_STATUSES.has(a.status) && effectiveDate <= todayIso) return true;
        if (a.status === 'Completed' && effectiveDate === todayIso) return true;
        return false;
      })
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
          preferredDate: a.preferredDate ?? getEffectiveAppointmentDate(a),
          waitEstimate: estimateWaitTime(a, db.appointments, db.doctors),
          prescription: rx ?? null,
        };
      });

    // Read-only awareness of assigned future / awaiting-check-in appointments (never actionable until checked in on visit date)
    const scheduledUpcoming = db.appointments
      .filter(
        (a) =>
          !a.isHistorical &&
          a.assignedDoctorId === doctorId &&
          !TERMINAL_STATUSES.has(a.status) &&
          a.status !== 'Pending Verification' &&
          (PRE_CHECKIN_STATUSES.has(a.status) || isFutureAppointment(a, todayIso))
      )
      .sort((a, b) => {
        const da = getEffectiveAppointmentDate(a);
        const dbDate = getEffectiveAppointmentDate(b);
        if (da !== dbDate) return da.localeCompare(dbDate);
        return (a.timeSlot ?? '').localeCompare(b.timeSlot ?? '');
      })
      .map((a) => ({
        ...a,
        preferredDate: a.preferredDate ?? getEffectiveAppointmentDate(a),
        waitEstimate: estimateWaitTime(a, db.appointments, db.doctors),
        prescription: null,
      }));

    res.json({
      doctor: publicDoctorFields(doctor),
      queue,
      scheduledUpcoming,
      metrics: {
        assigned: queue.filter((a) => a.status !== 'Cancelled').length,
        waiting: queue.filter((a) => ['Waiting', 'Called'].includes(a.status)).length,
        scheduled: scheduledUpcoming.length,
        inConsultation: queue.find((a) => a.status === 'In Consultation') ?? null,
        completed: queue.filter((a) => a.status === 'Completed').length,
      },
    });
  });

  app.post('/api/doctor/queue/call-next', requireRole('doctor'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
      const db = getDb();
      const doctorId = req.user!.doctorId!;
      const doctor = db.doctors.find((d) => d.id === doctorId)!;
      const todayIso = getTodayLocalISO();

      const next = db.appointments
        .filter(
          (a) =>
            !a.isHistorical &&
            a.assignedDoctorId === doctorId &&
            a.status === 'Waiting' &&
            getEffectiveAppointmentDate(a) <= todayIso
        )
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())[0];

      if (!next) {
        res.status(404).json({ error: 'No checked-in waiting patients remaining in your queue.' });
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
        fromStatus: prevStatus,
        toStatus: 'Called',
        detail: `${doctor.name} called ${next.tokenNumber} (${next.patientName}) to ${doctor.room}.`,
      });
      saveDb(db);
      broadcastOpdQueueUpdate();

      res.json({ booking: next });
    });
  });

  app.post('/api/doctor/bookings/:id/call', requireRole('doctor'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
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
      if (isFutureAppointment(booking)) {
        res.status(400).json({ error: 'Cannot call a future appointment before its scheduled date.' });
        return;
      }
      if (!canTransitionStatus(booking.status, 'Called')) {
        res.status(400).json({
          error: `Only checked-in Waiting patients can be called (currently "${booking.status}").`,
        });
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
        fromStatus: prev,
        toStatus: 'Called',
        detail: `${req.user!.displayName} called ${booking.tokenNumber}.`,
      });
      saveDb(db);
      broadcastOpdQueueUpdate();

      res.json({ booking });
    });
  });

  app.post('/api/doctor/bookings/:id/start', requireRole('doctor'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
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
      if (isFutureAppointment(booking)) {
        res.status(400).json({ error: 'Cannot start a future appointment before its scheduled date.' });
        return;
      }
      if (!canTransitionStatus(booking.status, 'In Consultation')) {
        res.status(400).json({
          error: `Call the patient first before starting consultation (currently "${booking.status}").`,
        });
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
        fromStatus: prev,
        toStatus: 'In Consultation',
        detail: `${req.user!.displayName} started consultation with ${booking.tokenNumber}.`,
      });
      saveDb(db);
      broadcastOpdQueueUpdate();

      res.json({ booking });
    });
  });

  app.post('/api/doctor/bookings/:id/prescription', requireRole('doctor'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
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
      if (booking.status !== 'In Consultation' && booking.status !== 'Completed') {
        res.status(400).json({
          error: `Prescriptions can only be saved during or after consultation (currently "${booking.status}").`,
        });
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
  });

  app.post('/api/doctor/bookings/:id/complete', requireRole('doctor'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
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
      if (!canTransitionStatus(booking.status, 'Completed')) {
        res.status(400).json({
          error: `Only an In Consultation visit can be completed (currently "${booking.status}").`,
        });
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
        fromStatus: prev,
        toStatus: 'Completed',
        detail: `${req.user!.displayName} completed ${booking.tokenNumber}.`,
      });
      saveDb(db);
      broadcastOpdQueueUpdate();

      res.json({ booking });
    });
  });

  app.post('/api/doctor/bookings/:id/skip', requireRole('doctor'), async (req: AuthenticatedRequest, res) => {
    await withDbLock(() => {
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
      if (
        !DOCTOR_ACTIVE_QUEUE_STATUSES.has(booking.status) ||
        isFutureAppointment(booking) ||
        !canTransitionStatus(booking.status, 'Cancelled')
      ) {
        res.status(400).json({ error: `Cannot skip a booking in status "${booking.status}".` });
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
        fromStatus: prev,
        toStatus: 'Cancelled',
        detail: `${req.user!.displayName} skipped/cancelled ${booking.tokenNumber}: ${reason}`,
      });
      saveDb(db);
      broadcastOpdQueueUpdate();

      res.json({ booking });
    });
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
