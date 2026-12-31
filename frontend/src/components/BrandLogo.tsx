export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex select-none items-center gap-2.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1B5E4A] text-[#FAF8F5] shadow-card">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M4 17L10 6l4 7 6-9" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="20" cy="4" r="1.5" fill="#C85A32" stroke="none" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#78716C]">
            Student OS
          </div>
          <div className="font-display text-[16px] font-extrabold tracking-tight text-[#1C1917]">
            CAMPUS<span className="text-[#1B5E4A]">X</span>
          </div>
        </div>
      )}
    </div>
  );
}
