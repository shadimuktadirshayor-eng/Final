import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signInWithPopup } from 'firebase/auth';
import { AlertCircle, CheckCircle2, KeyRound, Languages, Loader2, Shield } from 'lucide-react';
import { AuthUser, MemberProfile, useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { apiFetch } from '../lib/api';
import { firebaseAuth, googleAuthProvider } from '../lib/firebase';
import { tDict } from '../i18n/translations';

export const LoginPage: React.FC = () => {
  const { lang, toggleLang } = useLang();
  const {
    needsAdminSetup,
    authenticated,
    user,
    organization,
    setSessionFromAuthResponse,
  } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [showAdminSetup, setShowAdminSetup] = useState(needsAdminSetup);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const redirectForRole = (role: string) => {
    if (['SUPER_ADMIN', 'ADMIN', 'HR_MANAGER', 'STAFF_MANAGER'].includes(role)) {
      navigate('/admin', { replace: true });
    } else if (role === 'STAFF') {
      navigate('/staff', { replace: true });
    } else {
      navigate('/reporter', { replace: true });
    }
  };

  if (authenticated && user && !submitting) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-xl p-8 text-center space-y-4 shadow-xs">
          <CheckCircle2 className="w-10 h-10 text-[#059669] mx-auto" />
          <h1 className="text-2xl font-bold text-[#0F172A]">
            {lang === 'bn' ? 'আপনি ইতিমধ্যে লগইন করেছেন' : 'Already Signed In'}
          </h1>
          <p className="text-sm text-[#475569]">
            {user.fullName} ({user.role})
          </p>
          <button
            type="button"
            onClick={() => redirectForRole(user.role)}
            style={{ backgroundColor: 'var(--org-primary, #0F172A)' }}
            className="w-full py-2.5 px-4 text-white text-sm font-semibold rounded-md hover:opacity-90 cursor-pointer"
          >
            {tDict.nav.dashboard[lang]}
          </button>
        </div>
      </div>
    );
  }

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError(
        lang === 'bn'
          ? 'অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা দিন।'
          : 'Please enter a valid email address.'
      );
      return;
    }
    if (!password) {
      setError(
        lang === 'bn'
          ? 'অনুগ্রহ করে আপনার পাসওয়ার্ড দিন।'
          : 'Please enter your password.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiFetch<{
        user: AuthUser;
        memberType?: 'STAFF' | 'REPORTER' | null;
        memberProfile?: MemberProfile | null;
        token: string;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: trimmedEmail, password }),
      });

      setSessionFromAuthResponse(data);
      setSuccessMsg(
        lang === 'bn'
          ? 'লগইন সফল হয়েছে! ড্যাশবোর্ডে নিয়ে যাওয়া হচ্ছে...'
          : 'Signed in successfully! Redirecting to your workspace...'
      );
      setTimeout(() => redirectForRole(data.user.role), 200);
    } catch (err: unknown) {
      const eObj = err as Error & { errorBn?: string };
      setError(lang === 'bn' ? eObj.errorBn || eObj.message : eObj.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const result = await signInWithPopup(firebaseAuth, googleAuthProvider);
      const idToken = await result.user.getIdToken();
      const data = await apiFetch<{
        user: AuthUser;
        memberType?: 'STAFF' | 'REPORTER' | null;
        memberProfile?: MemberProfile | null;
        token: string;
      }>('/api/auth/firebase', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      setSessionFromAuthResponse(data);
      redirectForRole(data.user.role);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Google sign-in could not be completed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: recoveryEmail.trim().toLowerCase(),
          recoveryCode: recoveryCode.trim().toUpperCase(),
          newPassword,
        }),
      });
      setSuccessMsg(
        lang === 'bn'
          ? 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
          : 'Password updated successfully. Please sign in with your new password.'
      );
      setShowRecovery(false);
      setEmail(recoveryEmail.trim().toLowerCase());
      setRecoveryCode('');
      setNewPassword('');
    } catch (err: unknown) {
      const eObj = err as Error & { errorBn?: string };
      setError(lang === 'bn' ? eObj.errorBn || eObj.message : eObj.message || 'Reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const data = await apiFetch<{ user: AuthUser; token: string }>('/api/auth/bootstrap-admin', {
        method: 'POST',
        body: JSON.stringify({
          fullName: adminName,
          email: adminEmail,
          password: adminPassword,
        }),
      });
      setSessionFromAuthResponse(data);
      redirectForRole(data.user.role);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const brandName =
    lang === 'bn'
      ? organization?.orgNameBn || tDict.brandFallback.bn
      : organization?.orgNameEn || tDict.brandFallback.en;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link to="/" className="text-lg font-bold text-[#0F172A] truncate max-w-xs sm:max-w-md">
          {brandName}
        </Link>
        <button
          type="button"
          onClick={toggleLang}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F1F5F9] cursor-pointer"
        >
          <Languages className="w-3.5 h-3.5" />
          <span>{lang === 'bn' ? 'English' : 'বাংলা'}</span>
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="max-w-md w-full space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 space-y-6 shadow-xs">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-bold text-[#0F172A]">
                {showRecovery
                  ? lang === 'bn'
                    ? 'রিকভারি কোড দিয়ে পাসওয়ার্ড রিসেট'
                    : 'Reset Password with Recovery Code'
                  : tDict.auth.loginTitle[lang]}
              </h1>
              <p className="text-xs sm:text-sm text-[#64748B]">
                {showRecovery
                  ? lang === 'bn'
                    ? 'প্রশাসক প্রদত্ত ১-বারের রিকভারি কোড ব্যবহার করে নতুন পাসওয়ার্ড সেট করুন।'
                    : 'Use the one-time recovery code issued by an administrator to set a new password.'
                  : tDict.auth.loginSubtitle[lang]}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-xs sm:text-sm text-[#991B1B]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="flex items-start gap-2.5 p-3.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] text-xs sm:text-sm text-[#065F46]"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {showRecovery ? (
              <form onSubmit={handlePasswordReset} className="space-y-4">
                <input
                  type="email"
                  required
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  placeholder={tDict.auth.emailLabel[lang]}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
                />
                <input
                  type="text"
                  required
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  placeholder={lang === 'bn' ? 'অ্যাডমিন প্রদত্ত রিকভারি কোড' : 'Admin Recovery Code'}
                  className="w-full px-3.5 py-2.5 text-sm font-mono-num uppercase border border-[#CBD5E1] rounded-md"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={lang === 'bn' ? 'নতুন পাসওয়ার্ড (৮+ অক্ষর)' : 'New Password (min 8 chars)'}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  style={{ backgroundColor: 'var(--org-accent, #0F766E)' }}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white rounded-md hover:opacity-90 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{lang === 'bn' ? 'পাসওয়ার্ড আপডেট করুন' : 'Update Password'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRecovery(false)}
                  className="w-full text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  {lang === 'bn' ? 'লগইনে ফিরে যান' : 'Back to Sign In'}
                </button>
              </form>
            ) : (
              <>
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="login-email" className="block text-xs font-semibold text-[#334155]">
                      {tDict.auth.emailLabel[lang]}
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@organization.org"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#0F766E]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="login-password" className="block text-xs font-semibold text-[#334155]">
                        {tDict.auth.passwordLabel[lang]}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setShowRecovery(true);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>{lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Use recovery code'}</span>
                      </button>
                    </div>
                    <input
                      id="login-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#0F766E]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    style={{ backgroundColor: 'var(--org-accent, #0F766E)' }}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white rounded-md hover:opacity-90 disabled:opacity-60 transition-opacity flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{submitting ? tDict.auth.loggingIn[lang] : tDict.auth.loginButton[lang]}</span>
                  </button>
                </form>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-[#E2E8F0]" />
                  <span className="shrink mx-3 text-xs text-[#64748B]">
                    {lang === 'bn' ? 'অথবা' : 'OR'}
                  </span>
                  <div className="flex-grow border-t border-[#E2E8F0]" />
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleGoogleSignIn}
                  className="w-full py-2.5 px-4 text-sm font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                >
                  {tDict.auth.googleBtn[lang]}
                </button>
              </>
            )}

            <div className="pt-3 border-t border-[#E2E8F0] text-center text-xs text-[#64748B] space-y-2">
              <p>{tDict.auth.noAccount[lang]}</p>
              <div className="flex items-center justify-center gap-4">
                <Link to="/register/staff" className="font-semibold text-[#0F766E] hover:underline">
                  {tDict.auth.registerStaffLink[lang]}
                </Link>
                <span>·</span>
                <Link to="/register/reporter" className="font-semibold text-[#0F172A] hover:underline">
                  {tDict.auth.registerReporterLink[lang]}
                </Link>
              </div>
            </div>
          </div>

          {needsAdminSetup && (
            <div className="bg-white border border-[#CBD5E1] rounded-xl p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                  <Shield className="w-4 h-4 text-[#0F766E]" />
                  <span>{tDict.auth.setupAdminTitle[lang]}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdminSetup(!showAdminSetup)}
                  className="text-xs font-semibold text-[#0F766E] underline cursor-pointer"
                >
                  {showAdminSetup
                    ? lang === 'bn'
                      ? 'বন্ধ করুন'
                      : 'Hide'
                    : lang === 'bn'
                    ? 'সেটআপ খুলুন'
                    : 'Configure'}
                </button>
              </div>
              <p className="text-xs text-[#64748B] leading-relaxed">{tDict.auth.setupAdminDesc[lang]}</p>

              {showAdminSetup && (
                <form onSubmit={handleBootstrapAdmin} className="space-y-3 pt-1">
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder={lang === 'bn' ? 'প্রশাসকের পূর্ণ নাম' : 'Administrator Full Name'}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder={lang === 'bn' ? 'সুপার অ্যাডমিন ইমেইল' : 'Super Admin Email'}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder={lang === 'bn' ? 'শক্তিশালী পাসওয়ার্ড (৮+ অক্ষর)' : 'Strong Password (8+ chars)'}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    style={{ backgroundColor: 'var(--org-primary, #0F172A)' }}
                    className="w-full py-2.5 px-4 text-xs font-semibold text-white rounded-md hover:opacity-90 cursor-pointer"
                  >
                    {tDict.auth.setupAdminBtn[lang]}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
