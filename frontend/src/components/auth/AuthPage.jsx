import React, { useState } from 'react';
import { ShieldCheck, Lock, UserPlus, LogIn, CheckCircle2, FileCheck2, Eye, EyeOff } from 'lucide-react';
import { api, setAuthToken } from '../../api/client';
import ThemeToggle from '../layout/ThemeToggle';

export default function AuthPage({ onAuthenticated, themeMode, onChangeTheme }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  // Registration state
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [requestedRole, setRequestedRole] = useState('Viewer');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.login(identifier, password);
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.register({
        full_name: fullName,
        email: regEmail,
        department: department || 'Compliance Operations',
        password: regPassword,
        requested_role: requestedRole,
      });
      setSuccess(res.message);
      setFullName('');
      setRegEmail('');
      setDepartment('');
      setRegPassword('');
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const inputCls =
    'w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 transition';

  return (
    <div className="app-canvas flex flex-col text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Minimal Header */}
      <header className="px-6 py-4 flex items-center justify-between border-b border-brand-200 dark:border-brand-900/70 bg-white/80 dark:bg-brand-950 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-600 text-white font-extrabold flex items-center justify-center shadow-md">
            DF
          </div>
          <div>
            <p className="text-sm font-extrabold tracking-wide text-slate-900 dark:text-white">
              DOCU-FLOW COMPLIANCE HUB
            </p>
            <p className="text-[11px] text-slate-500 dark:text-brand-200">
              Enterprise Regulatory Document &amp; Trigger Governance Platform
            </p>
          </div>
        </div>
        <ThemeToggle themeMode={themeMode} onChange={onChangeTheme} />
      </header>

      {/* Main Split Card */}
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 rounded-3xl overflow-hidden shadow-2xl border border-brand-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {/* Left Hero Panel (Header Purple Gradient) */}
          <div className="relative p-10 flex flex-col justify-between bg-gradient-to-br from-brand-700 via-brand-800 to-brand-950 text-white overflow-hidden">
            <div className="space-y-5 relative z-10">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold backdrop-blur">
                <ShieldCheck className="w-4 h-4 text-brand-200" />
                Zero-Trust Role-Based Access Control
              </div>
              <h1 className="text-3xl font-extrabold leading-tight">
                Welcome to DOCU-FLOW Compliance Hub
              </h1>
              <p className="text-sm text-brand-100 leading-relaxed">
                Manage healthcare Trigger Grid Matrices, Medicare &amp; Medicaid letter inventories, and run 100% local confidential Draftable-style Word comparisons — all secured behind Admin-authorized access.
              </p>

              <div className="space-y-3 pt-2 text-xs text-brand-100">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  <span><strong>New to the platform?</strong> Register your account below and your Administrator will approve your role &amp; module permissions.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <FileCheck2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  <span><strong>100% Local Privacy:</strong> Word (.docx) redline comparisons execute strictly in memory with zero external data transfer.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  <span><strong>Granular Authorization:</strong> Admins control exactly which tabs, edits, uploads, and exports each user can access.</span>
                </div>
              </div>
            </div>

            <div className="pt-8 relative z-10 border-t border-white/15 mt-8">
              <p className="text-[11px] text-brand-200 font-medium">
                Default Admin Credentials (for first-time setup):
              </p>
              <p className="text-xs font-mono mt-1 text-white">
                ID: <strong>ADMIN-001</strong> (or clara.admin@docuflow.com) &nbsp;•&nbsp; Password: <strong>Admin@2026</strong>
              </p>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="p-8 sm:p-10 flex flex-col justify-center">
            {/* Switch Tabs */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setSuccess('');
                }}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition ${
                  mode === 'login'
                    ? 'bg-brand-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" /> Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setSuccess('');
                }}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition ${
                  mode === 'register'
                    ? 'bg-brand-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" /> Register Account
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-200 text-xs font-medium">
                {error}
              </div>
            )}
            {success && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-medium">
                {success}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">Sign in to your workspace</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Enter your Admin ID (e.g. ADMIN-001) or registered email address.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
                    Email or User / Admin ID
                  </label>
                  <input
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="ADMIN-001 or name@company.com"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      required
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className={`${inputCls} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-brand-600"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl text-sm font-bold bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white shadow-md transition"
                >
                  {loading ? 'Authenticating...' : 'Sign In Securely'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">Request tool access</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Create your account. An Admin will review and grant role-based module permissions.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Full Name</label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Jordan Lee"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Department</label>
                    <input
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="e.g. Regulatory QA"
                      className={inputCls}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Work Email</label>
                  <input
                    required
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@company.com"
                    className={inputCls}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Password (min 6 chars)</label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="••••••••"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Requested Role</label>
                    <select
                      value={requestedRole}
                      onChange={(e) => setRequestedRole(e.target.value)}
                      className={inputCls}
                    >
                      <option value="Viewer">Viewer (Read-Only)</option>
                      <option value="Editor">Editor (Authoring &amp; Diff)</option>
                      <option value="Admin">Admin (Requires Approval)</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl text-sm font-bold bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white shadow-md transition"
                >
                  {loading ? 'Submitting Request...' : 'Register for Admin Authorization'}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
