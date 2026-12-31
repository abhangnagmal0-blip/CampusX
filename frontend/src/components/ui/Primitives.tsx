import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { TONE_CLASSES, type SemanticTone } from '../../theme/tokens';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const variants = {
    primary: 'bg-[#1B5E4A] text-white hover:bg-[#144738] shadow-card',
    accent: 'bg-[#C85A32] text-white hover:bg-[#A84824] shadow-card',
    secondary: 'border border-[#E7E2D8] bg-white text-[#1C1917] hover:bg-[#EAE5DC]',
    ghost: 'text-[#57534E] hover:bg-[#EAE5DC] hover:text-[#1C1917]',
    danger: 'bg-[#BE123C] text-white hover:bg-[#9F1239] shadow-card',
  }[variant];

  const sizes = {
    sm: 'min-h-[36px] px-3 py-1.5 text-xs',
    md: 'min-h-[44px] sm:min-h-[40px] px-4 py-2 text-sm',
  }[size];

  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${variants} ${sizes} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: SemanticTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border border-[#E7E2D8] bg-white shadow-card ${className}`}>
      {children}
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-[#F2EFE9] ${className}`} />;
}

export function Drawer({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-[#1C1917]/40 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[#E7E2D8] bg-[#FAF8F5] shadow-float">
        <div className="flex items-start justify-between gap-4 border-b border-[#E7E2D8] bg-white px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1C1917]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#57534E]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E7E2D8] bg-white text-[#57534E] hover:bg-[#EAE5DC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </aside>
    </div>
  );
}
