import React, { useState } from 'react';
import { Compass, Lock } from 'lucide-react';
import { apiRequest, ApiError, setAuthToken } from '../lib/api';
import type { AuthUser, UserProfile } from '../types';

interface AuthPanelProps {
  initialMode?: 'login' | 'register';
  contextMessage?: string;
  onAuthenticated: (payload: {
    token: string;
    user: AuthUser;
    profile: UserProfile | null;
    profile_complete: boolean;
  }) => void;
}

export const AuthPanel: React.FC<AuthPanelProps> = ({
  initialMode = 'login',
  contextMessage,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [regTerms, setRegTerms] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regBusy, setRegBusy] = useState(false);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: AuthUser;
        profile: UserProfile | null;
        profile_complete: boolean;
      }>('/api/auth/login', {
        method: 'POST',
        body: { email: loginEmail, password: loginPassword },
      });
      setAuthToken(res.token);
      onAuthenticated(res);
    } catch (err) {
      setLoginError(err instanceof ApiError ? err.message : 'Unable to sign in.');
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleDemoLogin() {
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: AuthUser;
        profile: UserProfile | null;
        profile_complete: boolean;
      }>('/api/auth/login', {
        method: 'POST',
        body: { email: 'citizen.demo@setu.example', password: 'SetuDemo@2026' },
      });
      setAuthToken(res.token);
      onAuthenticated(res);
    } catch (err) {
      setLoginError(err instanceof ApiError ? err.message : 'Unable to open demo account.');
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setRegError(null);
    if (regPassword !== regConfirm) {
      setRegError('Passwords do not match.');
      return;
    }
    if (!regTerms) {
      setRegError('Please accept the terms and conditions to register.');
      return;
    }
    setRegBusy(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: AuthUser;
        profile: UserProfile | null;
        profile_complete: boolean;
      }>('/api/auth/register', {
        method: 'POST',
        body: {
          full_name: regName,
          email: regEmail,
          password: regPassword,
          confirm_password: regConfirm,
          accepted_terms: regTerms,
        },
      });
      setAuthToken(res.token);
      onAuthenticated(res);
    } catch (err) {
      setRegError(err instanceof ApiError ? err.message : 'Registration failed.');
    } finally {
      setRegBusy(false);
    }
  }

  return (
    <div className="max-w-md mx-auto py-4">
      <div className="bg-white border border-slate-200 rounded-xl p-7 space-y-6">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488]">
            <Lock className="w-3.5 h-3.5" />
            SETU Citizen Account
          </div>
          <h1 className="text-xl font-bold text-[#0B192C] mt-1">
            {mode === 'login' ? 'Sign in to SETU' : 'Create a Citizen Account'}
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            {contextMessage ||
              'Save your financial profile, track eligible schemes on your dashboard, and store recommendation history.'}
          </p>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setRegError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-white text-[#0B192C] shadow-xs' : 'text-slate-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setLoginError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'register' ? 'bg-white text-[#0B192C] shadow-xs' : 'text-slate-600'
            }`}
          >
            Register
          </button>
        </div>

        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            {loginError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {loginError}
              </div>
            )}

            <div>
              <label htmlFor="auth-login-email" className="block text-xs font-medium text-slate-700 mb-1">
                Email address
              </label>
              <input
                id="auth-login-email"
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="auth-login-pass" className="block text-xs font-medium text-slate-700 mb-1">
                Password
              </label>
              <input
                id="auth-login-pass"
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {loginBusy ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="space-y-4">
            {regError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {regError}
              </div>
            )}

            <div>
              <label htmlFor="auth-reg-name" className="block text-xs font-medium text-slate-700 mb-1">
                Full name
              </label>
              <input
                id="auth-reg-name"
                type="text"
                required
                minLength={2}
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="e.g., Ramesh Patil"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="auth-reg-email" className="block text-xs font-medium text-slate-700 mb-1">
                Email address
              </label>
              <input
                id="auth-reg-email"
                type="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="ramesh.patil@example.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="auth-reg-pass" className="block text-xs font-medium text-slate-700 mb-1">
                Password
              </label>
              <input
                id="auth-reg-pass"
                type="password"
                required
                minLength={8}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Min 8 chars with letters & numbers"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="auth-reg-confirm" className="block text-xs font-medium text-slate-700 mb-1">
                Confirm password
              </label>
              <input
                id="auth-reg-confirm"
                type="password"
                required
                minLength={8}
                value={regConfirm}
                onChange={(e) => setRegConfirm(e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={regTerms}
                onChange={(e) => setRegTerms(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-[#1B4FD8]"
              />
              <span>
                I accept the SETU terms and understand that scheme eligibility does not guarantee final bank approval.
              </span>
            </label>

            <button
              type="submit"
              disabled={regBusy}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {regBusy ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>
        )}

        <div className="pt-4 border-t border-slate-200 space-y-2">
          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={loginBusy}
            className="w-full py-2.5 px-4 text-xs font-semibold text-[#0B192C] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Compass className="w-4 h-4 text-[#0D9488]" />
            Try Bagalkote Demo Citizen Account
          </button>
          <p className="text-[11px] text-slate-500 text-center font-mono-num">
            citizen.demo@setu.example / SetuDemo@2026
          </p>
        </div>
      </div>
    </div>
  );
};
