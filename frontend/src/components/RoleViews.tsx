import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  Lock,
  Search,
  Send,
  ShieldCheck,
  Unlock,
  Upload,
  Users,
} from 'lucide-react';
import * as api from '../lib/api';
import { ApiError } from '../lib/api';
import { AdminOnboardingPanel } from './AdminOnboardingPanel';
import type { Role } from '../types/auth';

interface RoleViewsProps {
  viewId: string;
  role: Role;
  mode: 'authenticated' | 'preview' | 'guest';
  onBackHome: () => void;
}

export function RoleViews({ viewId, role, mode, onBackHome }: RoleViewsProps) {
  // Teacher 1-click roll call state
  const [rollSearch, setRollSearch] = useState('');
  const [rollCallRoster, setRollCallRoster] = useState([
    { roll: '01', name: 'Abhang Kulkarni', pct: 86, present: true },
    { roll: '02', name: 'Aditi Sharma', pct: 91, present: true },
    { roll: '03', name: 'Amit Verma', pct: 68, present: false },
    { roll: '04', name: 'Ananya Iyer', pct: 95, present: true },
    { roll: '05', name: 'Devansh Joshi', pct: 82, present: true },
    { roll: '06', name: 'Harsh Mehta', pct: 71, present: false },
  ]);
  const [rollSaved, setRollSaved] = useState(false);

  // Teacher CIE marks grid state
  const [cieLocked, setCieLocked] = useState(false);
  const [cieMarks, setCieMarks] = useState([
    { roll: '01', name: 'Abhang Kulkarni', score: '18', max: 20 },
    { roll: '02', name: 'Aditi Sharma', score: '19', max: 20 },
    { roll: '03', name: 'Amit Verma', score: '14', max: 20 },
    { roll: '04', name: 'Ananya Iyer', score: '20', max: 20 },
    { roll: '05', name: 'Devansh Joshi', score: '16', max: 20 },
  ]);
  const [marksSavedMsg, setMarksSavedMsg] = useState<string | null>(null);

  // Student assignments state
  const [assignments, setAssignments] = useState([
    {
      id: 'a1',
      subject: 'DBMS (CS-201)',
      title: 'ER Diagram & Normalization Lab',
      due: 'Tomorrow, 11:59 PM',
      urgent: true,
      status: 'PENDING' as 'PENDING' | 'SUBMITTED',
      submittedAt: null as string | null,
    },
    {
      id: 'a2',
      subject: 'Operating Systems (CS-202)',
      title: 'CPU Scheduling Simulator',
      due: 'Nov 25, 2026',
      urgent: false,
      status: 'PENDING' as 'PENDING' | 'SUBMITTED',
      submittedAt: null as string | null,
    },
    {
      id: 'a3',
      subject: 'Data Structures (CS-203)',
      title: 'Binary Search Tree Lab',
      due: 'Nov 12, 2026',
      urgent: false,
      status: 'SUBMITTED' as 'PENDING' | 'SUBMITTED',
      submittedAt: 'Nov 11, 2026 • 4:18 PM',
    },
  ]);

  // Events & Notices filter
  const [noticeFilter, setNoticeFilter] = useState<'ALL' | 'URGENT' | 'EVENT' | 'NOTICE'>('ALL');

  // HOD Correction Approvals state (live when authenticated, mock in preview mode)
  const [approvals, setApprovals] = useState([
    {
      id: 'c1',
      title: 'CIE-1 Marks Edit: Amit Verma (#03)',
      requester: 'Prof. Ananya Sharma • CS-201',
      change: '14 / 20 -> 16 / 20',
      reason: 'Medical re-evaluation verified',
      status: 'PENDING' as 'PENDING' | 'APPROVED' | 'REJECTED',
    },
    {
      id: 'c2',
      title: 'Attendance Override: Div B Session #24',
      requester: 'Prof. R. Joshi • CS-202',
      change: 'ABSENT -> PRESENT (1 student)',
      reason: 'Official hackathon duty leave',
      status: 'PENDING' as 'PENDING' | 'APPROVED' | 'REJECTED',
    },
  ]);
  const [liveAuditLogs, setLiveAuditLogs] = useState<api.AuditLogItem[]>([]);
  const [liveSyncMsg, setLiveSyncMsg] = useState<string | null>(null);

  // Teacher / Student correction query
  const [queryText, setQueryText] = useState('');
  const [queryEntityType, setQueryEntityType] = useState<'ATTENDANCE_SESSION' | 'MARK'>('MARK');
  const [querySent, setQuerySent] = useState(false);

  useEffect(() => {
    if (mode !== 'authenticated' || viewId !== 'approvals') return;
    if (role !== 'HOD' && role !== 'ADMIN') return;
    let active = true;
    (async () => {
      try {
        const [corr, logs] = await Promise.all([api.listCorrections(), api.listAuditLogs(8)]);
        if (!active) return;
        setApprovals(
          corr.items.map((c) => ({
            id: c.id,
            title: `${c.entity_type} (${c.entity_id.slice(0, 8)})`,
            requester: c.requested_by_name ?? 'Faculty',
            change: JSON.stringify(c.proposed_data),
            reason: c.reason,
            status: c.status,
          })),
        );
        setLiveAuditLogs(logs.items);
        setLiveSyncMsg('Connected to PostgreSQL');
      } catch (err) {
        if (!active) return;
        setLiveSyncMsg(err instanceof ApiError ? err.message : 'Could not load live approvals');
      }
    })();
    return () => {
      active = false;
    };
  }, [mode, role, viewId]);

  const handleDecision = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    if (mode === 'authenticated' && (role === 'HOD' || role === 'ADMIN')) {
      try {
        await api.decideCorrection(id, decision);
        setApprovals((prev) => prev.map((a) => (a.id === id ? { ...a, status: decision } : a)));
        const logs = await api.listAuditLogs(8);
        setLiveAuditLogs(logs.items);
        setLiveSyncMsg(`Saved ${decision} to DB & audit_logs`);
      } catch (err) {
        setLiveSyncMsg(err instanceof ApiError ? err.message : 'Failed to save decision');
      }
      return;
    }
    setApprovals((prev) => prev.map((a) => (a.id === id ? { ...a, status: decision } : a)));
  };

  const handleSubmitQuery = async () => {
    const trimmed = queryText.trim();
    if (!trimmed) return;
    if (mode === 'authenticated' && (role === 'TEACHER' || role === 'HOD' || role === 'ADMIN')) {
      try {
        await api.createCorrection({
          entityType: queryEntityType,
          entityId: '00000000-0000-0000-0000-000000000001',
          proposedData: { note: trimmed },
          reason: trimmed.length >= 5 ? trimmed : `${trimmed} (correction)`,
        });
        setQuerySent(true);
        setQueryText('');
        setLiveSyncMsg('Saved to correction_requests & audit_logs');
      } catch (err) {
        setLiveSyncMsg(err instanceof ApiError ? err.message : 'Failed to submit request');
      }
      return;
    }
    setQuerySent(true);
    setQueryText('');
  };

  // Admin user directory filter
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | 'STUDENT' | 'TEACHER' | 'HOD'>('ALL');

  // Admin Live API & RBAC Health Check
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [pingLoading, setPingLoading] = useState(false);

  const runAdminPing = async () => {
    setPingLoading(true);
    setPingResult(null);
    try {
      const h = await api.checkHealth();
      if (mode === 'authenticated' && role === 'ADMIN') {
        const p = await api.adminPing();
        setPingResult(`GET /api/health -> ${h.status} | GET /api/v1/admin/ping -> ok: ${p.ok}`);
      } else {
        setPingResult(
          `GET /api/health -> ${h.status} (Sign in as ADMIN to verify protected RBAC endpoint)`,
        );
      }
    } catch (err) {
      setPingResult(
        err instanceof ApiError
          ? `API Error (${err.status}): ${err.message}`
          : 'Backend API (:4000) is not running.',
      );
    } finally {
      setPingLoading(false);
    }
  };

  const filteredRoster = rollCallRoster.filter(
    (s) =>
      s.name.toLowerCase().includes(rollSearch.toLowerCase()) ||
      s.roll.includes(rollSearch.trim()),
  );

  const noticesList = [
    {
      id: 'n1',
      kind: 'URGENT' as const,
      title: 'CIE Test-2 Timetable Published',
      meta: 'Exam Cell • College-wide • Today',
      body: 'Internal assessment exams begin Dec 22. Check your division seating plan.',
    },
    {
      id: 'n2',
      kind: 'EVENT' as const,
      title: 'Campus Tech Hackathon 2026',
      meta: 'Computer Applications • Auditorium • Nov 28',
      body: 'Team size 2-4 students. Registration closes 2 days before the event.',
    },
    {
      id: 'n3',
      kind: 'NOTICE' as const,
      title: '75% Attendance Cut-off Reminder',
      meta: 'HOD Office • BCA Sem 2, 4, 6',
      body: 'Only PRESENT sessions count toward the 75% minimum institutional rule.',
    },
  ].filter((n) => noticeFilter === 'ALL' || n.kind === noticeFilter);

  const directoryUsers = [
    { name: 'Rahul Verma', email: 'rahul.verma@campusx.edu', role: 'STUDENT' as const, detail: 'BCA Sem 2 • Div A (#24)' },
    { name: 'Prof. Ananya Sharma', email: 'ananya.sharma@campusx.edu', role: 'TEACHER' as const, detail: 'Computer Applications • DBMS' },
    { name: 'Dr. R. K. Deshmukh', email: 'hod.ca@campusx.edu', role: 'HOD' as const, detail: 'Head of Computer Applications' },
    { name: 'Aditi Sharma', email: 'aditi.sharma@campusx.edu', role: 'STUDENT' as const, detail: 'BCA Sem 2 • Div A (#02)' },
  ].filter((u) => userRoleFilter === 'ALL' || u.role === userRoleFilter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E2D8] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#FAF8F5]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Home
        </button>
        <span className="rounded-full border border-[#E7E2D8] bg-white px-3 py-1 text-[11px] font-semibold text-[#57534E]">
          {role} Workspace
        </span>
      </div>

      {/* Attendance View */}
      {viewId === 'attendance' && (
        <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
          <div className="schedule-pastel-header border-b border-[#E7E2D8] px-6 py-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
              INSTITUTION RULE • 75% MINIMUM ATTENDANCE
            </div>
            <h3 className="mt-1 text-lg font-bold text-[#1C1917]">
              Subject-Wise Attendance Breakdown
            </h3>
          </div>
          <div className="divide-y divide-[#E7E2D8] px-6">
            {[
              { code: 'CS-201', name: 'Database Management Systems', pct: 88, attended: 22, total: 25 },
              { code: 'CS-202', name: 'Operating Systems', pct: 84, attended: 21, total: 25 },
              { code: 'CS-203', name: 'Data Structures & Algorithms', pct: 92, attended: 23, total: 25 },
              { code: 'MN-201', name: 'Minor: Full-Stack Web Engineering', pct: 74, attended: 17, total: 23 },
            ].map((s) => (
              <div key={s.code} className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div>
                  <div className="text-xs font-bold text-[#78716C]">{s.code}</div>
                  <div className="text-sm font-bold text-[#1C1917]">{s.name}</div>
                  <div className="text-xs text-[#57534E]">
                    {s.attended} / {s.total} lectures marked PRESENT
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-32 overflow-hidden rounded-full bg-[#F2EFE9]">
                    <div
                      className={`h-2 rounded-full ${
                        s.pct >= 75 ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${s.pct}%` }}
                    />
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                      s.pct >= 75
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {s.pct}% {s.pct < 75 ? '• Low' : '• Safe'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Teacher 1-Click Roll Call */}
      {viewId === 'rollcall' && (
        <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
          <div className="schedule-pastel-header flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E2D8] px-6 py-5">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                SUB-MINUTE ROLL CALL • BCA SEM 2 DIV A
              </div>
              <h3 className="mt-1 text-lg font-bold text-[#1C1917]">
                DBMS (CS-201) — Tap Only Absentees
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78716C]" />
                <input
                  type="text"
                  value={rollSearch}
                  onChange={(e) => setRollSearch(e.target.value)}
                  placeholder="Filter roll or name..."
                  className="h-8 rounded-xl border border-[#E7E2D8] bg-white pl-8 pr-3 text-xs text-[#1C1917] focus:border-[#1B5E4A] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setRollCallRoster((r) => r.map((s) => ({ ...s, present: true })));
                  setRollSaved(false);
                }}
                className="rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-emerald-700 shadow-sm ring-1 ring-emerald-200 hover:bg-emerald-50"
              >
                Mark All Present
              </button>
            </div>
          </div>
          <div className="divide-y divide-[#E7E2D8] px-6">
            {filteredRoster.map((st) => (
              <div key={st.roll} className="flex items-center justify-between py-3.5">
                <div>
                  <div className="text-sm font-semibold text-[#1C1917]">
                    Roll #{st.roll} • {st.name}
                  </div>
                  <div className="text-xs text-[#57534E]">
                    Overall attendance:{' '}
                    <span className={st.pct < 75 ? 'font-bold text-amber-600' : ''}>{st.pct}%</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRollSaved(false);
                    setRollCallRoster((prev) =>
                      prev.map((x) => (x.roll === st.roll ? { ...x, present: !x.present } : x)),
                    );
                  }}
                  className={`rounded-xl px-4 py-1.5 text-xs font-bold transition-colors ${
                    st.present
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                  }`}
                >
                  {st.present ? 'PRESENT' : 'ABSENT'}
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-[#E7E2D8] bg-[#FAF8F5]/70 px-6 py-4">
            <span className="text-xs font-semibold text-[#57534E]">
              {rollCallRoster.filter((s) => s.present).length} Present •{' '}
              {rollCallRoster.filter((s) => !s.present).length} Absent
            </span>
            <button
              type="button"
              onClick={() => setRollSaved(true)}
              className="rounded-xl bg-[#1B5E4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#144738]"
            >
              {rollSaved ? 'Session Saved ✓' : 'Save Attendance Session'}
            </button>
          </div>
        </div>
      )}

      {/* CIE & Practical Marks (Role-aware: Teacher Grid / Student Breakdown / HOD Lock Status) */}
      {viewId === 'marks' && (
        <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
          <div className="schedule-pastel-header flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E2D8] px-6 py-5">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                {role === 'TEACHER'
                  ? 'CIE MARKS GRID • DBMS (CS-201)'
                  : role === 'HOD'
                    ? 'DEPARTMENT CIE LOCK STATUS'
                    : 'TRANSPARENT INTERNAL ASSESSMENT'}
              </div>
              <h3 className="mt-1 text-lg font-bold text-[#1C1917]">
                {role === 'TEACHER'
                  ? 'CIE Test-1 Marks Entry (Max: 20)'
                  : role === 'HOD'
                    ? 'Semester 2 Marks Lock Overview'
                    : 'Component-Wise CIE & Practical Marks'}
              </h3>
            </div>
            {role === 'TEACHER' && (
              <button
                type="button"
                onClick={() => {
                  setCieLocked((v) => !v);
                  setMarksSavedMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold ring-1 ${
                  cieLocked
                    ? 'bg-amber-50 text-amber-800 ring-amber-200'
                    : 'bg-white text-[#1C1917] ring-[#E7E2D8] hover:bg-[#FAF8F5]'
                }`}
              >
                {cieLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                {cieLocked ? 'Locked (HOD Approval Required)' : 'Open for Editing'}
              </button>
            )}
          </div>

          {role === 'TEACHER' ? (
            <>
              <div className="divide-y divide-[#E7E2D8] px-6">
                {cieMarks.map((m) => {
                  const num = Number(m.score);
                  const invalid = m.score !== '' && (Number.isNaN(num) || num < 0 || num > m.max);
                  return (
                    <div key={m.roll} className="flex items-center justify-between gap-4 py-3.5">
                      <div>
                        <div className="text-sm font-semibold text-[#1C1917]">
                          Roll #{m.roll} • {m.name}
                        </div>
                        {invalid && (
                          <div className="text-[11px] font-semibold text-rose-600">
                            Marks must be between 0 and {m.max}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={m.max}
                          disabled={cieLocked}
                          value={m.score}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMarksSavedMsg(null);
                            setCieMarks((prev) =>
                              prev.map((x) => (x.roll === m.roll ? { ...x, score: val } : x)),
                            );
                          }}
                          className={`h-9 w-20 rounded-xl border px-2.5 text-center text-sm font-bold focus:outline-none ${
                            invalid
                              ? 'border-rose-400 bg-rose-50 text-rose-700'
                              : 'border-[#E7E2D8] bg-[#FAF8F5] text-[#1C1917] focus:border-[#1B5E4A] focus:bg-white'
                          } disabled:opacity-60`}
                        />
                        <span className="text-xs font-semibold text-[#78716C]">/ {m.max}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E2D8] bg-[#FAF8F5]/70 px-6 py-4">
                <span className="text-xs font-medium text-[#57534E]">
                  {marksSavedMsg ?? 'Database rule: marks above max_marks are automatically rejected.'}
                </span>
                <button
                  type="button"
                  disabled={cieLocked || cieMarks.some((m) => Number(m.score) > m.max || Number(m.score) < 0)}
                  onClick={() => setMarksSavedMsg('CIE-1 marks validated & saved ✓')}
                  className="rounded-xl bg-[#1B5E4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#144738] disabled:opacity-50"
                >
                  Save Marks
                </button>
              </div>
            </>
          ) : (
            <div className="divide-y divide-[#E7E2D8] px-6">
              {[
                { subject: 'DBMS (CS-201)', component: 'CIE Test-1', obtained: 18.5, max: 20, status: 'LOCKED' },
                { subject: 'DBMS (CS-201)', component: 'Lab Practical-1', obtained: 23, max: 25, status: 'OPEN' },
                { subject: 'Operating Systems (CS-202)', component: 'CIE Test-1', obtained: 17, max: 20, status: 'LOCKED' },
                { subject: 'Data Structures (CS-203)', component: 'Assignment 1', obtained: 9.5, max: 10, status: 'LOCKED' },
              ].map((row, idx) => (
                <div key={idx} className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div>
                    <div className="text-xs font-bold text-[#78716C]">{row.subject}</div>
                    <div className="text-sm font-bold text-[#1C1917]">{row.component}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-extrabold text-[#1C1917]">
                      {row.obtained} <span className="font-medium text-[#78716C]">/ {row.max}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        row.status === 'LOCKED'
                          ? 'bg-[#F2EFE9] text-[#1C1917]'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {row.status === 'LOCKED' && <Lock className="h-3 w-3" />}
                      {row.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Assignments Tracker */}
      {viewId === 'assignments' && (
        <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
          <div className="schedule-pastel-header border-b border-[#E7E2D8] px-6 py-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
              DEADLINE RADAR • TIMESTAMPED SUBMISSIONS
            </div>
            <h3 className="mt-1 text-lg font-bold text-[#1C1917]">Assignments & Lab Submissions</h3>
          </div>
          <div className="divide-y divide-[#E7E2D8] px-6">
            {assignments.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#78716C]">{a.subject}</span>
                    {a.urgent && a.status === 'PENDING' && (
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600">
                        Urgent
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-[#1C1917]">{a.title}</div>
                  <div className="flex items-center gap-1.5 text-xs text-[#57534E]">
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      {a.status === 'SUBMITTED'
                        ? `Submitted: ${a.submittedAt}`
                        : `Due: ${a.due}`}
                    </span>
                  </div>
                </div>
                {a.status === 'PENDING' ? (
                  <button
                    type="button"
                    onClick={() =>
                      setAssignments((prev) =>
                        prev.map((x) =>
                          x.id === a.id
                            ? { ...x, status: 'SUBMITTED', submittedAt: 'Just now (Verified)' }
                            : x,
                        ),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B5E4A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#144738]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Submit PDF
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Submitted
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Events, Notices & Notifications */}
      {(viewId === 'events' || viewId === 'notifications') && (
        <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
          <div className="schedule-pastel-header flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E2D8] px-6 py-5">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                VERIFIED CAMPUS BROADCASTS
              </div>
              <h3 className="mt-1 text-lg font-bold text-[#1C1917]">Events & Official Notices</h3>
            </div>
            <div className="flex items-center gap-1 rounded-xl bg-white/80 p-1 ring-1 ring-[#E7E2D8]">
              {(['ALL', 'URGENT', 'EVENT', 'NOTICE'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setNoticeFilter(f)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    noticeFilter === f
                      ? 'bg-[#1C1917] text-white'
                      : 'text-[#57534E] hover:bg-[#F2EFE9]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className="divide-y divide-[#E7E2D8] px-6">
            {noticesList.map((n) => (
              <div key={n.id} className="space-y-1.5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1C1917]">
                    <Bell className="h-4 w-4 text-[#C85A32]" />
                    {n.title}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      n.kind === 'URGENT'
                        ? 'bg-rose-50 text-rose-700'
                        : n.kind === 'EVENT'
                          ? 'bg-[#E6F2EE] text-[#1B5E4A]'
                          : 'bg-[#F2EFE9] text-[#1C1917]'
                    }`}
                  >
                    {n.kind}
                  </span>
                </div>
                <div className="text-xs font-medium text-[#78716C]">{n.meta}</div>
                <p className="text-xs leading-relaxed text-[#57534E]">{n.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* My Journey: Semester-by-Semester Progress & Improvements */}
      {viewId === 'journey' && (
        <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
          <div className="schedule-pastel-header flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E2D8] px-6 py-5">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                ACADEMIC PROGRESSION • BCA (SEM 1 → SEM 6)
              </div>
              <h3 className="mt-1 text-lg font-bold text-[#1C1917]">
                My Journey & Semester Improvements
              </h3>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
              Minor Track: Full-Stack Web Engineering
            </span>
          </div>

          {/* Improvement Highlights */}
          <div className="grid grid-cols-1 gap-3 border-b border-[#E7E2D8] bg-[#FAF8F5]/50 p-6 sm:grid-cols-3">
            <div className="rounded-xl border border-[#E7E2D8] bg-white p-3.5">
              <div className="text-[11px] font-semibold text-[#57534E]">Attendance Growth</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-lg font-extrabold text-[#1C1917]">84.8%</span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                  +10.8% vs Sem 1
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-[#78716C]">Sem 1: 74.0% → Sem 2: 84.8%</div>
            </div>
            <div className="rounded-xl border border-[#E7E2D8] bg-white p-3.5">
              <div className="text-[11px] font-semibold text-[#57534E]">CIE Average Growth</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-lg font-extrabold text-[#1C1917]">18.2 / 20</span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                  +2.4 vs Sem 1
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-[#78716C]">Sem 1: 15.8 → Sem 2: 18.2</div>
            </div>
            <div className="rounded-xl border border-[#E7E2D8] bg-white p-3.5">
              <div className="text-[11px] font-semibold text-[#57534E]">SGPA Progression</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-lg font-extrabold text-[#1C1917]">8.6 SGPA</span>
                <span className="rounded-full bg-[#E6F2EE] px-2 py-0.5 text-[11px] font-bold text-[#1B5E4A]">
                  +0.8 Improvement
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-[#78716C]">Sem 1: 7.8 → Sem 2 (Proj.): 8.6</div>
            </div>
          </div>

          {/* Semester-by-Semester Timeline */}
          <div className="divide-y divide-[#E7E2D8] px-6">
            {[
              {
                sem: 'Semester 2 (Current)',
                term: 'Even Term 2026-27 • Div A',
                status: 'IN PROGRESS' as const,
                attendance: 84.8,
                cie: '18.2 / 20',
                sgpa: '8.6 (Projected)',
                improvements: [
                  'Attendance jumped +10.8% (moved safely above the 75% minimum rule)',
                  'CIE average improved from 15.8 to 18.2 across DBMS, OS & DSA',
                  '100% on-time assignment submissions so far',
                ],
              },
              {
                sem: 'Semester 1 (Completed)',
                term: 'Odd Term 2026-27 • Div A',
                status: 'COMPLETED' as const,
                attendance: 74.0,
                cie: '15.8 / 20',
                sgpa: '7.8 SGPA',
                improvements: [
                  'Selected 6-semester Minor Track: Full-Stack Web Engineering',
                  'Cleared all 5 core subjects with 0 backlogs',
                  'Identified attendance consistency as key focus area for Sem 2',
                ],
              },
              {
                sem: 'Semesters 3 – 6 (Upcoming)',
                term: '2027 – 2029 • BCA Core + Minor Track',
                status: 'UPCOMING' as const,
                attendance: null,
                cie: '—',
                sgpa: 'Target 8.8+',
                improvements: [
                  'Continues Full-Stack Web Engineering minor papers each semester',
                  'Academic history preserved per enrollment without overwriting prior terms',
                ],
              },
            ].map((item) => (
              <div key={item.sem} className="space-y-3 py-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-[#1C1917]">{item.sem}</div>
                    <div className="text-xs text-[#57534E]">{item.term}</div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${
                      item.status === 'IN PROGRESS'
                        ? 'bg-[#E6F2EE] text-[#1B5E4A]'
                        : item.status === 'COMPLETED'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-[#F2EFE9] text-[#57534E]'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>

                {item.attendance !== null && (
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#57534E]">Attendance:</span>
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-[#F2EFE9]">
                        <div
                          className={`h-2 rounded-full ${
                            item.attendance >= 75 ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                          style={{ width: `${item.attendance}%` }}
                        />
                      </div>
                      <span className="font-bold text-[#1C1917]">{item.attendance}%</span>
                    </div>
                    <span className="text-[#D6D0C4]">•</span>
                    <span>
                      <span className="font-semibold text-[#57534E]">CIE Avg:</span>{' '}
                      <strong className="text-[#1C1917]">{item.cie}</strong>
                    </span>
                    <span className="text-[#D6D0C4]">•</span>
                    <span>
                      <span className="font-semibold text-[#57534E]">Result:</span>{' '}
                      <strong className="text-[#1C1917]">{item.sgpa}</strong>
                    </span>
                  </div>
                )}

                <ul className="space-y-1 pl-1">
                  {item.improvements.map((point, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-[#57534E]">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Study Materials & Course Library */}
      {viewId === 'subjects' && (
        <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
          <div className="schedule-pastel-header border-b border-[#E7E2D8] px-6 py-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
              SUBJECT-WISE REPOSITORY • BCA SEM 2
            </div>
            <h3 className="mt-1 text-lg font-bold text-[#1C1917]">Course Library & Study Materials</h3>
          </div>
          <div className="divide-y divide-[#E7E2D8] px-6">
            {[
              { code: 'CS-201', title: 'DBMS Unit 3: BCNF & Transactions Notes.pdf', type: 'MAJOR', size: '2.4 MB' },
              { code: 'CS-202', title: 'Operating Systems: Deadlocks & Semaphores.pdf', type: 'MAJOR', size: '1.8 MB' },
              { code: 'MN-201', title: 'Full-Stack Web Minor: REST API Lab Guide.pdf', type: 'MINOR', size: '3.1 MB' },
            ].map((doc, i) => (
              <div key={i} className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E6F2EE] text-[#1B5E4A]">
                    <BookOpen className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#1C1917]">{doc.title}</div>
                    <div className="text-xs text-[#57534E]">
                      {doc.code} • {doc.type} • {doc.size}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E2D8] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#FAF8F5]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* At-Risk Students Watchlist (<75%) */}
      {viewId === 'atrisk' && (
        <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
          <div className="schedule-pastel-header border-b border-[#E7E2D8] px-6 py-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
              EARLY WARNING • BELOW 75% THRESHOLD
            </div>
            <h3 className="mt-1 text-lg font-bold text-[#1C1917]">At-Risk Student Watchlist</h3>
          </div>
          <div className="divide-y divide-[#E7E2D8] px-6">
            {[
              { roll: '03', name: 'Amit Verma', pct: 68, needed: 4 },
              { roll: '06', name: 'Harsh Mehta', pct: 71, needed: 2 },
              { roll: '32', name: 'Rohan Gupta', pct: 64, needed: 6 },
            ].map((st) => (
              <div key={st.roll} className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#1C1917]">
                      Roll #{st.roll} • {st.name}
                    </div>
                    <div className="text-xs text-[#57534E]">
                      Needs {st.needed} consecutive lectures to reach 75%
                    </div>
                  </div>
                </div>
                <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
                  {st.pct}% Attendance
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Timetable */}
      {viewId === 'timetable' && (
        <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
          <div className="schedule-pastel-header border-b border-[#E7E2D8] px-6 py-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
              DAILY SCHEDULE • BCA SEM 2 DIV A
            </div>
            <h3 className="mt-1 text-lg font-bold text-[#1C1917]">Class Timetable</h3>
          </div>
          <div className="divide-y divide-[#E7E2D8] px-6">
            {[
              { time: '10:00 AM - 11:00 AM', subject: 'Database Management Systems (CS-201)', room: 'Hall A' },
              { time: '11:30 AM - 12:30 PM', subject: 'Operating Systems (CS-202)', room: 'Lab 2' },
              { time: '01:30 PM - 02:30 PM', subject: 'Data Structures & Algorithms (CS-203)', room: 'Hall B' },
              { time: '03:00 PM - 04:00 PM', subject: 'Minor: Full-Stack Web Engineering (MN-201)', room: 'Lab 1' },
            ].map((slot, i) => (
              <div key={i} className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="flex items-center gap-3">
                  <Calendar className="h-4 w-4 text-[#C85A32]" />
                  <div>
                    <div className="text-sm font-bold text-[#1C1917]">{slot.subject}</div>
                    <div className="text-xs text-[#57534E]">{slot.time}</div>
                  </div>
                </div>
                <span className="rounded-xl bg-[#F2EFE9] px-3 py-1 text-xs font-semibold text-[#1C1917]">
                  {slot.room}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* HOD Correction Approvals */}
      {viewId === 'approvals' && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
            <div className="schedule-pastel-header flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E2D8] px-6 py-5">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                  AUDITED WORKFLOW • LOCKED RECORD CHANGES
                </div>
                <h3 className="mt-1 text-lg font-bold text-[#1C1917]">
                  Pending HOD Correction Approvals
                </h3>
              </div>
              {liveSyncMsg && (
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  {liveSyncMsg}
                </span>
              )}
            </div>
            <div className="divide-y divide-[#E7E2D8] px-6">
              {approvals.length === 0 && (
                <div className="py-6 text-center text-xs text-[#57534E]">
                  No correction requests yet.
                </div>
              )}
              {approvals.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div>
                    <div className="text-sm font-bold text-[#1C1917]">{item.title}</div>
                    <div className="text-xs text-[#57534E]">
                      {item.requester} • <span className="font-semibold text-[#C85A32]">{item.change}</span>
                    </div>
                    <div className="mt-1 text-xs text-[#57534E]">{item.reason}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.status === 'PENDING' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDecision(item.id, 'APPROVED')}
                          className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecision(item.id, 'REJECTED')}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          Reject
                        </button>
                      </>
                    ) : (
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          item.status === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {item.status}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {liveAuditLogs.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
              <div className="border-b border-[#E7E2D8] px-6 py-4">
                <h4 className="text-sm font-bold text-[#1C1917]">Recent Audit Logs (Live DB)</h4>
              </div>
              <div className="divide-y divide-[#E7E2D8] px-6">
                {liveAuditLogs.map((log) => (
                  <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                    <span className="font-semibold text-[#1C1917]">{log.action}</span>
                    <span className="text-[#57534E]">
                      {log.actor_name ?? 'System'} • {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Correction Requests / Grade Queries */}
      {viewId === 'queries' && (
        <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
          <div className="schedule-pastel-header border-b border-[#E7E2D8] px-6 py-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
              {role === 'TEACHER' ? 'HOD APPROVAL REQUEST' : 'FACULTY GRADE INQUIRY'}
            </div>
            <h3 className="mt-1 text-lg font-bold text-[#1C1917]">
              {role === 'TEACHER' ? 'Request Locked Record Correction' : 'Submit a Grade or Attendance Query'}
            </h3>
          </div>
          <div className="space-y-4 p-6">
            {role === 'TEACHER' && (
              <div className="flex gap-2">
                {(['MARK', 'ATTENDANCE_SESSION'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setQueryEntityType(t)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                      queryEntityType === t
                        ? 'bg-[#1C1917] text-white'
                        : 'bg-[#F2EFE9] text-[#57534E] hover:bg-[#EAE5DC]'
                    }`}
                  >
                    {t === 'MARK' ? 'CIE Mark' : 'Attendance Session'}
                  </button>
                ))}
              </div>
            )}
            <textarea
              rows={3}
              value={queryText}
              onChange={(e) => {
                setQuerySent(false);
                setQueryText(e.target.value);
              }}
              placeholder={
                role === 'TEACHER'
                  ? 'Describe the locked attendance session or CIE mark to update and the reason...'
                  : 'Describe the subject, assessment, and discrepancy...'
              }
              className="w-full rounded-xl border border-[#E7E2D8] bg-[#FAF8F5] p-3 text-sm text-[#1C1917] focus:border-[#1B5E4A] focus:bg-white focus:outline-none"
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#57534E]">
                {querySent
                  ? liveSyncMsg ?? 'Request logged for review ✓'
                  : 'All changes are recorded in audit_logs.'}
              </span>
              <button
                type="button"
                disabled={!queryText.trim()}
                onClick={handleSubmitQuery}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B5E4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#144738] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Submit Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin User Directory */}
      {viewId === 'users' && (
        <>
          <AdminOnboardingPanel />
          <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-card">
          <div className="schedule-pastel-header flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E2D8] px-6 py-5">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                INSTITUTION DIRECTORY • RBAC
              </div>
              <h3 className="mt-1 text-lg font-bold text-[#1C1917]">Users & Role Assignments</h3>
            </div>
            <div className="flex items-center gap-1 rounded-xl bg-white/80 p-1 ring-1 ring-[#E7E2D8]">
              {(['ALL', 'STUDENT', 'TEACHER', 'HOD'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setUserRoleFilter(r)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    userRoleFilter === r
                      ? 'bg-[#1C1917] text-white'
                      : 'text-[#57534E] hover:bg-[#F2EFE9]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div className="divide-y divide-[#E7E2D8] px-6">
            {directoryUsers.map((u) => (
              <div key={u.email} className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2EFE9] text-[#57534E]">
                    <Users className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#1C1917]">{u.name}</div>
                    <div className="text-xs text-[#57534E]">
                      {u.email} • {u.detail}
                    </div>
                  </div>
                </div>
                <span className="rounded-full bg-[#E6F2EE] px-2.5 py-1 text-[11px] font-bold text-[#1B5E4A]">
                  {u.role}
                </span>
              </div>
            ))}
          </div>
        </div>
        </>
      )}

      {/* Admin Live API & RBAC Health Check */}
      {viewId === 'system' && (
        <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F2EE] text-[#1B5E4A]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#1C1917]">
                  Backend API & RBAC Health Check
                </h3>
                <p className="text-xs text-[#57534E]">
                  Verifies live connectivity to <code>/api/health</code> and protected{' '}
                  <code>/api/v1/admin/ping</code>.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={pingLoading}
              onClick={runAdminPing}
              className="rounded-xl bg-[#1B5E4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#144738] disabled:opacity-60"
            >
              {pingLoading ? 'Checking...' : 'Run Live Check'}
            </button>
          </div>
          {pingResult && (
            <div className="mt-4 rounded-xl border border-[#E7E2D8] bg-[#FAF8F5] p-3 font-mono text-xs text-[#1C1917]">
              {pingResult}
            </div>
          )}
        </div>
      )}

      {/* Fallback for any remaining item (e.g. placement paused by user, resume, etc.) */}
      {![
        'attendance',
        'rollcall',
        'marks',
        'assignments',
        'events',
        'notifications',
        'subjects',
        'journey',
        'atrisk',
        'timetable',
        'approvals',
        'queries',
        'users',
        'system',
      ].includes(viewId) && (
        <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-card">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F2EFE9] text-[#57534E]">
              {viewId === 'placement' ? (
                <ClipboardCheck className="h-5 w-5" />
              ) : (
                <FileText className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold capitalize text-[#1C1917]">
                {viewId.replace('-', ' ')} Module
              </h3>
              <p className="text-xs text-[#57534E]">
                {viewId === 'placement' || viewId === 'resume'
                  ? 'TPO & Placement features are scheduled for a later phase.'
                  : 'This module is ready to connect to the backend API.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
