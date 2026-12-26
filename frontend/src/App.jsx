import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  FolderOpen,
  Filter,
  GitCompare,
  Activity,
  ShieldCheck,
  LogOut,
  Users,
} from 'lucide-react';
import ThemeToggle from './components/ThemeToggle';
import GlobalSearch from './components/GlobalSearch';
import AuthPage from './components/AuthPage';
import AdminAccessPanel from './components/AdminAccessPanel';
import ExecutiveDashboard from './components/ExecutiveDashboard';
import ExceptionTriggerMatrix from './components/ExceptionTriggerMatrix';
import WordingAnalysisCompare from './components/WordingAnalysisCompare';
import RepositoryDirectory from './components/RepositoryDirectory';
import AuditLogsTab from './components/AuditLogsTab';
import { api, getAuthToken, setAuthToken } from './api/client';

const ALL_TABS = [
  { id: 'dashboard', label: 'Executive Dashboard', icon: LayoutDashboard, perm: 'dashboard' },
  { id: 'repository', label: 'Repository Directory', icon: FolderOpen, perm: 'repository' },
  { id: 'matrix', label: 'Exception Trigger Matrix', icon: Filter, perm: 'matrix' },
  { id: 'compare', label: 'Wording Analysis & Compare', icon: GitCompare, perm: 'compare' },
  { id: 'audit', label: 'Audit Trail', icon: Activity, perm: 'audit' },
  { id: 'access', label: 'Access Control', icon: Users, adminOnly: true },
];

