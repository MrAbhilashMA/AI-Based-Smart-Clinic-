import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type { ApiAppointment, ApiPrescription } from '../../services/apiClient';
import { formatDateShort } from '../../services/clinicStorage';

interface PrescriptionPrintViewProps {
  booking: ApiAppointment | null;
  prescription: ApiPrescription | null;
  onClose: () => void;
}

export function PrescriptionPrintView({
  booking,
  prescription,
  onClose,
}: PrescriptionPrintViewProps) {
  const isOpen = Boolean(booking && prescription);

  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('rx-preview-open');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('rx-preview-open');
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  if (!booking || !prescription) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#091324]/50 backdrop-blur-[1px] overflow-y-auto print:static print:block print:p-0 print:bg-white print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label="Prescription Preview"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-xl border border-[#E2E8F0] shadow-xl overflow-hidden my-auto print-only-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] no-print">
          <div>
            <h3 className="text-base font-semibold text-[#0F1F38]">Demo Prescription Preview</h3>
            <p className="text-xs text-[#52637A]">
              Fictional demonstration record — not real medical advice
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Print Prescription</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close prescription preview"
              className="p-2 rounded-lg text-[#52637A] hover:text-[#0F1F38] hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-8 print:p-2">
          <div className="flex items-start justify-between gap-6 pb-6 border-b border-[#CBD5E1]">
            <div>
              <p className="text-xl font-bold font-display text-[#0F1F38] tracking-tight">
                Smart Clinic
              </p>
              <p className="text-xs text-[#52637A] mt-1">Outpatient Care Portal · Demo Facility</p>
              <p className="text-xs text-amber-800 font-medium mt-1.5">
                FICTIONAL DEMONSTRATION RECORD — NOT FOR CLINICAL USE
              </p>
            </div>
            <div className="text-right text-sm">
              <p className="font-semibold text-[#0F1F38]">{prescription.doctorName}</p>
              <p className="text-xs text-[#52637A] mt-0.5">{booking.department}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-b border-[#E2E8F0] text-sm">
            <div>
              <p className="text-xs text-[#52637A]">Patient Name</p>
              <p className="font-medium text-[#0F1F38] mt-0.5">{booking.patientName}</p>
            </div>
            <div>
              <p className="text-xs text-[#52637A]">Phone</p>
              <p className="font-mono text-[#0F1F38] tabular-nums mt-0.5">{booking.phone}</p>
            </div>
            <div>
              <p className="text-xs text-[#52637A]">Token</p>
              <p className="font-mono font-semibold text-[#0D7A75] tabular-nums mt-0.5">
                {booking.tokenNumber}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#52637A]">Date</p>
              <p className="text-[#0F1F38] tabular-nums mt-0.5">
                {formatDateShort(prescription.recordedAt)}
              </p>
            </div>
          </div>

          <div className="py-5 space-y-5 print-avoid-break">
            <div>
              <p className="text-xs font-medium text-[#52637A]">Diagnosis / Assessment (Demo)</p>
              <p className="text-sm font-medium text-[#0F1F38] mt-1">{prescription.diagnosis}</p>
              {prescription.notes && (
                <p className="text-sm text-[#52637A] mt-1 leading-relaxed">{prescription.notes}</p>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-[#52637A] mb-2">Rx — Prescribed Demo Items</p>
              <div className="border border-[#E2E8F0] rounded-lg overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs text-[#52637A]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Medicine</th>
                      <th className="py-2.5 px-3 font-medium">Dosage</th>
                      <th className="py-2.5 px-3 font-medium">Frequency</th>
                      <th className="py-2.5 px-3 font-medium text-right">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {prescription.medicines.map((med) => (
                      <tr key={med.id}>
                        <td className="py-2.5 px-3 font-medium text-[#0F1F38]">{med.name}</td>
                        <td className="py-2.5 px-3 text-[#293E5C]">{med.dosage}</td>
                        <td className="py-2.5 px-3 text-[#293E5C]">{med.frequency}</td>
                        <td className="py-2.5 px-3 text-[#293E5C] text-right tabular-nums">
                          {med.duration}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {prescription.instructions && (
              <div>
                <p className="text-xs font-medium text-[#52637A]">Instructions</p>
                <p className="text-sm text-[#293E5C] mt-1 leading-relaxed">
                  {prescription.instructions}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-end justify-between gap-4 pt-6 border-t border-[#E2E8F0]">
              <div className="text-sm">
                <p className="text-xs text-[#52637A]">Suggested Follow-up Date</p>
                <p className="font-medium text-[#0F1F38] tabular-nums mt-0.5">
                  {prescription.followUpDate || 'As advised'}
                </p>
              </div>
              <div className="text-right">
                <div className="w-40 border-b border-[#0F1F38] mb-1.5 ml-auto" />
                <p className="text-xs font-medium text-[#0F1F38]">{prescription.doctorName}</p>
                <p className="text-xs text-[#52637A]">Digital Demo Preview</p>
              </div>
            </div>
          </div>

          <p className="mt-6 pt-4 border-t border-dashed border-[#CBD5E1] text-xs text-[#52637A]">
            Disclaimer: This prescription is generated strictly from fictional demo data for
            prototype evaluation and does not constitute real medical advice or treatment.
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}
