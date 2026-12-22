export const CLINIC_TIME_SLOTS = [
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
] as const;

export function getTodayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseISODate(isoDate: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function toISODate(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  const base = parseISODate(isoDate) ?? new Date();
  const dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return toISODate(dt);
}

export function diffDaysISO(fromIso: string, toIso: string): number {
  const from = parseISODate(fromIso);
  const to = parseISODate(toIso);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

export function isSundayISO(isoDate: string): boolean {
  const dt = parseISODate(isoDate);
  return dt ? dt.getDay() === 0 : false;
}

export function formatSlotDate(isoDate?: string): string {
  const dt = isoDate ? parseISODate(isoDate) : null;
  if (!dt) return '';
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatSlotDateFull(isoDate?: string): string {
  const dt = isoDate ? parseISODate(isoDate) : null;
  if (!dt) return '';
  const weekday = dt.toLocaleDateString('en-IN', { weekday: 'short' });
  return `${weekday}, ${formatSlotDate(isoDate)}`;
}

export interface DatePillOption {
  iso: string;
  label: string;
  dayName: string;
  isPast: boolean;
  isSunday: boolean;
}

export function getDaysFromISO(startIso: string, count = 7): DatePillOption[] {
  const todayIso = getTodayISO();
  const start = parseISODate(startIso) ?? new Date();
  const items: DatePillOption[] = [];

  for (let i = 0; i < count; i++) {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const iso = toISODate(dt);
    const dayOffset = diffDaysISO(todayIso, iso);
    const label = dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const dayName =
      dayOffset === 0
        ? 'Today'
        : dayOffset === 1
        ? 'Tmrw'
        : dt.toLocaleDateString('en-IN', { weekday: 'short' });
    items.push({
      iso,
      label,
      dayName,
      isPast: dayOffset < 0,
      isSunday: dt.getDay() === 0,
    });
  }
  return items;
}

export function formatWeekRangeLabel(days: Array<{ iso: string }>): string {
  if (days.length === 0) return '';
  const first = parseISODate(days[0].iso);
  const last = parseISODate(days[days.length - 1].iso);
  if (!first || !last) return '';

  const sameYear = first.getFullYear() === last.getFullYear();
  const firstStr = first.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  const lastStr = last.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `${firstStr} – ${lastStr}`;
}

export function getNextSevenDays(): Array<{ iso: string; label: string; dayName: string }> {
  return getDaysFromISO(getTodayISO(), 7).map(({ iso, label, dayName }) => ({
    iso,
    label,
    dayName: dayName === 'Tmrw' ? 'Tomorrow' : dayName,
  }));
}