export default function App() {
  const [themeMode, setThemeMode] = useState(() => {
    const saved = localStorage.getItem('docuflow_theme_v3');
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'light';
  });
  const [authChecking, setAuthChecking] = useState(true);
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [apiStatus, setApiStatus] = useState('checking');
  const [navParams, setNavParams] = useState({});

  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const shouldBeDark = themeMode === 'dark' || (themeMode === 'system' && mq.matches);
      if (shouldBeDark) root.classList.add('dark');
      else root.classList.remove('dark');
    };

    applyTheme();
    localStorage.setItem('docuflow_theme_v3', themeMode);

    if (themeMode === 'system') {
      mq.addEventListener('change', applyTheme);
      return () => mq.removeEventListener('change', applyTheme);
    }
  }, [themeMode]);

  useEffect(() => {
    api
      .health()
      .then(() => setApiStatus('online'))
      .catch(() => setApiStatus('offline'));

    const existingToken = getAuthToken();
    if (!existingToken) {
      setAuthChecking(false);
      return;
    }
    api
      .getSession()
      .then((res) => {
        setUser(res.user);
      })
      .catch(() => {
        setAuthToken('');
        setUser(null);
      })
      .finally(() => setAuthChecking(false));
  }, []);

  const allowedTabs = user
    ? ALL_TABS.filter((t) => {
        if (t.adminOnly) return user.role === 'Admin';
        if (user.role === 'Admin') return true;
        if (t.id === 'matrix') {
          return user.permissions.includes('matrix') || user.permissions.includes('letters');
        }
        return user.permissions.includes(t.perm);
      })
    : [];

  useEffect(() => {
    if (user && allowedTabs.length > 0 && !allowedTabs.some((t) => t.id === activeTab)) {
      setActiveTab(allowedTabs[0].id);
    }
  }, [user, allowedTabs.length]);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore network error on sign-out
    }
    setAuthToken('');
    setUser(null);
    setActiveTab('dashboard');
  };

  const handleNavigate = (tabId, params = {}) => {
    if (!allowedTabs.some((t) => t.id === tabId)) return;
    setNavParams(params);
    setActiveTab(tabId);
  };

  const handleOpenCompareForDoc = (docId) => {
    if (!allowedTabs.some((t) => t.id === 'compare')) return;
    setNavParams({ uploadDocId: docId });
    setActiveTab('compare');
  };

  if (authChecking) {
    return (
      <div className="app-canvas flex items-center justify-center text-sm font-semibold text-brand-700 dark:text-brand-300">
        Verifying session...
      </div>
    );
  }

  // First page is always the modern Auth / Registration screen when unauthenticated
  if (!user) {
    return (
      <AuthPage
        themeMode={themeMode}
        onChangeTheme={setThemeMode}
        onAuthenticated={(u) => {
          setUser(u);
          setActiveTab(u.permissions?.includes('matrix') ? 'matrix' : u.permissions?.[0] || 'dashboard');
        }}
      />
    );
  }

  const actorRole = user.role;

  return (
    <div className="app-canvas text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Header (Purple Header Accent) */}
      <header className="border-b border-brand-200 dark:border-brand-800/80 bg-white dark:bg-brand-950 sticky top-0 z-30 shadow-sm">
        <div className="max-w-[1440px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-brand-600 text-white font-extrabold flex items-center justify-center shadow-sm">
              DF
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-wide text-slate-900 dark:text-white">
                DOCU-FLOW COMPLIANCE HUB
              </h1>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-brand-200">
                <span>FastAPI + React</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      apiStatus === 'online'
                        ? 'bg-emerald-500'
                        : apiStatus === 'offline'
                        ? 'bg-red-500'
                        : 'bg-amber-400'
                    }`}
                  />
                  {apiStatus === 'online' ? 'API Connected' : apiStatus === 'offline' ? 'API Offline' : 'Connecting...'}
                </span>
              </div>
            </div>
          </div>

          {/* Global Search */}
          <div className="order-3 lg:order-2 w-full lg:w-auto lg:flex-1 lg:max-w-md">
            <GlobalSearch onNavigate={handleNavigate} />
          </div>

          {/* Authenticated User Pill + Theme Toggle + Sign Out */}
          <div className="order-2 lg:order-3 flex items-center gap-2">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-900 border border-brand-200 dark:border-brand-700">
              <ShieldCheck className="w-3.5 h-3.5 text-brand-600 dark:text-brand-300" />
              <div className="text-[11px] leading-tight">
                <span className="font-bold text-slate-900 dark:text-white">{user.full_name}</span>
                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-brand-600 text-white text-[9px] font-bold uppercase">
                  {user.role}
                </span>
              </div>
            </div>
            <ThemeToggle themeMode={themeMode} onChange={setThemeMode} />
            <button
              onClick={handleLogout}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold border border-slate-300 dark:border-brand-700 bg-white dark:bg-brand-900 text-slate-700 dark:text-brand-100 hover:bg-red-50 hover:text-red-600 hover:border-red-300 transition"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs (Filtered by Admin-Authorized Permissions) */}
        <nav className="max-w-[1440px] mx-auto px-4 flex gap-2 pb-3 overflow-x-auto">
          {allowedTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                  active
                    ? 'bg-brand-600 text-white shadow'
                    : 'bg-slate-100 text-slate-700 dark:bg-brand-900/70 dark:text-brand-100 hover:bg-brand-100 dark:hover:bg-brand-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="max-w-[1440px] mx-auto px-4 py-6">
        {allowedTabs.length === 0 ? (
          <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] text-center">
            <h2 className="text-lg font-bold mb-2">No Modules Authorized Yet</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your account is active, but an Administrator has not assigned any module permissions yet.
            </p>
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <ExecutiveDashboard onNavigate={handleNavigate} actorRole={actorRole} />
            )}
            {activeTab === 'repository' && (
              <RepositoryDirectory
                initialFilters={navParams}
                onClearInitialFilters={() => setNavParams({})}
                actorRole={actorRole}
                onOpenCompare={handleOpenCompareForDoc}
              />
            )}
            {activeTab === 'matrix' && (
              <ExceptionTriggerMatrix
                initialFilters={navParams}
                onClearInitialFilters={() => setNavParams({})}
                actorRole={actorRole}
                onOpenCompare={handleOpenCompareForDoc}
              />
            )}
            {activeTab === 'compare' && (
              <WordingAnalysisCompare
                initialParams={navParams}
                onClearInitialParams={() => setNavParams({})}
                actorRole={actorRole}
              />
            )}
            {activeTab === 'audit' && <AuditLogsTab />}
            {activeTab === 'access' && user.role === 'Admin' && (
              <AdminAccessPanel currentUser={user} />
            )}
          </>
        )}
      </main>
    </div>
  );
}
