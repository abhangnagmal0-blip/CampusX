import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import * as api from '../lib/api';
import { ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Role } from '../types/auth';
import { BrandLogo } from './BrandLogo';
import { OtpInput } from './OtpInput';

type AuthScreen = 'login' | 'otp' | 'forgot' | 'invite' | 'signup';

const PORTALS: {
  role: Role;
  label: string;
  heading: string;
  subtitle: string;
  emailPlaceholder: string;
  icon: typeof GraduationCap;
}[] = [
  {
    role: 'STUDENT',
    label: 'Student',
    heading: 'Student Portal',
    subtitle: 'Access your attendance, CIE marks, assignments, and schedule.',
    emailPlaceholder: 'student@college.edu',
    icon: GraduationCap,
  },
  {
    role: 'TEACHER',
    label: 'Teacher',
    heading: 'Faculty Portal',
    subtitle: 'Take roll call, manage CIE marks, and track at-risk students.',
    emailPlaceholder: 'faculty@college.edu',
    icon: BookOpenCheck,
  },
  {
    role: 'HOD',
    label: 'HOD',
    heading: 'HOD Portal',
    subtitle: 'Approve locked record corrections and monitor department health.',
    emailPlaceholder: 'hod@college.edu',
    icon: Building2,
  },
  {
    role: 'ADMIN',
    label: 'Admin',
    heading: 'Admin Console',
    subtitle: 'Manage institution users, roles, approvals, and audit logs.',
    emailPlaceholder: 'admin@college.edu',
    icon: ShieldCheck,
  },
];

