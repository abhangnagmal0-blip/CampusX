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
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-card">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600">
            <CalendarCheck className="h-4 w-4" />
          </span>
          <div>
            <div className="text-[14px] font-bold leading-none text-slate-900">
              {data.topStats.primaryValue}
            </div>
            <div className="mt-0.5 text-[10px] font-medium text-slate-400">
              {data.topStats.primaryLabel}
            </div>
          </div>
        </div>

        <div className="h-6 w-px bg-slate-100" />

        <div className="flex items-center gap-1.5">
          <Flame className="h-5 w-5 fill-orange-500 text-orange-500" />
          <div>
            <div className="text-[14px] font-bold leading-none text-slate-900">
              {data.topStats.streakValue}
            </div>
            <div className="mt-0.5 text-[10px] font-medium text-slate-400">Streak</div>
          </div>
        </div>
      </div>

      {/* Attendance Consistency Card (Leaderboard & Badges removed) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-900">Weekly Attendance Consistency</span>
          <button
            type="button"
            onClick={() => onNavigate(primaryTarget)}
            className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-blue-600 hover:text-blue-700"
          >
            <span>View</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-6 gap-1.5">
          {data.monthlyAttendanceDays.map((d, i) => (
            <div
              key={i}
              className={`flex flex-col items-center rounded-xl py-2 text-[11px] font-bold ${
                d.status === 'present'
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : d.status === 'absent'
                    ? 'bg-rose-50 text-rose-600 ring-1 ring-rose-200'
                    : 'bg-slate-50 text-slate-400'
              }`}
            >
              <span>{d.day}</span>
              <span className="mt-1 h-1.5 w-1.5 rounded-full bg-current" />
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between rounded-xl bg-emerald-50/70 px-3 py-2 text-[11px] font-medium text-emerald-800">
          <span>Only PRESENT counts toward 75%</span>
          <span className="font-bold text-emerald-700">Safe</span>
        </div>
      </div>

      {/* Secondary Action Card */}
      <button
        type="button"
        onClick={() => onNavigate(data.secondaryCard.targetView)}
        className="flex w-full items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-card transition-all hover:border-blue-200 hover:shadow-sm"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
              {data.secondaryCard.eyebrow}
            </div>
            <div className="mt-0.5 text-[13.5px] font-bold text-slate-900">
              {data.secondaryCard.title}
            </div>
            <p className="mt-1 text-[11.5px] leading-snug text-slate-500">
              {data.secondaryCard.description}
            </p>
          </div>
        </div>
        <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
      </button>

      {/* Soft Gradient Promo Card */}
      <button
        type="button"
        onClick={() => onNavigate(data.promoCard.targetView)}
        className="promo-soft-gradient flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 text-left shadow-card transition-all hover:border-blue-200"
      >
        <div>
          <div className="inline-flex items-center gap-1 text-[12px] font-semibold text-slate-700">
            <span>{data.promoCard.title}</span>
            <ArrowRight className="h-3.5 w-3.5 text-blue-600" />
          </div>
          <div className="mt-1 text-[17px] font-extrabold text-slate-900">
            {data.promoCard.highlight}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-slate-500">
            {data.promoCard.subtext}
          </div>
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/90 text-blue-600 shadow-sm">
          <Sparkles className="h-5 w-5" />
        </span>
      </button>
    </aside>
  );
}
