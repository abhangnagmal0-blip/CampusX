import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import type { NavSectionConfig } from '../../data/stage3MockData';

export function CommandPalette({
  open,
  onClose,
  sections,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  sections: NavSectionConfig[];
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const items = useMemo(() => {
    const all = sections.flatMap((s) =>
      s.items.map((item) => ({ ...item, section: s.title || s.id })),
    );
    const q = query.trim().toLowerCase();
    return q
      ? all.filter(
          (i) =>
            i.label.toLowerCase().includes(q) || i.section.toLowerCase().includes(q),
        )
      : all;
  }, [sections, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#1C1917]/40 px-4 pt-20 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[#E7E2D8] bg-white shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[#E7E2D8] px-4 py-3">
          <Search className="h-4 w-4 text-[#78716C]" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to attendance, marks, approvals, users..."
            className="flex-1 bg-transparent text-sm text-[#1C1917] placeholder:text-[#78716C] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded p-1 text-[#78716C] hover:bg-[#EAE5DC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-72 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-[#78716C]">
              No matching workspace views.
            </div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelect(item.id);
                  onClose();
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm hover:bg-[#E6F2EE]"
              >
                <div>
                  <span className="font-semibold text-[#1C1917]">{item.label}</span>
                  <span className="ml-2 text-xs text-[#78716C]">{item.section}</span>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-[#1B5E4A]" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
