import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  addDaysISO,
  diffDaysISO,
  formatSlotDateFull,
  formatWeekRangeLabel,
  getDaysFromISO,
  getTodayISO,
  isSundayISO,
} from '../../utils/bookingSlots';

interface AppointmentDatePickerProps {
  id?: string;
  label?: string;
  value: string;
  onChange: (isoDate: string) => void;
}

export function AppointmentDatePicker({
  id = 'appointment-date',
  label = 'Preferred Date',
  value,
  onChange,
}: AppointmentDatePickerProps) {
  const todayIso = useMemo(() => getTodayISO(), []);
  const [weekStartIso, setWeekStartIso] = useState<string>(() => {
    const offset = diffDaysISO(todayIso, value);
    if (offset >= 7) {
      return addDaysISO(todayIso, Math.floor(offset / 7) * 7);
    }
    return todayIso;
  });

  // Re-align visible week only when `value` changes externally (not when user pages weeks)
  const prevValueRef = useRef(value);
  useEffect(() => {
    if (prevValueRef.current === value) return;
    prevValueRef.current = value;
    setWeekStartIso((cur) => {
      const offsetFromWeek = diffDaysISO(cur, value);
      if (offsetFromWeek >= 0 && offsetFromWeek < 7) return cur;
      const offsetFromToday = diffDaysISO(todayIso, value);
      return offsetFromToday >= 0
        ? addDaysISO(todayIso, Math.floor(offsetFromToday / 7) * 7)
        : todayIso;
    });
  }, [value, todayIso]);

  const weekDays = useMemo(() => getDaysFromISO(weekStartIso, 7), [weekStartIso]);
  const weekRangeLabel = useMemo(() => formatWeekRangeLabel(weekDays), [weekDays]);
  const canGoPrev = diffDaysISO(todayIso, weekStartIso) > 0;

  const handlePrevWeek = () => {
    if (!canGoPrev) return;
    const prev = addDaysISO(weekStartIso, -7);
    setWeekStartIso(diffDaysISO(todayIso, prev) < 0 ? todayIso : prev);
  };

  const handleNextWeek = () => {
    setWeekStartIso((cur) => addDaysISO(cur, 7));
  };

  const handleJumpToday = () => {
    setWeekStartIso(todayIso);
    onChange(todayIso);
  };

  const handleDateInputChange = (nextIso: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextIso)) return;
    if (diffDaysISO(todayIso, nextIso) < 0) {
      onChange(todayIso);
      setWeekStartIso(todayIso);
      return;
    }
    onChange(nextIso);
    const offsetFromToday = diffDaysISO(todayIso, nextIso);
    setWeekStartIso(addDaysISO(todayIso, Math.floor(offsetFromToday / 7) * 7));
  };

  const fullSelected = formatSlotDateFull(value) || value;
  const isSelectedSunday = isSundayISO(value);

  return (
    <div className="space-y-2.5">
      {/* Header: Label + Full Selected Date + Full Calendar Picker */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <label htmlFor={id} className="text-xs font-semibold text-[#0F1F38]">
            {label}
          </label>
          <span className="text-xs font-medium text-[#0D7A75] tabular-nums">
            {fullSelected}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {diffDaysISO(todayIso, weekStartIso) >= 7 && (
            <button
              type="button"
              onClick={handleJumpToday}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-[#0D7A75] bg-[#EDF7F6] hover:bg-[#D7EFEC] rounded-lg transition-colors cursor-pointer"
            >
              Today
            </button>
          )}
          <div className="relative flex items-center">
            <Calendar className="w-3.5 h-3.5 text-[#0D7A75] pointer-events-none absolute left-2.5" />
            <input
              id={id}
              type="date"
              min={todayIso}
              value={value}
              aria-label="Choose any date from calendar"
              onChange={(e) => handleDateInputChange(e.target.value)}
              className="h-8 pl-8 pr-2 text-xs font-mono tabular-nums border border-[#CBD5E1] rounded-lg bg-white text-[#0F1F38] focus:border-[#0D7A75] focus:outline-none cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Week Navigation Bar + 7-Day Grid (zero horizontal scrollbar) */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2 space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={handlePrevWeek}
            disabled={!canGoPrev}
            aria-label="Previous week"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg text-[#293E5C] hover:bg-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Prev</span>
          </button>

          <span className="text-[11px] font-semibold text-[#0F1F38] tabular-nums">
            {weekRangeLabel}
          </span>

          <button
            type="button"
            onClick={handleNextWeek}
            aria-label="Next week"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg text-[#0D7A75] hover:bg-white cursor-pointer transition-colors"
          >
            <span className="hidden sm:inline">Next week</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
          {weekDays.map((d) => {
            const active = value === d.iso;
            return (
              <button
                key={d.iso}
                type="button"
                disabled={d.isPast}
                onClick={() => onChange(d.iso)}
                aria-pressed={active}
                aria-label={formatSlotDateFull(d.iso)}
                className={`py-2 px-1 rounded-lg border text-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  active
                    ? 'border-[#0D7A75] bg-[#0D7A75] text-white shadow-xs'
                    : d.isSunday
                    ? 'border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B] hover:border-[#0D7A75]'
                    : 'border-[#CBD5E1] bg-white text-[#0F1F38] hover:border-[#0D7A75]'
                }`}
              >
                <span className="block text-[10px] opacity-85 leading-tight">{d.dayName}</span>
                <span className="block text-xs font-semibold tabular-nums mt-0.5 leading-tight">
                  {d.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {isSelectedSunday && (
        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
          Note: Regular outpatient hours are Monday – Saturday (9:00 AM – 5:00 PM).
        </p>
      )}
    </div>
  );
}
