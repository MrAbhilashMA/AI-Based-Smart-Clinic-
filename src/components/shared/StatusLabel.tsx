import {
  Ban,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Stethoscope,
  Hourglass,
} from 'lucide-react';
import { BookingStatus } from '../../types/clinic';

interface StatusLabelProps {
  status: BookingStatus;
  compact?: boolean;
}

const STATUS_META: Record<
  BookingStatus,
  { color: string; bg: string; icon: typeof Clock }
> = {
  'Pending Verification': {
    color: 'text-amber-800',
    bg: 'bg-amber-50',
    icon: Hourglass,
  },
  Scheduled: {
    color: 'text-sky-800',
    bg: 'bg-sky-50',
    icon: CalendarClock,
  },
  Verified: {
    color: 'text-[#1D63B8]',
    bg: 'bg-[#EEF5FC]',
    icon: ShieldCheck,
  },
  Waiting: {
    color: 'text-[#095E5A]',
    bg: 'bg-[#EDF7F6]',
    icon: Clock,
  },
  Called: {
    color: 'text-indigo-800',
    bg: 'bg-indigo-50',
    icon: BellRing,
  },
  'In Consultation': {
    color: 'text-[#0F1F38]',
    bg: 'bg-sky-100',
    icon: Stethoscope,
  },
  Completed: {
    color: 'text-emerald-800',
    bg: 'bg-emerald-50',
    icon: CheckCircle2,
  },
  Cancelled: {
    color: 'text-red-800',
    bg: 'bg-red-50',
    icon: Ban,
  },
};

export function StatusLabel({ status, compact = false }: StatusLabelProps) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md font-medium whitespace-nowrap ${meta.bg} ${meta.color} ${
        compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <Icon className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
