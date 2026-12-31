import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, RotateCcw, X } from 'lucide-react';
import { TONE_CLASSES, type SemanticTone } from '../../theme/tokens';

export function InlineAlert({
  tone = 'info',
  children,
  action,
}: {
  tone?: SemanticTone;
  children: ReactNode;
  action?: ReactNode;
}) {
  const Icon =
    tone === 'success' ? CheckCircle2 : tone === 'danger' || tone === 'warning' ? AlertTriangle : Info;
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${TONE_CLASSES[tone]}`}>
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 shrink-0" />
        <span>{children}</span>
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E7E2D8] bg-[#FAF8F5] px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F2EFE9] text-[#57534E]">
        {icon}
      </div>
      <h3 className="mt-3 font-display text-sm font-bold text-[#1C1917]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-[#57534E]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function UndoToast({
  message,
  onUndo,
  onDismiss,
}: {
  message: string | null;
  onUndo?: () => void;
  onDismiss: () => void;
}) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-[#1C1917]/15 bg-[#1C1917] px-4 py-3 text-xs font-medium text-[#FAF8F5] shadow-float md:bottom-6"
    >
      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADE80]" />
      <span>{message}</span>
      {onUndo && (
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex items-center gap-1 rounded-md bg-[#E6F2EE] px-2.5 py-1 text-[11px] font-bold text-[#1B5E4A] hover:bg-white"
        >
          <RotateCcw className="h-3 w-3" />
          Undo
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="rounded p-1 text-[#D6D0C4] hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
