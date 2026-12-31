import { useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface ChangePasswordModalProps {
  open: boolean;
  forced?: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({ open, forced, onClose }: ChangePasswordModalProps) {
  const { updatePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await updatePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to change password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-xl border border-[#E7E2D8] bg-white p-6 shadow-float">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E6F2EE] text-[#1B5E4A]">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[#1C1917]">Change Password</h3>
              <p className="text-xs text-[#57534E]">
                {forced
                  ? 'Your administrator requires a password update before continuing.'
                  : 'Other active sessions will be signed out for security.'}
              </p>
            </div>
          </div>
          {!forced && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="rounded-lg p-1 text-[#78716C] hover:bg-[#EAE5DC]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-[#BE123C]/20 bg-[#FFE4E6] px-3 py-2 text-xs font-medium text-[#BE123C]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">
              Current Password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#E7E2D8] px-3 text-sm text-[#1C1917]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">
              New Password (8–128 characters)
            </label>
            <input
              type="password"
              minLength={8}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#E7E2D8] px-3 text-sm text-[#1C1917]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            {!forced && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#E7E2D8] px-4 py-2 text-xs font-semibold text-[#57534E] hover:bg-[#EAE5DC]"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-[#1B5E4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#144738] disabled:opacity-60"
            >
              {loading ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
