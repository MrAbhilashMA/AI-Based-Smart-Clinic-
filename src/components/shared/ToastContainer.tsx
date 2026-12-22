import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useAuth();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] no-print pointer-events-none"
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((toast) => {
        const styles =
          toast.type === 'success'
            ? {
                border: 'border-emerald-200',
                icon: <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />,
              }
            : toast.type === 'warning'
            ? {
                border: 'border-amber-200',
                icon: <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />,
              }
            : toast.type === 'error'
            ? {
                border: 'border-red-200',
                icon: <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />,
              }
            : {
                border: 'border-[#CBD5E1]',
                icon: <Info className="w-4 h-4 text-[#1D63B8] shrink-0 mt-0.5" />,
              };

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto bg-white border ${styles.border} rounded-xl shadow-lg px-4 py-3 flex items-start gap-3 animate-subtle-enter`}
          >
            {styles.icon}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#0F1F38]">{toast.title}</p>
              {toast.message && (
                <p className="text-xs text-[#52637A] mt-0.5 leading-relaxed">{toast.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-md text-[#52637A] hover:text-[#0F1F38] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
