import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import * as api from '../lib/api';
import { ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Role } from '../types/auth';
import { BrandLogo } from './BrandLogo';
import { OtpInput } from './OtpInput';

type AuthScreen = 'login' | 'otp' | 'forgot' | 'invite' | 'signup';

export function AuthPages() {
  const {
    apiOnline,
    refreshApiHealth,
    signInWithPassword,
    signInWithOtp,
    activateInvite,
    enterPreviewMode,
  } = useAuth();

  const [screen, setScreen] = useState<AuthScreen>('login');
  const [email, setEmail] = useState('student@campusx.local');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [admissionNo, setAdmissionNo] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [signupStep, setSignupStep] = useState<'form' | 'verify'>('form');
  const [resendIn, setResendIn] = useState(0);
  const [otpSent, setOtpSent] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const resetMessages = () => {
    setError(null);
    setInfo(null);
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      await signInWithPassword(email, password);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to reach Stage 2 backend API at http://localhost:4000.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async () => {
    resetMessages();
    setLoading(true);
    try {
      const res = await api.requestLoginOtp(email);
      setOtpSent(true);
      setResendIn(60);
      const devHint =
        window.location.hostname === 'localhost' ? ' (Check Mailpit at http://localhost:8025 in dev.)' : '';
      setInfo(`${res.message}${devHint}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      await signInWithOtp(email, code);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await api.forgotPassword(email);
      setResetSent(true);
      setResendIn(60);
      const devHint =
        window.location.hostname === 'localhost' ? ' (Check Mailpit at http://localhost:8025 in dev.)' : '';
      setInfo(`${res.message}${devHint}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to send reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await api.resetPassword(email, code, password);
      setInfo(res.message);
      setResetSent(false);
      setCode('');
      setPassword('');
      setScreen('login');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      await activateInvite(email, code, password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Invite activation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await api.signupStudent({
        email,
        fullName,
        password,
        admissionNo,
        rollNumber: rollNumber || undefined,
      });
      setSignupStep('verify');
      setCode('');
      setInfo(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignupVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await api.verifySignupOtp(email, code);
      setInfo(res.message);
      setSignupStep('form');
      setCode('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const roles: { role: Role; title: string; desc: string }[] = [
    { role: 'STUDENT', title: 'Student', desc: 'Attendance, CIE, Schedule' },
    { role: 'TEACHER', title: 'Teacher', desc: '1-Click Roll Call & Marks' },
    { role: 'HOD', title: 'HOD', desc: 'Approvals & Dept Health' },
    { role: 'ADMIN', title: 'Admin', desc: 'RBAC, Setup & Logs' },
  ];

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#FAF8F5] px-4 py-8">
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-3xl border border-[#E7E2D8] bg-white shadow-float lg:grid-cols-12">
        {/* Left Navy Hero Brand Panel */}
        <div className="hero-emerald-banner relative flex flex-col justify-between p-8 text-white lg:col-span-5">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#E6F2EE]">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>Stage 3 UI Shell • Stage 2 Auth Ready</span>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#1B5E4A] shadow">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#E6F2EE]">
                  Student Operating System
                </div>
                <div className="text-2xl font-extrabold tracking-tight">CAMPUSX</div>
              </div>
            </div>

            <h1 className="mt-8 text-2xl font-bold leading-snug">
              One unified portal for Academics, Attendance & Placement Readiness.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#E6F2EE]/90">
              Sign in with your Demo College credentials against the Express + PostgreSQL Stage 2
              backend, or jump straight into the Stage 3 UI design preview below.
            </p>
          </div>

          {/* Instant UI Preview Launcher (clearly separated from real backend login) */}
          <div className="mt-8 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#E6F2EE]">
                Instant UI Design Preview
              </span>
              <span className="rounded bg-[#C85A32] px-1.5 py-0.5 text-[10px] font-bold">
                No DB needed
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-[#E6F2EE]/85">
              Explore the dashboard shell for each role using sample Stage 3 data:
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {roles.map((r) => (
                <button
                  key={r.role}
                  type="button"
                  onClick={() => enterPreviewMode(r.role)}
                  className="group rounded-xl border border-white/15 bg-white/10 p-2.5 text-left transition-all hover:bg-white hover:text-[#1C1917]"
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>{r.title}</span>
                    <ArrowRight className="h-3.5 w-3.5 opacity-60 group-hover:translate-x-0.5 group-hover:opacity-100" />
                  </div>
                  <div className="mt-0.5 text-[10.5px] opacity-75">{r.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="flex flex-col justify-between p-8 sm:p-10 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <BrandLogo />
              <button
                type="button"
                onClick={refreshApiHealth}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                  apiOnline === true
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : apiOnline === false
                      ? 'border-amber-200 bg-amber-50 text-amber-700'
                      : 'border-[#E7E2D8] bg-[#FAF8F5] text-[#57534E]'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    apiOnline === true
                      ? 'bg-emerald-500'
                      : apiOnline === false
                        ? 'bg-amber-500'
                        : 'bg-[#78716C]'
                  }`}
                />
                {apiOnline === true
                  ? 'API Connected (:4000)'
                  : apiOnline === false
                    ? 'API Offline (Preview Ready)'
                    : 'Checking API...'}
              </button>
            </div>

            {/* Auth Method Switcher */}
            <div className="mt-7 grid grid-cols-5 gap-1 rounded-xl bg-[#F2EFE9] p-1 text-xs font-semibold">
              {[
                { id: 'login', label: 'Password' },
                { id: 'otp', label: 'Email OTP' },
                { id: 'forgot', label: 'Reset' },
                { id: 'invite', label: 'Invite' },
                { id: 'signup', label: 'Register' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    resetMessages();
                    setScreen(t.id as AuthScreen);
                  }}
                  className={`rounded-lg py-2 transition-all ${
                    screen === t.id
                      ? 'bg-white text-[#1C1917] shadow-sm'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            {info && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{info}</span>
              </div>
            )}

            {/* 1. Password Login */}
            {screen === 'login' && (
              <form onSubmit={handlePasswordLogin} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                    Institutional Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@campusx.local"
                      className="h-11 w-full rounded-xl border border-[#E7E2D8] pl-10 pr-4 text-sm text-[#1C1917] focus:border-[#1B5E4A] focus:outline-none focus:ring-2 focus:ring-[#1B5E4A]/20"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#1C1917]">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        resetMessages();
                        setScreen('forgot');
                      }}
                      className="text-xs font-semibold text-[#1B5E4A] hover:text-[#1B5E4A]"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="h-11 w-full rounded-xl border border-[#E7E2D8] pl-10 pr-11 text-sm text-[#1C1917] focus:border-[#1B5E4A] focus:outline-none focus:ring-2 focus:ring-[#1B5E4A]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#57534E]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1B5E4A] text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#144738] disabled:opacity-60"
                >
                  <span>{loading ? 'Signing in...' : 'Sign In to CampusX'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                {/* Demo credential quick-fill pills */}
                <div className="pt-2">
                  <div className="mb-1.5 text-[11px] font-medium text-[#78716C]">
                    Demo seed accounts (when backend + seed:demo are running):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Student', email: 'student@campusx.local', pw: 'Demo@12345' },
                      { label: 'Teacher', email: 'teacher@campusx.local', pw: 'Demo@12345' },
                      { label: 'HOD', email: 'hod@campusx.local', pw: 'Demo@12345' },
                      { label: 'Admin', email: 'admin@campusx.local', pw: 'ChangeMe!12345' },
                    ].map((d) => (
                      <button
                        key={d.label}
                        type="button"
                        onClick={() => {
                          setEmail(d.email);
                          setPassword(d.pw);
                        }}
                        className="rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-semibold text-[#57534E] hover:border-[#1B5E4A]/25 hover:bg-[#E6F2EE] hover:text-[#1B5E4A]"
                      >
                        Fill {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              </form>
            )}

            {/* 2. Email OTP Sign In */}
            {screen === 'otp' && (
              <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="otp-email" className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                    Registered Email
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="otp-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-11 flex-1 rounded-xl border border-[#E7E2D8] px-3.5 text-sm focus:border-[#1B5E4A] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={loading || resendIn > 0}
                      onClick={handleRequestOtp}
                      className="rounded-xl border border-[#1B5E4A]/25 bg-[#E6F2EE] px-4 text-xs font-semibold text-[#1B5E4A] hover:bg-[#E6F2EE] disabled:opacity-50"
                    >
                      {resendIn > 0 ? `Wait ${resendIn}s` : otpSent ? 'Resend Code' : 'Send Code'}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="otp-login-code" className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                    6-Digit OTP Code
                  </label>
                  <OtpInput id="otp-login-code" value={code} onChange={setCode} disabled={loading} />
                </div>

                <button
                  type="submit"
                  disabled={loading || code.length !== 6}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1B5E4A] text-sm font-semibold text-white hover:bg-[#144738] disabled:opacity-60"
                >
                  <span>{loading ? 'Verifying...' : 'Verify & Sign In'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {/* 3. Forgot / Reset Password */}
            {screen === 'forgot' && (
              <form
                onSubmit={resetSent ? handleResetPassword : handleForgotRequest}
                className="mt-6 space-y-4"
              >
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                    Account Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[#E7E2D8] px-3.5 text-sm focus:border-[#1B5E4A] focus:outline-none"
                  />
                </div>

                {resetSent && (
                  <>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                        6-Digit Reset Code
                      </label>
                      <input
                        type="text"
                        pattern="\d{6}"
                        maxLength={6}
                        required
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder="6-digit code from email"
                        className="h-11 w-full rounded-xl border border-[#E7E2D8] px-3.5 text-sm focus:border-[#1B5E4A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                        New Password (8–128 chars)
                      </label>
                      <input
                        type="password"
                        minLength={8}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="h-11 w-full rounded-xl border border-[#E7E2D8] px-3.5 text-sm focus:border-[#1B5E4A] focus:outline-none"
                      />
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1B5E4A] text-sm font-semibold text-white hover:bg-[#144738] disabled:opacity-60"
                >
                  <span>
                    {resetSent ? 'Update Password' : 'Send Password Reset Code'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {/* 4. Accept Invite */}
            {screen === 'invite' && (
              <form onSubmit={handleAcceptInvite} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                    Invited Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[#E7E2D8] px-3.5 text-sm focus:border-[#1B5E4A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                    6-Digit Invite Code
                  </label>
                  <input
                    type="text"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="123456"
                    className="h-11 w-full rounded-xl border border-[#E7E2D8] px-3.5 text-sm focus:border-[#1B5E4A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                    Set New Password (8–128 chars)
                  </label>
                  <input
                    type="password"
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[#E7E2D8] px-3.5 text-sm focus:border-[#1B5E4A] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>Activate Account & Sign In</span>
                </button>
              </form>
            )}

            {/* 5. Student Self-Registration */}
            {screen === 'signup' && (
              signupStep === 'form' ? (
                <form onSubmit={handleSignupSubmit} className="mt-6 space-y-3.5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="signup-name" className="mb-1 block text-xs font-semibold text-[#1C1917]">
                        Full Name
                      </label>
                      <input
                        id="signup-name"
                        name="fullName"
                        type="text"
                        required
                        minLength={2}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Asha Kulkarni"
                        className="h-10 w-full rounded-xl border border-[#E7E2D8] px-3 text-sm focus:border-[#1B5E4A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="signup-email" className="mb-1 block text-xs font-semibold text-[#1C1917]">
                        College Email
                      </label>
                      <input
                        id="signup-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="asha@campusx.local"
                        className="h-10 w-full rounded-xl border border-[#E7E2D8] px-3 text-sm focus:border-[#1B5E4A] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="signup-adm" className="mb-1 block text-xs font-semibold text-[#1C1917]">
                        Admission No.
                      </label>
                      <input
                        id="signup-adm"
                        name="admissionNo"
                        type="text"
                        required
                        minLength={2}
                        value={admissionNo}
                        onChange={(e) => setAdmissionNo(e.target.value)}
                        placeholder="BCA-2026-042"
                        className="h-10 w-full rounded-xl border border-[#E7E2D8] px-3 text-sm focus:border-[#1B5E4A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="signup-roll" className="mb-1 block text-xs font-semibold text-[#1C1917]">
                        Roll No. (Optional)
                      </label>
                      <input
                        id="signup-roll"
                        name="rollNumber"
                        type="text"
                        value={rollNumber}
                        onChange={(e) => setRollNumber(e.target.value)}
                        placeholder="42"
                        className="h-10 w-full rounded-xl border border-[#E7E2D8] px-3 text-sm focus:border-[#1B5E4A] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="signup-pw" className="mb-1 block text-xs font-semibold text-[#1C1917]">
                      Password (8–128 chars)
                    </label>
                    <input
                      id="signup-pw"
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#E7E2D8] px-3 text-sm focus:border-[#1B5E4A] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1B5E4A] text-sm font-semibold text-white hover:bg-[#144738] disabled:opacity-60"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>{loading ? 'Submitting...' : 'Register & Send Email OTP'}</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleSignupVerify} className="mt-6 space-y-4">
                  <p className="text-xs text-[#57534E]">
                    Enter the 6-digit verification code sent to <strong>{email}</strong>.
                  </p>
                  <OtpInput id="signup-otp-code" value={code} onChange={setCode} disabled={loading} />
                  <button
                    type="submit"
                    disabled={loading || code.length !== 6}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <span>{loading ? 'Verifying...' : 'Verify Email for Admin Approval'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              )
            )}
          </div>

          <div className="mt-8 border-t border-[#E7E2D8] pt-4 text-[11px] text-[#78716C]">
            Access tokens stay in memory; refresh tokens use httpOnly cookies (`cx_refresh`).
          </div>
        </div>
      </div>
    </div>
  );
}
