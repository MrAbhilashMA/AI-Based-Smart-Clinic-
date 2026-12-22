import { Booking, Department, Doctor, WaitTimeEstimate } from '../types/clinic';

/**
 * Isolated Wait-Time Prediction Module
 * ------------------------------------
 * Currently implements a deterministic arithmetic baseline:
 *   estimatedWait = patientsAhead * assumedAvgConsultMinutes
 *
 * Future ML Replacement Contract:
 * Replace `estimateWaitTime` body with an API call or inference hook that
 * accepts historical consultation durations, doctor velocity, time-of-day
 * congestion, and visit type features from a trained & validated model.
 */

const DEPARTMENT_FALLBACK_MINUTES: Record<Department, number> = {
  'General Medicine': 10,
  Cardiology: 15,
  Pediatrics: 12,
  Orthopedics: 14,
};

export interface WaitEstimateInput {
  targetBooking: Booking;
  allBookings: Booking[];
  doctors: Doctor[];
}

export function getActiveQueueAheadCount(
  targetBooking: Booking,
  allBookings: Booking[]
): number {
  const activeStatuses = new Set(['Waiting', 'Called', 'In Consultation']);
  if (!activeStatuses.has(targetBooking.status)) {
    return 0;
  }

  // If assigned to a doctor, count only active bookings for that same doctor
  if (targetBooking.assignedDoctorId) {
    const doctorQueue = allBookings
      .filter(
        (b) =>
          !b.isHistorical &&
          b.assignedDoctorId === targetBooking.assignedDoctorId &&
          activeStatuses.has(b.status)
      )
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    // Priority order: In Consultation / Called are always ahead of Waiting / Verified
    const priorityRank = (s: Booking['status']): number => {
      if (s === 'In Consultation') return 0;
      if (s === 'Called') return 1;
      if (s === 'Waiting') return 2;
      return 3;
    };

    const sorted = [...doctorQueue].sort((a, b) => {
      const rankDiff = priorityRank(a.status) - priorityRank(b.status);
      if (rankDiff !== 0) return rankDiff;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    const idx = sorted.findIndex((b) => b.id === targetBooking.id);
    return idx > 0 ? idx : 0;
  }

  // Otherwise fallback to department active bookings ahead
  const deptQueue = allBookings
    .filter(
      (b) =>
        !b.isHistorical &&
        b.department === targetBooking.department &&
        activeStatuses.has(b.status)
    )
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const idx = deptQueue.findIndex((b) => b.id === targetBooking.id);
  return idx > 0 ? idx : 0;
}

export function estimateWaitTime({
  targetBooking,
  allBookings,
  doctors,
}: WaitEstimateInput): WaitTimeEstimate {
  if (targetBooking.status === 'In Consultation' || targetBooking.status === 'Completed' || targetBooking.status === 'Cancelled') {
    return {
      estimatedMinutes: 0,
      patientsAhead: 0,
      avgConsultMinutes: 0,
      basisLabel: targetBooking.status === 'In Consultation' ? 'Currently with doctor' : 'No active wait',
      formulaText: '0 min remaining in queue',
      confidenceNote: 'Demo estimate only — real ML predictions require a trained model and validated historical clinic data.',
      isDemoEstimate: true,
      modelType: 'arithmetic-baseline',
    };
  }

  const assignedDoctor = targetBooking.assignedDoctorId
    ? doctors.find((d) => d.id === targetBooking.assignedDoctorId)
    : undefined;

  const avgConsultMinutes =
    assignedDoctor?.avgConsultMinutes ?? DEPARTMENT_FALLBACK_MINUTES[targetBooking.department];

  if (targetBooking.status === 'Scheduled' || targetBooking.status === 'Verified') {
    return {
      estimatedMinutes: 0,
      patientsAhead: 0,
      avgConsultMinutes: 0,
      basisLabel: 'Awaiting check-in on visit date',
      formulaText: 'Wait estimate begins after front-desk check-in',
      confidenceNote: 'Live queue wait time begins once reception checks you in on your appointment date.',
      isDemoEstimate: true,
      modelType: 'arithmetic-baseline',
    };
  }

  if (targetBooking.status === 'Pending Verification') {
    const deptActiveCount = allBookings.filter(
      (b) =>
        !b.isHistorical &&
        b.department === targetBooking.department &&
        (b.status === 'Waiting' || b.status === 'Called' || b.status === 'In Consultation')
    ).length;

    const estimatedMinutes = Math.max(avgConsultMinutes, deptActiveCount * avgConsultMinutes);
    return {
      estimatedMinutes,
      patientsAhead: deptActiveCount,
      avgConsultMinutes,
      basisLabel: 'Pending reception verification',
      formulaText: `${deptActiveCount} active in ${targetBooking.department} × ${avgConsultMinutes} min assumed avg`,
      confidenceNote:
        'Demo arithmetic estimate only (not AI/ML). Actual wait starts once reception verifies and assigns a doctor.',
      isDemoEstimate: true,
      modelType: 'arithmetic-baseline',
    };
  }

  const patientsAhead = getActiveQueueAheadCount(targetBooking, allBookings);
  const estimatedMinutes = patientsAhead * avgConsultMinutes;

  return {
    estimatedMinutes,
    patientsAhead,
    avgConsultMinutes,
    basisLabel: assignedDoctor ? `Queue for ${assignedDoctor.name}` : `Queue for ${targetBooking.department}`,
    formulaText:
      patientsAhead === 0
        ? `0 patients ahead (${avgConsultMinutes} min assumed avg)`
        : `${patientsAhead} ${patientsAhead === 1 ? 'patient' : 'patients'} ahead × ${avgConsultMinutes} min assumed avg`,
    confidenceNote:
      'Simple arithmetic demo estimate — not a real AI/ML prediction. Production ML predictions require a trained model and validated clinic data.',
    isDemoEstimate: true,
    modelType: 'arithmetic-baseline',
  };
}

export function formatWaitDuration(minutes: number): string {
  if (minutes <= 0) return 'Next up / 0 min';
  if (minutes < 60) return `~${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `~${hrs} hr` : `~${hrs} hr ${rem} min`;
}