export function AuthPages() {
  const { signInWithPassword, signInWithOtp, activateInvite } = useAuth();

  const [selectedPortal, setSelectedPortal] = useState<Role>('STUDENT');
  const [screen, setScreen] = useState<AuthScreen>('login');
  const [email, setEmail] = useState('');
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

  const portal = PORTALS.find((p) => p.role === selectedPortal) ?? PORTALS[0];

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const resetMessages = () => {
    setError(null);
    setInfo(null);
  };

  const switchScreen = (next: AuthScreen) => {
    resetMessages();
    setCode('');
    setOtpSent(false);
    setResetSent(false);
    setSignupStep('form');
    setScreen(next);
  };

  const handlePortalSelect = (role: Role) => {
    setSelectedPortal(role);
    resetMessages();
    if (role !== 'STUDENT' && screen === 'signup') {
      setScreen('login');
    }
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
          : 'Unable to sign in right now. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async () => {
    if (!email.trim()) {
      setError('Please enter your institutional email address.');
      return;
    }
    resetMessages();
    setLoading(true);
    try {
      const res = await api.requestLoginOtp(email);
      setOtpSent(true);
      setResendIn(60);
      setInfo(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to send verification code.');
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
      setError(err instanceof ApiError ? err.message : 'Invalid or expired verification code.');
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
      setInfo(res.message);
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
      setError(err instanceof ApiError ? err.message : 'Account activation failed.');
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
      setResendIn(60);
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
      setScreen('login');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F6FA] px-4 py-8">
      <div className="mx-auto grid w-full max-w-[1040px] overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_24px_60px_-20px_rgba(15,23,42,0.16)] lg:grid-cols-12">
        {/* Left Brand Panel */}
        <div className="hero-navy-banner relative hidden flex-col justify-between p-10 text-white lg:col-span-5 lg:flex">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200">
                  Academic ERP
                </div>
                <div className="text-xl font-extrabold tracking-tight">CampusX</div>
              </div>
            </div>

            <h1 className="mt-12 text-[28px] font-bold leading-[1.2] tracking-tight">
              One platform.
              <br />
              Smarter campus.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-blue-100/80">
              Secure, unified access for Students, Faculty, Heads of Department, and College
              Administration.
            </p>

            <div className="mt-10 space-y-4">
              {[
                {
                  icon: Lock,
                  title: 'Role-Based Security',
                  desc: 'Strict access controls verified on every request.',
                },
                {
                  icon: Mail,
                  title: 'Email OTP Sign-In',
                  desc: 'Fast, passwordless verification sent straight to your inbox.',
                },
                {
                  icon: CheckCircle2,
                  title: 'Audited Academic Records',
                  desc: 'Real-time attendance, CIE marks, and HOD approvals.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-blue-100">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold text-white">{item.title}</div>
                      <div className="text-xs leading-relaxed text-blue-100/70">{item.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-white/10 pt-5 text-xs text-blue-100/60">
            © 2026 CampusX • Protected Academic Portal
          </div>
        </div>

        {/* Right Sign-In Panel */}
        <div className="flex flex-col justify-between p-7 sm:p-10 lg:col-span-7">
          <div>
            {/* Mobile logo */}
            <div className="mb-6 lg:hidden">
              <BrandLogo />
            </div>

            {/* 4 Role Portals */}
            <div>
              <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Select Portal
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PORTALS.map((p) => {
                  const Icon = p.icon;
                  const active = selectedPortal === p.role;
                  return (
                    <button
                      key={p.role}
                      type="button"
                      onClick={() => handlePortalSelect(p.role)}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-3 py-3 text-center transition-all ${
                        active
                          ? 'border-blue-600 bg-blue-50/80 text-blue-700 shadow-sm ring-1 ring-blue-600/20'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon className={`h-5 w-5 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                      <span className="text-xs font-bold">{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Heading */}
            <div className="mt-7">
              <h2 className="text-[22px] font-bold tracking-tight text-slate-900">
                {screen === 'login' && portal.heading}
                {screen === 'otp' && `${portal.label} Email OTP Sign In`}
                {screen === 'forgot' && 'Reset Password'}
                {screen === 'invite' && 'Activate Your Account'}
                {screen === 'signup' && 'Student Registration'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {screen === 'login' && portal.subtitle}
                {screen === 'otp' && 'Enter your email to receive a one-time 6-digit login code.'}
                {screen === 'forgot' && 'We will send a verification code to reset your password.'}
                {screen === 'invite' && 'Enter the invitation code sent by your administrator.'}
                {screen === 'signup' &&
                  (signupStep === 'form'
                    ? 'Register with your institutional details for Admin approval.'
                    : 'Enter the 6-digit verification code sent to your email.')}
              </p>
            </div>

            {/* Status Messages */}
            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
              >
                {error}
              </div>
            )}
            {info && (
              <div
                role="status"
                className="mt-5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{info}</span>
              </div>
            )}

            {/* SCREEN 1: Password Sign In */}
            {screen === 'login' && (
              <div className="mt-6 space-y-4">
                <form onSubmit={handlePasswordLogin} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="login-email"
                        name="email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={portal.emailPlaceholder}
                        className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="login-password"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchScreen('forgot')}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="login-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-60"
                  >
                    <span>{loading ? 'Signing in...' : `Sign In as ${portal.label}`}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200" />
                  </div>
                  <div className="relative flex justify-center">
                    <span className="bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      or
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => switchScreen('otp')}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <Mail className="h-4 w-4 text-slate-500" />
                  <span>Sign in with Email OTP</span>
                </button>
              </div>
            )}

            {/* SCREEN 2: Email OTP Sign In */}
            {screen === 'otp' && (
              <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="otp-email"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Email Address
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="otp-email"
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={portal.emailPlaceholder}
                      className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                    />
                    <button
                      type="button"
                      disabled={loading || !email || resendIn > 0}
                      onClick={handleRequestOtp}
                      className="h-11 shrink-0 rounded-xl border border-blue-200 bg-blue-50 px-4 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-60"
                    >
                      {resendIn > 0 ? `Resend (${resendIn}s)` : otpSent ? 'Resend Code' : 'Send Code'}
                    </button>
                  </div>
                </div>

                {otpSent && (
                  <>
                    <div>
                      <span className="mb-2 block text-xs font-semibold text-slate-700">
                        6-Digit Verification Code
                      </span>
                      <OtpInput value={code} onChange={setCode} disabled={loading} />
                    </div>
                    <button
                      type="submit"
                      disabled={loading || code.length !== 6}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                    >
                      <span>{loading ? 'Verifying...' : 'Verify & Sign In'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => switchScreen('login')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to password sign in</span>
                </button>
              </form>
            )}

            {/* SCREEN 3: Forgot / Reset Password */}
            {screen === 'forgot' && (
              <form
                onSubmit={resetSent ? handleResetPassword : handleForgotRequest}
                className="mt-6 space-y-4"
              >
                <div>
                  <label
                    htmlFor="reset-email"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Email Address
                  </label>
                  <input
                    id="reset-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={portal.emailPlaceholder}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>

                {resetSent && (
                  <>
                    <div>
                      <span className="mb-2 block text-xs font-semibold text-slate-700">
                        Verification Code
                      </span>
                      <OtpInput value={code} onChange={setCode} disabled={loading} />
                    </div>
                    <div>
                      <label
                        htmlFor="reset-password"
                        className="mb-1.5 block text-xs font-semibold text-slate-700"
                      >
                        New Password
                      </label>
                      <input
                        id="reset-password"
                        name="newPassword"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                      />
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-11 w-full items-center justify-center rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                >
                  {loading
                    ? 'Please wait...'
                    : resetSent
                      ? 'Update Password'
                      : 'Send Reset Code'}
                </button>

                <button
                  type="button"
                  onClick={() => switchScreen('login')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to sign in</span>
                </button>
              </form>
            )}

            {/* SCREEN 4: Accept Invite */}
            {screen === 'invite' && (
              <form onSubmit={handleAcceptInvite} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="invite-email"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Email Address
                  </label>
                  <input
                    id="invite-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={portal.emailPlaceholder}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
                <div>
                  <span className="mb-2 block text-xs font-semibold text-slate-700">
                    Invitation Code
                  </span>
                  <OtpInput value={code} onChange={setCode} disabled={loading} />
                </div>
                <div>
                  <label
                    htmlFor="invite-password"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Create Password
                  </label>
                  <input
                    id="invite-password"
                    name="newPassword"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || code.length !== 6}
                  className="flex h-11 w-full items-center justify-center rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                >
                  {loading ? 'Activating...' : 'Activate Account & Sign In'}
                </button>

                <button
                  type="button"
                  onClick={() => switchScreen('login')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to sign in</span>
                </button>
              </form>
            )}

            {/* SCREEN 5: Student Self-Registration */}
            {screen === 'signup' && (
              <form
                onSubmit={signupStep === 'form' ? handleSignupSubmit : handleSignupVerify}
                className="mt-6 space-y-3.5"
              >
                {signupStep === 'form' ? (
                  <>
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="signup-name"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Full Name
                        </label>
                        <input
                          id="signup-name"
                          name="fullName"
                          type="text"
                          required
                          autoComplete="name"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Your full name"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="signup-email"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Email Address
                        </label>
                        <input
                          id="signup-email"
                          name="email"
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="student@college.edu"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="signup-admission"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Admission Number
                        </label>
                        <input
                          id="signup-admission"
                          name="admissionNo"
                          type="text"
                          required
                          value={admissionNo}
                          onChange={(e) => setAdmissionNo(e.target.value)}
                          placeholder="e.g. ADM-2026-01"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="signup-roll"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Roll Number <span className="font-normal text-slate-400">(optional)</span>
                        </label>
                        <input
                          id="signup-roll"
                          name="rollNumber"
                          type="text"
                          value={rollNumber}
                          onChange={(e) => setRollNumber(e.target.value)}
                          placeholder="e.g. 24"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="signup-password"
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Create Password
                      </label>
                      <input
                        id="signup-password"
                        name="newPassword"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <span className="mb-2 block text-xs font-semibold text-slate-700">
                      6-Digit Email Verification Code
                    </span>
                    <OtpInput value={code} onChange={setCode} disabled={loading} />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || (signupStep === 'verify' && code.length !== 6)}
                  className="flex h-11 w-full items-center justify-center rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                >
                  {loading
                    ? 'Please wait...'
                    : signupStep === 'form'
                      ? 'Create Student Account'
                      : 'Verify Email'}
                </button>

                <button
                  type="button"
                  onClick={() => switchScreen('login')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to sign in</span>
                </button>
              </form>
            )}
          </div>

          {/* Clean Footer Links */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-3">
              {selectedPortal === 'STUDENT' && screen !== 'signup' && (
                <button
                  type="button"
                  onClick={() => switchScreen('signup')}
                  className="font-semibold text-blue-600 hover:text-blue-700"
                >
                  New student? Register
                </button>
              )}
              {screen !== 'invite' && (
                <button
                  type="button"
                  onClick={() => switchScreen('invite')}
                  className="font-medium text-slate-600 hover:text-slate-900"
                >
                  Have an invite code?
                </button>
              )}
            </div>
            <span className="text-[11px] text-slate-400">Encrypted session</span>
          </div>
        </div>
      </div>
    </div>
  );
}
