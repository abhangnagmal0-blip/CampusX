import {
  ArrowRight,
  CalendarCheck,
  ExternalLink,
  Flame,
  Sparkles,
} from 'lucide-react';
import type { RoleDashboardData } from '../data/stage3MockData';
import type { Role } from '../types/auth';

interface RightRailProps {
  data: RoleDashboardData;
  role: Role;
  onNavigate: (viewId: string) => void;
}

export function RightRail({ data, role, onNavigate }: RightRailProps) {
  const primaryTarget =
    role === 'TEACHER'
      ? 'rollcall'
      : role === 'HOD'
        ? 'approvals'
        : role === 'ADMIN'
          ? 'system'
          : 'attendance';

  return (
    <aside className="w-full shrink-0 space-y-4 xl:w-[310px]">
      {/* Top 2-metric summary pill (Primary stat + Streak) */}
      <div className="flex items-center justify-between rounded-xl border border-[#E7E2D8] bg-white px-4 py-3 shadow-card">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E6F2EE] text-[#1B5E4A]">
            <CalendarCheck className="h-4 w-4" />
          </span>
          <div>
            <div className="font-mono text-[14px] font-bold tabular-nums leading-none text-[#1C1917]">
              {data.topStats.primaryValue}
            </div>
            <div className="mt-0.5 text-[10px] font-medium text-[#78716C]">
              {data.topStats.primaryLabel}
            </div>
          </div>
        </div>

        <div className="h-6 w-px bg-[#E7E2D8]" />

        <div className="flex items-center gap-1.5">
          <Flame className="h-5 w-5 fill-[#C85A32] text-[#C85A32]" />
          <div>
            <div className="font-mono text-[14px] font-bold tabular-nums leading-none text-[#1C1917]">
              {data.topStats.streakValue}
            </div>
            <div className="mt-0.5 text-[10px] font-medium text-[#78716C]">Streak</div>
          </div>
        </div>
      </div>

      {/* Attendance Consistency Card */}
      <div className="rounded-xl border border-[#E7E2D8] bg-white p-4 shadow-card">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#1C1917]">Weekly Attendance Consistency</span>
          <button
            type="button"
            onClick={() => onNavigate(primaryTarget)}
            className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#1B5E4A] hover:text-[#144738]"
          >
            <span>View</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-6 gap-1.5">
          {data.monthlyAttendanceDays.map((d, i) => (
            <div
              key={i}
              className={`flex flex-col items-center rounded-lg py-2 text-[11px] font-bold ${
                d.status === 'present'
                  ? 'bg-[#DCFCE7] text-[#15803D] ring-1 ring-[#15803D]/20'
                  : d.status === 'absent'
                    ? 'bg-[#FFE4E6] text-[#BE123C] ring-1 ring-[#BE123C]/20'
                    : 'bg-[#F2EFE9] text-[#78716C]'
              }`}
            >
              <span>{d.day}</span>
              <span className="mt-1 h-1.5 w-1.5 rounded-full bg-current" />
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between rounded-lg bg-[#E6F2EE] px-3 py-2 text-[11px] font-medium text-[#1B5E4A]">
          <span>Only PRESENT counts toward 75%</span>
          <span className="font-bold text-[#15803D]">Safe</span>
        </div>
      </div>

      {/* Secondary Action Card */}
      <button
        type="button"
        onClick={() => onNavigate(data.secondaryCard.targetView)}
        className="flex w-full items-start justify-between gap-3 rounded-xl border border-[#E7E2D8] bg-white p-4 text-left shadow-card transition-colors hover:bg-[#FAF8F5]"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FAEDE8] text-[#C85A32]">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#C85A32]">
              {data.secondaryCard.eyebrow}
            </div>
            <div className="mt-0.5 text-[13.5px] font-bold text-[#1C1917]">
              {data.secondaryCard.title}
            </div>
            <p className="mt-1 text-[11.5px] leading-snug text-[#57534E]">
              {data.secondaryCard.description}
            </p>
          </div>
        </div>
        <ExternalLink className="h-4 w-4 shrink-0 text-[#78716C]" />
      </button>

      {/* Soft Gradient Promo Card */}
      <button
        type="button"
        onClick={() => onNavigate(data.promoCard.targetView)}
        className="promo-warm-gradient flex w-full items-center justify-between gap-3 rounded-xl border border-[#E7E2D8] p-4 text-left shadow-card transition-colors hover:border-[#1B5E4A]/30"
      >
        <div>
          <div className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#57534E]">
            <span>{data.promoCard.title}</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#1B5E4A]" />
          </div>
          <div className="mt-1 text-[17px] font-extrabold text-[#1C1917]">
            {data.promoCard.highlight}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-[#57534E]">
            {data.promoCard.subtext}
          </div>
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-[#1B5E4A] shadow-card">
          <Sparkles className="h-5 w-5" />
        </span>
      </button>
    </aside>
  );
}
