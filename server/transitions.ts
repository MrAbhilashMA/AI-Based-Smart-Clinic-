import type { AppointmentRecord, BookingStatus } from './types.ts';

export const ACTIVE_BOOKING_STATUSES = new Set<BookingStatus>([
  'Pending Verification',
  'Scheduled',
  'Verified',
  'Waiting',
  'Called',
  'In Consultation',
]);

export const PRE_CHECKIN_STATUSES = new Set<BookingStatus>([
  'Scheduled',
  'Verified',
]);

export const DOCTOR_ACTIVE_QUEUE_STATUSES = new Set<BookingStatus>([
  'Waiting',
  'Called',
  'In Consultation',
]);

export const TERMINAL_STATUSES = new Set<BookingStatus>([
  'Completed',
  'Cancelled',
]);

/**
 * Authoritative backend status transition table.
 * Legacy 'Verified' is preserved so existing records remain valid and can check in to 'Waiting'.
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  'Pending Verification': ['Scheduled', 'Cancelled'],
  Scheduled: ['Waiting', 'Cancelled'],
  Verified: ['Waiting', 'Cancelled'],
  Waiting: ['Called', 'Cancelled'],
  Called: ['In Consultation', 'Waiting', 'Cancelled'],
  'In Consultation': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

export function canTransitionStatus(from: BookingStatus, to: BookingStatus): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function toLocalDateISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayLocalISO(): string {
  return toLocalDateISO(new Date());
}

export function getEffectiveAppointmentDate(booking: Pick<AppointmentRecord, 'preferredDate' | 'createdAt'>): string {
  if (typeof booking.preferredDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(booking.preferredDate)) {
    return booking.preferredDate;
  }
  const created = new Date(booking.createdAt);
  return Number.isNaN(created.getTime()) ? getTodayLocalISO() : toLocalDateISO(created);
}

export function isFutureAppointment(
  booking: Pick<AppointmentRecord, 'preferredDate' | 'createdAt'>,
  todayIso: string = getTodayLocalISO()
): boolean {
  return getEffectiveAppointmentDate(booking) > todayIso;
}

const NON_CONCRETE_SLOTS = new Set(['walk-in', 'voice queue', '']);

export function normalizeSlot(slot?: string): string {
  return typeof slot === 'string' ? slot.trim().toLowerCase() : '';
}

export function isConcreteTimeSlot(slot?: string): boolean {
  const norm = normalizeSlot(slot);
  return norm.length > 0 && !NON_CONCRETE_SLOTS.has(norm);
}

/**
 * Duplicate booking warning (non-blocking):
 * Compares phone, department, preferredDate, and timeSlot so legitimate repeat
 * visits on different dates are NOT falsely flagged as duplicates.
 */
export function findDuplicateWarning(
  target: AppointmentRecord,
  all: AppointmentRecord[]
): string | null {
  if (!ACTIVE_BOOKING_STATUSES.has(target.status)) return null;

  const targetDate = getEffectiveAppointmentDate(target);
  const targetSlotNorm = normalizeSlot(target.timeSlot);
  const targetHasConcreteSlot = isConcreteTimeSlot(target.timeSlot);

  const sameDayMatches = all.filter(
    (other) =>
      other.id !== target.id &&
      !other.isHistorical &&
      ACTIVE_BOOKING_STATUSES.has(other.status) &&
      other.phone === target.phone &&
      other.department === target.department &&
      getEffectiveAppointmentDate(other) === targetDate
  );

  if (sameDayMatches.length === 0) return null;

  if (targetHasConcreteSlot) {
    const exactSlotMatch = sameDayMatches.find(
      (other) => isConcreteTimeSlot(other.timeSlot) && normalizeSlot(other.timeSlot) === targetSlotNorm
    );
    if (exactSlotMatch) {
      return `Possible duplicate: ${exactSlotMatch.tokenNumber} (${exactSlotMatch.status}) has the same phone, department, date (${targetDate}), and time slot (${target.timeSlot}).`;
    }
  }

  const sameDay = sameDayMatches[0];
  return `Same-day booking: ${sameDay.tokenNumber} (${sameDay.status}) shares phone, department, and date (${targetDate}).`;
}

/**
 * Detects overlapping appointments for the same doctor on the same date and concrete time slot.
 */
export function findDoctorScheduleConflict(
  target: Pick<AppointmentRecord, 'id' | 'preferredDate' | 'createdAt' | 'timeSlot'>,
  doctorId: string,
  all: AppointmentRecord[]
): AppointmentRecord | null {
  if (!isConcreteTimeSlot(target.timeSlot)) return null;

  const targetDate = getEffectiveAppointmentDate(target);
  const targetSlotNorm = normalizeSlot(target.timeSlot);

  return (
    all.find(
      (other) =>
        other.id !== target.id &&
        !other.isHistorical &&
        other.assignedDoctorId === doctorId &&
        ACTIVE_BOOKING_STATUSES.has(other.status) &&
        getEffectiveAppointmentDate(other) === targetDate &&
        isConcreteTimeSlot(other.timeSlot) &&
        normalizeSlot(other.timeSlot) === targetSlotNorm
    ) ?? null
  );
}
