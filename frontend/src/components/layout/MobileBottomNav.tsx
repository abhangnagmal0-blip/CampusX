import { Home, Menu } from 'lucide-react';
import type { NavSectionConfig } from '../../data/stage3MockData';

export function MobileBottomNav({
  sections,
  activeNav,
  onSelectNav,
  onOpenMore,
}: {
  sections: NavSectionConfig[];
  activeNav: string;
  onSelectNav: (id: string) => void;
  onOpenMore: () => void;
}) {
  const flat = sections.flatMap((s) => s.items);
  const topItems = flat.slice(0, 4);

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#E7E2D8] bg-white/95 px-1 py-1 backdrop-blur md:hidden"
    >
      {topItems.map((item) => {
        const active = activeNav === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectNav(item.id)}
            className={`flex min-h-[44px] flex-col items-center justify-center rounded-lg px-1 text-[10px] font-semibold ${
              active ? 'bg-[#E6F2EE] text-[#1B5E4A]' : 'text-[#57534E]'
            }`}
          >
            <Home className="mb-0.5 h-4 w-4" />
            <span className="truncate max-w-[64px]">{item.label}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onOpenMore}
        className="flex min-h-[44px] flex-col items-center justify-center rounded-lg px-1 text-[10px] font-semibold text-[#57534E]"
      >
        <Menu className="mb-0.5 h-4 w-4" />
        <span>More</span>
      </button>
    </nav>
  );
}
