import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Plus,
  X,
  Clock,
  Ticket,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { api } from '../../api/client';
import UserMetricCard from './UserMetricCard';
import TrackerSyncModal from './TrackerSyncModal';

const SERIES_COLORS = ['#7F56D9', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444'];
const ERROR_TYPE_COLORS = {
  'Naming Convention': '#7F56D9',
  Content: '#EF4444',
  Trigger: '#F59E0B',
  Translation: '#0EA5E9',
  Formatting: '#10B981',
  Other: '#64748B',
};

const TOOLTIP_PROPS = {
  contentStyle: {
    backgroundColor: '#1E1B2E',
    border: '1px solid #7F56D9',
    borderRadius: '10px',
    color: '#F8FAFC',
    fontSize: '12px',
  },
  labelStyle: { color: '#E9D7FE', fontWeight: 700, marginBottom: '4px' },
  itemStyle: { color: '#FFFFFF' },
};

function currentMonthStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default function PerformanceDashboard({ user }) {
  const [month, setMonth] = useState(currentMonthStr());
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [users, setUsers] = useState([]);
  const [monthly, setMonthly] = useState(null);
  const [trend, setTrend] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [errors, setErrors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState('');
  const [syncOpen, setSyncOpen] = useState(false);
  const [logErrOpen, setLogErrOpen] = useState(false);
  const [newErr, setNewErr] = useState({
    user_id: '',
    error_type: 'Content',
    severity: 'Medium',
    description: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrMsg('');
    try {
      const uid = selectedUserId || undefined;
      const [uList, mData, tData, tkList, erList] = await Promise.all([
        api.getPerformanceUsers(),
        api.getPerformanceMonthly({ month, user_id: uid }),
        api.getPerformanceTrend({ months: 6, user_id: uid }),
        api.getPerformanceTickets({ month, user_id: uid }),
        api.getPerformanceErrors({ month, user_id: uid }),
      ]);
      setUsers(uList);
      setMonthly(mData);
      setTrend(tData);
      setTickets(tkList);
      setErrors(erList);
      setNewErr((prev) => ({
        ...prev,
        user_id: prev.user_id || (uList[0]?.id ? String(uList[0].id) : ''),
      }));
    } catch (e) {
      setErrMsg(e.message || 'Unable to load performance metrics.');
    } finally {
      setLoading(false);
    }
  }, [month, selectedUserId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // 60s background refresh + immediate refresh on live tracker sync
  useEffect(() => {
    const timer = window.setInterval(loadData, 60000);
    const onSynced = () => loadData();
    window.addEventListener('tracker-synced', onSynced);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('tracker-synced', onSynced);
    };
  }, [loadData]);

  const userNames = useMemo(
    () => Array.from(new Set(trend.map((p) => p.user_name))),
    [trend]
  );

  const ticketsTrendData = useMemo(() => {
    const map = {};
    trend.forEach((p) => {
      if (!map[p.month]) map[p.month] = { month: p.month };
      map[p.month][p.user_name] = p.tickets_completed;
    });
    return Object.values(map).sort((a, b) => a.month.localeCompare(b.month));
  }, [trend]);

  const errorRateTrendData = useMemo(() => {
    const map = {};
    trend.forEach((p) => {
      if (!map[p.month]) map[p.month] = { month: p.month };
      map[p.month][p.user_name] = p.error_rate_percent;
    });
    return Object.values(map).sort((a, b) => a.month.localeCompare(b.month));
  }, [trend]);

  const errorsByTypeData = useMemo(() => {
    const types = Object.keys(ERROR_TYPE_COLORS);
    return (monthly?.users || []).map((u) => {
      const row = { name: u.user_name.split(' ')[0] };
      types.forEach((t) => {
        row[t] = u.errors_by_type?.[t] || 0;
      });
      return row;
    });
  }, [monthly]);

  const handleResolveError = async (id) => {
    try {
      await api.resolvePerformanceError(id);
      await loadData();
    } catch (e) {
      setErrMsg(e.message || 'Failed to resolve error.');
    }
  };

  const handleCreateError = async (e) => {
    e.preventDefault();
    try {
      await api.createPerformanceError({
        user_id: Number(newErr.user_id),
        error_type: newErr.error_type,
        severity: newErr.severity,
        description: newErr.description,
      });
      setLogErrOpen(false);
      setNewErr((prev) => ({ ...prev, description: '' }));
      await loadData();
    } catch (err) {
      setErrMsg(err.message || 'Failed to log error.');
    }
  };

  const totals = monthly?.team_totals || {};

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-brand-600 dark:text-brand-400" />
            Person-Wise Monthly Performance Dashboard
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track processed tickets, cycle time, on-time delivery, and error rates per analyst. Auto-refreshes every 60s.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 px-3 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          <select
            value={selectedUserId || ''}
            onChange={(e) => setSelectedUserId(e.target.value ? Number(e.target.value) : null)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 px-3 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="">All Team Members ({users.length})</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setLogErrOpen(true)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700 bg-brand-50 dark:bg-brand-900/40 text-brand-700 dark:text-brand-200 hover:bg-brand-100"
          >
            <Plus className="w-3.5 h-3.5" />
            Log Error
          </button>
          <button
            type="button"
            onClick={() => setSyncOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync Tracker
          </button>
        </div>
      </div>

      {errMsg && (
        <div className="p-3 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
          {errMsg}
        </div>
      )}

      {/* Team KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Tickets Completed
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            {totals.tickets_completed ?? 0}
          </div>
          <div className="text-[11px] text-slate-500">
            Open: {totals.tickets_open ?? 0} · In Prog: {totals.tickets_in_progress ?? 0}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
            <Clock className="w-3.5 h-3.5 text-brand-500" /> Team Work Hours
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            {((totals.total_work_minutes ?? 0) / 60).toFixed(1)}h
          </div>
          <div className="text-[11px] text-slate-500">{totals.total_work_minutes ?? 0} total minutes</div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" /> Total Errors
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            {totals.errors_total ?? 0}
          </div>
          <div className="text-[11px] text-slate-500">Open: {totals.errors_open ?? 0}</div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
            <Ticket className="w-3.5 h-3.5 text-sky-500" /> Avg Error Rate
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            {totals.avg_error_rate_percent ?? 0}%
          </div>
          <div className="text-[11px] text-slate-500">Blocked: {totals.tickets_blocked ?? 0}</div>
        </div>
      </div>

      {/* Person Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {(monthly?.users || []).map((m) => (
          <UserMetricCard
            key={m.user_id}
            metric={m}
            selected={selectedUserId === m.user_id}
            onSelect={setSelectedUserId}
          />
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 bg-brand-700 text-white text-xs font-bold">
            Tickets Completed (6-Month Trend)
          </div>
          <div className="p-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ticketsTrendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.25} />
                <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip {...TOOLTIP_PROPS} />
                <Legend wrapperStyle={{ fontSize: '10px' }} />
                {userNames.map((name, idx) => (
                  <Bar key={name} dataKey={name} fill={SERIES_COLORS[idx % SERIES_COLORS.length]} radius={[4, 4, 0, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 bg-brand-700 text-white text-xs font-bold">
            Error Rate % (6-Month Trend)
          </div>
          <div className="p-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={errorRateTrendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.25} />
                <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} unit="%" />
                <Tooltip {...TOOLTIP_PROPS} />
                <Legend wrapperStyle={{ fontSize: '10px' }} />
                {userNames.map((name, idx) => (
                  <Line key={name} type="monotone" dataKey={name} stroke={SERIES_COLORS[idx % SERIES_COLORS.length]} strokeWidth={2} dot={{ r: 3 }} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 bg-brand-700 text-white text-xs font-bold">
            Errors by Type ({month})
          </div>
          <div className="p-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={errorsByTypeData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.25} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip {...TOOLTIP_PROPS} />
                <Legend wrapperStyle={{ fontSize: '10px' }} />
                {Object.entries(ERROR_TYPE_COLORS).map(([type, color]) => (
                  <Bar key={type} dataKey={type} stackId="a" fill={color} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Drill-down Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Tickets Table */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 bg-brand-700 text-white flex items-center justify-between text-xs font-bold">
            <span>Processed Tickets ({tickets.length})</span>
            <span className="text-[10px] font-medium text-brand-100">{month}</span>
          </div>
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 dark:bg-[#0B0D14] sticky top-0 text-[10px] uppercase text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2 text-left">Ticket</th>
                  <th className="px-3 py-2 text-left">Assignee</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-left">SLA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {tickets.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-slate-500">
                      No tickets for this filter.
                    </td>
                  </tr>
                ) : (
                  tickets.slice(0, 40).map((t) => {
                    const onTime =
                      t.status === 'Completed' && t.completed_at && t.due_date
                        ? new Date(t.completed_at) <= new Date(t.due_date)
                        : null;
                    return (
                      <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-mono font-semibold text-brand-700 dark:text-brand-300">
                          {t.external_url ? (
                            <a href={t.external_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                              {t.ticket_number}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            t.ticket_number
                          )}
                        </td>
                        <td className="px-3 py-2">{t.assignee_name}</td>
                        <td className="px-3 py-2">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-100 text-brand-800 dark:bg-brand-900/60 dark:text-brand-200">
                            {t.status}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          {onTime === true && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              On Time
                            </span>
                          )}
                          {onTime === false && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                              Late
                            </span>
                          )}
                          {onTime === null && <span className="text-slate-400">—</span>}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Errors Table */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 bg-brand-700 text-white flex items-center justify-between text-xs font-bold">
            <span>Recorded Errors ({errors.length})</span>
            <span className="text-[10px] font-medium text-brand-100">{month}</span>
          </div>
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 dark:bg-[#0B0D14] sticky top-0 text-[10px] uppercase text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2 text-left">User</th>
                  <th className="px-3 py-2 text-left">Type / Severity</th>
                  <th className="px-3 py-2 text-left">Description</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {errors.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-slate-500">
                      No errors logged for this filter.
                    </td>
                  </tr>
                ) : (
                  errors.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-medium whitespace-nowrap">{e.user_name}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="font-semibold">{e.error_type}</div>
                        <span className="text-[10px] text-slate-500">{e.severity}</span>
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{e.description}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {e.resolved_at ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Resolved
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleResolveError(e.id)}
                            className="px-2 py-1 rounded bg-brand-600 hover:bg-brand-700 text-white text-[10px] font-bold"
                          >
                            Resolve
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Sync Modal */}
      <TrackerSyncModal open={syncOpen} onClose={() => setSyncOpen(false)} onSynced={loadData} />

      {/* Log Error Modal */}
      {logErrOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setLogErrOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 bg-brand-700 text-white flex items-center justify-between">
              <span className="text-sm font-bold">Log Quality Error</span>
              <button type="button" onClick={() => setLogErrOpen(false)} className="p-1 rounded bg-white/15 hover:bg-white/25">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateError} className="p-5 space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">Team Member</label>
                <select
                  required
                  value={newErr.user_id}
                  onChange={(e) => setNewErr({ ...newErr, user_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] px-3 py-2 text-xs"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">Type</label>
                  <select
                    value={newErr.error_type}
                    onChange={(e) => setNewErr({ ...newErr, error_type: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] px-3 py-2 text-xs"
                  >
                    {Object.keys(ERROR_TYPE_COLORS).map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">Severity</label>
                  <select
                    value={newErr.severity}
                    onChange={(e) => setNewErr({ ...newErr, severity: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] px-3 py-2 text-xs"
                  >
                    {['Low', 'Medium', 'High', 'Critical'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">Description</label>
                <textarea
                  required
                  rows={3}
                  value={newErr.description}
                  onChange={(e) => setNewErr({ ...newErr, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] px-3 py-2 text-xs"
                  placeholder="Describe the error found..."
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setLogErrOpen(false)} className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700">
                  Cancel
                </button>
                <button type="submit" className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white">
                  Save Error
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
