import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, UserCheck, UserPlus, XCircle } from 'lucide-react';
import * as api from '../lib/api';
import { ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Role } from '../types/auth';

export function AdminOnboardingPanel() {
  const { mode, activeRole } = useAuth();
  const [users, setUsers] = useState<api.OnboardingUserItem[]>([]);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<Role>('STUDENT');
  const [admissionNo, setAdmissionNo] = useState('');
  const [staffCode, setStaffCode] = useState('');
  const [csvText, setCsvText] = useState('email,full_name,admission_no\nstudent1@campusx.local,Riya Patil,BCA-2026-101');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadUsers = useCallback(async () => {
    if (mode !== 'authenticated' || activeRole !== 'ADMIN') return;
    try {
      const res = await api.listOnboardingUsers();
      setUsers(res.items);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to load institution users');
    }
  }, [mode, activeRole]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  if (mode !== 'authenticated' || activeRole !== 'ADMIN') return null;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await api.inviteUser({
        email,
        fullName,
        role,
        admissionNo: role === 'STUDENT' && admissionNo ? admissionNo : undefined,
        staffCode: (role === 'TEACHER' || role === 'HOD') && staffCode ? staffCode : undefined,
      });
      setStatusMsg(`Invitation queued for ${email}`);
      setEmail('');
      setFullName('');
      setAdmissionNo('');
      setStaffCode('');
      await loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to invite user');
    } finally {
      setBusy(false);
    }
  };

  const handleCsvImport = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.importUsersCsv({
        importType: 'STUDENTS',
        fileName: 'admin-upload.csv',
        csvText,
      });
      setStatusMsg(`Imported ${res.importedCount} user(s); ${res.errors.length} error(s).`);
      await loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'CSV import failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePendingDecision = async (membershipId: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await api.decidePendingStudent(membershipId, decision);
      setStatusMsg(`Membership ${decision.toLowerCase()}.`);
      await loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Decision failed');
    } finally {
      setBusy(false);
    }
  };

  const pendingUsers = users.filter((u) => u.status === 'PENDING');

  return (
    <div className="mb-6 space-y-4">
      {errorMsg && (
        <div className="rounded-xl border border-[#BE123C]/20 bg-[#FFE4E6] px-4 py-2.5 text-xs font-medium text-[#BE123C]">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#15803D]/20 bg-[#DCFCE7] px-4 py-2.5 text-xs font-medium text-[#15803D]">
          <CheckCircle2 className="h-4 w-4" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Pending Self-Registered Students */}
      {pendingUsers.length > 0 && (
        <div className="rounded-xl border border-[#B45309]/25 bg-[#FEF3C7]/60 p-5">
          <h4 className="font-display text-sm font-bold text-[#1C1917]">
            Pending Student Registrations ({pendingUsers.length})
          </h4>
          <div className="mt-3 space-y-2">
            {pendingUsers.map((u) => (
              <div
                key={u.membership_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7E2D8] bg-white px-4 py-3"
              >
                <div>
                  <div className="text-sm font-bold text-[#1C1917]">{u.full_name}</div>
                  <div className="text-xs text-[#57534E]">
                    {u.email} • Adm: {u.admission_no ?? '—'} • Email Verified:{' '}
                    {u.email_verified_at ? 'Yes' : 'No'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handlePendingDecision(u.membership_id, 'APPROVED')}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handlePendingDecision(u.membership_id, 'REJECTED')}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#BE123C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9F1239]"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Invite Single User + Bulk CSV */}
      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={handleInvite} className="rounded-xl border border-[#E7E2D8] bg-white p-5 shadow-card">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
            <UserPlus className="h-4 w-4 text-[#1B5E4A]" />
            <span>Invite Single User (Email OTP)</span>
          </div>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              required
              placeholder="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="h-10 rounded-lg border border-[#E7E2D8] px-3 text-xs text-[#1C1917]"
            />
            <input
              type="email"
              required
              placeholder="Institutional Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 rounded-lg border border-[#E7E2D8] px-3 text-xs text-[#1C1917]"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="h-10 rounded-lg border border-[#E7E2D8] px-3 text-xs text-[#1C1917]"
            >
              <option value="STUDENT">STUDENT</option>
              <option value="TEACHER">TEACHER</option>
              <option value="HOD">HOD</option>
              <option value="ADMIN">ADMIN</option>
            </select>
            {role === 'STUDENT' ? (
              <input
                type="text"
                placeholder="Admission No. (optional)"
                value={admissionNo}
                onChange={(e) => setAdmissionNo(e.target.value)}
                className="h-10 rounded-lg border border-[#E7E2D8] px-3 text-xs text-[#1C1917]"
              />
            ) : (
              <input
                type="text"
                placeholder="Staff Code (optional)"
                value={staffCode}
                onChange={(e) => setStaffCode(e.target.value)}
                className="h-10 rounded-lg border border-[#E7E2D8] px-3 text-xs text-[#1C1917]"
              />
            )}
          </div>
          <button
            type="submit"
            disabled={busy}
            className="mt-3 rounded-lg bg-[#1B5E4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#144738] disabled:opacity-50"
          >
            Send Invite OTP
          </button>
        </form>

        <div className="rounded-xl border border-[#E7E2D8] bg-white p-5 shadow-card">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
            <FileSpreadsheet className="h-4 w-4 text-[#C85A32]" />
            <span>Bulk Student CSV Import</span>
          </div>
          <textarea
            rows={3}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="mt-3 w-full rounded-lg border border-[#E7E2D8] p-2.5 font-mono text-[11px] text-[#1C1917]"
          />
          <button
            type="button"
            disabled={busy}
            onClick={handleCsvImport}
            className="mt-2 rounded-lg bg-[#C85A32] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A84824] disabled:opacity-50"
          >
            Import & Send Invites
          </button>
        </div>
      </div>
    </div>
  );
}
