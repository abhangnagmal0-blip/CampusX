import {
  AlertTriangle,
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { Role } from '../types/auth';

interface KpiItem {
  id: string;
  label: string;
  value: string;
  sub: string;
  tone: 'emerald' | 'terracotta' | 'ochre' | 'amber';
  targetView: string;
  icon: 'attendance' | 'marks' | 'tasks' | 'term' | 'users' | 'alerts' | 'approvals';
}

const ROLE_KPIS: Record<Role, KpiItem[]> = {
  STUDENT: [
    {
      id: 'att',
      label: 'Overall Attendance',
      value: '84.8%',
      sub: 'Safe Zone (Min 75%)',
      tone: 'emerald',
      targetView: 'attendance',
      icon: 'attendance',
    },
    {
      id: 'cie',
      label: 'CIE Average',
      value: '18.2 / 20',
      sub: 'Across 4 subjects',
      tone: 'terracotta',
      targetView: 'marks',
      icon: 'marks',
    },
    {
      id: 'due',
      label: 'Pending Tasks',
      value: '2 Due',
      sub: 'DBMS Lab due tomorrow',
      tone: 'amber',
      targetView: 'assignments',
      icon: 'tasks',
    },
    {
      id: 'term',
      label: 'Current Term',
      value: 'Sem 2 • Div A',
      sub: 'Even Term 2026-27',
      tone: 'ochre',
      targetView: 'timetable',
      icon: 'term',
    },
  ],
  TEACHER: [
    {
      id: 'classes',
      label: 'Lectures Today',
      value: '3 Classes',
      sub: 'Next: DBMS (CS-201)',
      tone: 'terracotta',
      targetView: 'rollcall',
      icon: 'term',
    },
    {
      id: 'marked',
      label: 'Roll Call Status',
      value: '2 / 3 Done',
      sub: 'Sub-minute absentee tap',
      tone: 'emerald',
      targetView: 'rollcall',
      icon: 'attendance',
    },
    {
      id: 'risk',
      label: 'At-Risk (<75%)',
      value: '3 Students',
      sub: 'Needs attendance alert',
      tone: 'amber',
      targetView: 'atrisk',
      icon: 'alerts',
    },
    {
      id: 'grade',
      label: 'CIE Grading',
      value: '58 / 62',
      sub: '4 marks pending entry',
      tone: 'ochre',
      targetView: 'marks',
      icon: 'marks',
    },
  ],
  HOD: [
    {
      id: 'dept-att',
      label: 'Dept Attendance',
      value: '83.4%',
      sub: 'BCA • All divisions',
      tone: 'emerald',
      targetView: 'attendance',
      icon: 'attendance',
    },
    {
      id: 'approvals',
      label: 'Pending Approvals',
      value: '2 Requests',
      sub: 'Locked record edits',
      tone: 'amber',
      targetView: 'approvals',
      icon: 'approvals',
    },
    {
      id: 'locks',
      label: 'CIE Lock Status',
      value: '4 / 6 Locked',
      sub: 'Sem 2 internal sets',
      tone: 'terracotta',
      targetView: 'marks',
      icon: 'marks',
    },
    {
      id: 'watchlist',
      label: 'At-Risk Watchlist',
      value: '14 Students',
      sub: 'Below 75% threshold',
      tone: 'ochre',
      targetView: 'atrisk',
      icon: 'alerts',
    },
  ],
  ADMIN: [
    {
      id: 'users',
      label: 'Active Members',
      value: '642',
      sub: 'Students, Faculty & HODs',
      tone: 'terracotta',
      targetView: 'users',
      icon: 'users',
    },
    {
      id: 'divisions',
      label: 'Active Divisions',
      value: '12 Sections',
      sub: 'BCA Sem 2, 4, 6',
      tone: 'ochre',
      targetView: 'timetable',
      icon: 'term',
    },
    {
      id: 'notices',
      label: 'Published Notices',
      value: '8 Active',
      sub: 'College & dept circulars',
      tone: 'amber',
      targetView: 'events',
      icon: 'tasks',
    },
    {
      id: 'health',
      label: 'System Health',
      value: 'Ready',
      sub: 'API & RBAC verification',
      tone: 'emerald',
      targetView: 'system',
      icon: 'approvals',
    },
  ],
};

const TONE_CLASSES: Record<KpiItem['tone'], { bg: string; text: string; ring: string }> = {
  emerald: { bg: 'bg-[#E6F2EE]', text: 'text-[#1B5E4A]', ring: 'ring-[#1B5E4A]/15' },
  terracotta: { bg: 'bg-[#FAEDE8]', text: 'text-[#C85A32]', ring: 'ring-[#C85A32]/15' },
  ochre: { bg: 'bg-[#F5EFE0]', text: 'text-[#7A6329]', ring: 'ring-[#7A6329]/15' },
  amber: { bg: 'bg-[#FEF3C7]', text: 'text-[#B45309]', ring: 'ring-[#B45309]/15' },
};

function renderIcon(icon: KpiItem['icon'], className: string) {
  switch (icon) {
    case 'attendance':
      return <CalendarCheck className={className} />;
    case 'marks':
      return <Award className={className} />;
    case 'tasks':
      return <ClipboardList className={className} />;
    case 'term':
      return <BookOpen className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'alerts':
      return <AlertTriangle className={className} />;
    case 'approvals':
      return <ShieldCheck className={className} />;
    default:
      return <CheckCircle2 className={className} />;
  }
}

interface KpiStripProps {
  role: Role;
  onNavigate: (viewId: string) => void;
}

export function KpiStrip({ role, onNavigate }: KpiStripProps) {
  const items = ROLE_KPIS[role];

  return (
    <section aria-label="Quick Academic Summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => {
        const tone = TONE_CLASSES[item.tone];
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.targetView)}
            className="group flex flex-col justify-between rounded-xl border border-[#E7E2D8] bg-white p-4 text-left shadow-card transition-colors hover:bg-[#FAF8F5]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-[#57534E]">{item.label}</span>
              <span className={`flex h-7 w-7 items-center justify-center rounded-lg ring-1 ${tone.bg} ${tone.text} ${tone.ring}`}>
                {renderIcon(item.icon, 'h-3.5 w-3.5')}
              </span>
            </div>
            <div className="mt-2 font-mono text-[20px] font-bold tabular-nums tracking-tight text-[#1C1917]">
              {item.value}
            </div>
            <div className="mt-1 truncate text-[11px] font-medium text-[#78716C] group-hover:text-[#57534E]">
              {item.sub}
            </div>
          </button>
        );
      })}
    </section>
  );
}
