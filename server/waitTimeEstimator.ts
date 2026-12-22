import type {
  AppointmentRecord,
  Department,
  DoctorRecord,
  WaitTimeEstimate,
} from './types.ts';

/**
 * Isolated Wait-Time Prediction Module (Server-Side)
 * --------------------------------------------------
 * Uses a deterministic arithmetic baseline:
 *   estimatedWait = patientsAhead * assumedAvgConsultMinutes
 *
 * Replace `estimateWaitTime` with a call to process.env.ML_WAIT_PREDICTION_URL
 * once a trained & validated model is deployed.
 */

const DEPARTMENT_FALLBACK_MINUTES: Record<Department, number> = {
  'General Medicine': 10,
  Cardiology: 15,
  Pediatrics: 12,
  Orthopedics: 14,
};

const ACTIVE_QUEUE_STATUSES = new Set([
  'Verified',
  'Waiting',
  'Called',
  'In Consultation',
]);

function statusRank(status: AppointmentRecord['status']): number {
  if (status === 'In Consultation') return 0;
  if (status === 'Called') return 1;
  if (status === 'Waiting') return 2;
  return 3;
}

export function getQueueAheadCount(
  target: AppointmentRecord,
  allAppointments: AppointmentRecord[]
): number {
  if (!ACTIVE_QUEUE_STATUSES.has(target.status)) return 0;

  if (target.assignedDoctorId) {
    const sorted = allAppointments
      .filter(
        (a) =>
          !a.isHistorical &&
          a.assignedDoctorId === target.assignedDoctorId &&
          ACTIVE_QUEUE_STATUSES.has(a.status)
      )
      .sort((a, b) => {
        const diff = statusRank(a.status) - statusRank(b.status);
        if (diff !== 0) return diff;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      });

    const idx = sorted.findIndex((a) => a.id === target.id);
    return idx > 0 ? idx : 0;
  }

  const deptSorted = allAppointments
    .filter(
      (a) =>
        !a.isHistorical &&
        a.department === target.department &&
        ACTIVE_QUEUE_STATUSES.has(a.status)
    )
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const idx = deptSorted.findIndex((a) => a.id === target.id);
  return idx > 0 ? idx : 0;
}

export function estimateWaitTime(
  target: AppointmentRecord,
  allAppointments: AppointmentRecord[],
  doctors: DoctorRecord[]
): WaitTimeEstimate {
  if (
    target.status === 'In Consultation' ||
    target.status === 'Completed' ||
    target.status === 'Cancelled'
  ) {
    return {
      estimatedMinutes: 0,
      patientsAhead: 0,
      avgConsultMinutes: 0,
      basisLabel:
        target.status === 'In Consultation'
          ? 'Currently in consultation'
          : 'No active wait',
      formulaText: '0 min remaining in queue',
      confidenceNote:
        'Demo arithmetic estimate only — real ML predictions require a trained model and validated clinic data.',
      isDemoEstimate: true,
      modelType: 'arithmetic-baseline',
    };
  }

  const doctor = target.assignedDoctorId
    ? doctors.find((d) => d.id === target.assignedDoctorId)
    : undefined;
  const avgConsultMinutes =
    doctor?.avgConsultMinutes ?? DEPARTMENT_FALLBACK_MINUTES[target.department];

  if (target.status === 'Pending Verification') {
    const deptActive = allAppointments.filter(
      (a) =>
        !a.isHistorical &&
        a.department === target.department &&
        ACTIVE_QUEUE_STATUSES.has(a.status)
    ).length;

    return {
      estimatedMinutes: Math.max(avgConsultMinutes, deptActive * avgConsultMinutes),
      patientsAhead: deptActive,
      avgConsultMinutes,
      basisLabel: 'Awaiting reception verification',
      formulaText: `${deptActive} active in ${target.department} × ${avgConsultMinutes} min assumed avg`,
      confidenceNote:
        'Simple arithmetic demo estimate (not AI/ML). Actual queue position starts after reception verifies and assigns a doctor.',
      isDemoEstimate: true,
      modelType: 'arithmetic-baseline',
    };
  }

  const patientsAhead = getQueueAheadCount(target, allAppointments);
  return {
    estimatedMinutes: patientsAhead * avgConsultMinutes,
    patientsAhead,
    avgConsultMinutes,
    basisLabel: doctor ? `Queue for ${doctor.name}` : `Queue for ${target.department}`,
    formulaText:
      patientsAhead === 0
        ? `0 patients ahead (${avgConsultMinutes} min assumed avg)`
        : `${patientsAhead} ${patientsAhead === 1 ? 'patient' : 'patients'} ahead × ${avgConsultMinutes} min assumed avg`,
    confidenceNote:
      'Simple arithmetic demo estimate (not AI/ML). Production ML predictions require a trained model and validated clinic data.',
    isDemoEstimate: true,
    modelType: 'arithmetic-baseline',
  };
}
