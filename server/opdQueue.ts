import {
  DOCTOR_ACTIVE_QUEUE_STATUSES,
  getEffectiveAppointmentDate,
  getTodayLocalISO,
} from './transitions.ts';
import type {
  AppointmentRecord,
  Department,
  DoctorRecord,
  ServerDatabase,
} from './types.ts';

const DEPARTMENTS: Department[] = [
  'General Medicine',
  'Cardiology',
  'Pediatrics',
  'Orthopedics',
];

const DEPARTMENT_FALLBACK_MINUTES: Record<Department, number> = {
  'General Medicine': 10,
  Cardiology: 15,
  Pediatrics: 12,
  Orthopedics: 14,
};

export interface PublicQueueToken {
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
  consulting: PublicQueueToken[];
  called: PublicQueueToken[];
  nextWaiting: PublicQueueToken | null;
  upcomingWaiting: PublicQueueToken[];
  waitingCount: number;
  estimatedWaitMinutes: number;
  completedToday: number;
}

export interface PublicOpdQueueSnapshot {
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

function parseHmMinutes(hm: string, fallbackMinutes: number): number {
  const match = /^(\d{2}):(\d{2})$/.exec(hm);
  if (!match) return fallbackMinutes;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallbackMinutes;
  return h * 60 + m;
}

function formatHm12(hm: string): string {
  const match = /^(\d{2}):(\d{2})$/.exec(hm);
  if (!match) return hm;
  const h24 = Number(match[1]);
  const m = match[2];
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${m} ${suffix}`;
}

function getClinicStatus(
  db: ServerDatabase,
  todayIso: string,
  now: Date = new Date()
): PublicOpdQueueSnapshot['clinicStatus'] {
  const settings = db.clinicSettings;
  const openHm = settings?.openingTime || '09:00';
  const closeHm = settings?.closingTime || '17:00';
  const openMin = parseHmMinutes(openHm, 9 * 60);
  const closeMin = parseHmMinutes(closeHm, 17 * 60);
  const workingDays = settings?.workingDays?.length ? settings.workingDays : [1, 2, 3, 4, 5, 6];
  const holiday = settings?.holidays?.find((h) => h.date === todayIso);

  const day = now.getDay(); // 0 = Sunday
  const minutesOfDay = now.getHours() * 60 + now.getMinutes();
  const isSunday = day === 0;
  const isWorkingDay = workingDays.includes(day);
  const withinHours = minutesOfDay >= openMin && minutesOfDay < closeMin;
  const isOpen = isWorkingDay && !holiday && withinHours;
  const hoursRange = `${formatHm12(openHm)} – ${formatHm12(closeHm)}`;

  let message = 'Outpatient consultations are open.';
  if (holiday) {
    message = `Clinic is closed today (${holiday.name}). Regular hours: ${hoursRange}.`;
  } else if (!isWorkingDay) {
    message = isSunday
      ? `Clinic is closed on Sundays. Regular hours: ${hoursRange}.`
      : `Clinic is closed today. Regular hours: ${hoursRange}.`;
  } else if (minutesOfDay < openMin) {
    message = `Clinic opens at ${formatHm12(openHm)} (${hoursRange}).`;
  } else if (minutesOfDay >= closeMin) {
    message = `Outpatient hours (${hoursRange}) have ended for today.`;
  }

  return {
    isOpen,
    isSunday,
    hoursLabel: `OPD · ${hoursRange}`,
    message,
  };
}

function toPublicToken(
  appt: AppointmentRecord,
  doctors: DoctorRecord[],
  position: number | null,
  estimatedWaitMinutes: number
): PublicQueueToken {
  const doc = appt.assignedDoctorId
    ? doctors.find((d) => d.id === appt.assignedDoctorId)
    : undefined;

  return {
    tokenNumber: appt.tokenNumber,
    status: appt.status as PublicQueueToken['status'],
    department: appt.department,
    doctorName: doc?.name ?? null,
    room: doc?.room ?? null,
    position,
    estimatedWaitMinutes,
    isApproximate: true,
  };
}

/**
 * Builds a strictly sanitized, non-PII live OPD queue snapshot for today's active visits.
 * Excludes Pending Verification, Scheduled, legacy Verified, Cancelled, Completed (from active list),
 * and any future-dated appointments.
 */
export function buildPublicOpdQueueSnapshot(
  db: ServerDatabase,
  version: number,
  now: Date = new Date()
): PublicOpdQueueSnapshot {
  const todayIso = getTodayLocalISO();
  const clinicStatus = getClinicStatus(db, todayIso, now);

  const todaysRecords = db.appointments.filter(
    (a) => !a.isHistorical && getEffectiveAppointmentDate(a) <= todayIso
  );

  const activeDepartmentNames: Department[] =
    db.clinicSettings?.departments?.length
      ? db.clinicSettings.departments.filter((d) => d.active).map((d) => d.name)
      : DEPARTMENTS;

  const departments = {} as Record<Department, DepartmentOpdQueue>;
  let totalConsulting = 0;
  let totalCalled = 0;
  let totalWaiting = 0;
  let totalCompletedToday = 0;

  for (const dept of activeDepartmentNames) {
    const deptConfig = db.clinicSettings?.departments?.find((d) => d.name === dept);
    const deptDoctors = db.doctors.filter((d) => d.department === dept && d.active !== false);
    const availableDoctors = deptDoctors.filter((d) => d.available);
    const parallelCapacity = Math.max(1, availableDoctors.length);

    const avgSource = availableDoctors.length > 0 ? availableDoctors : deptDoctors;
    const fallbackMinutes =
      deptConfig?.defaultConsultMinutes ??
      DEPARTMENT_FALLBACK_MINUTES[dept] ??
      db.clinicSettings?.defaultConsultMinutes ??
      12;
    const avgConsultMinutes =
      avgSource.length > 0
        ? Math.round(
            avgSource.reduce((sum, d) => sum + d.avgConsultMinutes, 0) / avgSource.length
          )
        : fallbackMinutes;

    const deptActive = todaysRecords.filter(
      (a) => a.department === dept && DOCTOR_ACTIVE_QUEUE_STATUSES.has(a.status)
    );

    const consultingRows = deptActive
      .filter((a) => a.status === 'In Consultation')
      .sort(
        (a, b) =>
          new Date(a.consultationStartedAt ?? a.createdAt).getTime() -
          new Date(b.consultationStartedAt ?? b.createdAt).getTime()
      );

    const calledRows = deptActive
      .filter((a) => a.status === 'Called')
      .sort(
        (a, b) =>
          new Date(a.calledAt ?? a.createdAt).getTime() -
          new Date(b.calledAt ?? b.createdAt).getTime()
      );

    const waitingRows = deptActive
      .filter((a) => a.status === 'Waiting')
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    const completedToday = db.appointments.filter(
      (a) =>
        !a.isHistorical &&
        a.department === dept &&
        a.status === 'Completed' &&
        getEffectiveAppointmentDate(a) === todayIso
    ).length;

    const consulting = consultingRows.map((a) => toPublicToken(a, db.doctors, null, 0));
    const called = calledRows.map((a) => toPublicToken(a, db.doctors, null, 0));

    // Base workload ahead of the first waiting token: called patients + partial active consults
    const activeAheadUnits = calledRows.length + consultingRows.length * 0.5;
    const waitingTokens = waitingRows.map((a, idx) => {
      const aheadUnits = activeAheadUnits + idx;
      const waitMin = Math.max(
        1,
        Math.round((aheadUnits * avgConsultMinutes) / parallelCapacity)
      );
      return toPublicToken(a, db.doctors, idx + 1, waitMin);
    });

    const nextWaiting = waitingTokens[0] ?? null;
    const upcomingWaiting = waitingTokens.slice(1);

    const estimatedWaitMinutes =
      waitingTokens.length > 0
        ? nextWaiting!.estimatedWaitMinutes
        : calledRows.length > 0 || consultingRows.length > 0
        ? Math.max(1, Math.round((activeAheadUnits * avgConsultMinutes) / parallelCapacity))
        : 0;

    totalConsulting += consulting.length;
    totalCalled += called.length;
    totalWaiting += waitingTokens.length;
    totalCompletedToday += completedToday;

    departments[dept] = {
      department: dept,
      availableDoctors: availableDoctors.length,
      totalDoctors: deptDoctors.length,
      avgConsultMinutes,
      consulting,
      called,
      nextWaiting,
      upcomingWaiting,
      waitingCount: waitingTokens.length,
      estimatedWaitMinutes,
      completedToday,
    };
  }

  return {
    version,
    updatedAt: now.toISOString(),
    date: todayIso,
    clinicStatus,
    totals: {
      consulting: totalConsulting,
      called: totalCalled,
      waiting: totalWaiting,
      completedToday: totalCompletedToday,
    },
    departments,
  };
}
