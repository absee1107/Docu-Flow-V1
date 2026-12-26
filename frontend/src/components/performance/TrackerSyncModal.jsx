import React, { useEffect, useState } from 'react';
import { RefreshCw, X, CheckCircle2, AlertCircle, Clock } from 'lucide-react';
import { api } from '../../api/client';

const SOURCES = [
  { id: 'mock', label: 'Mock Demo Data (No credentials needed)' },
  { id: 'jira', label: 'Jira Cloud / Server (REST v3)' },
  { id: 'servicenow', label: 'ServiceNow (Table API)' },
  { id: 'azure', label: 'Azure DevOps (WIQL)' },
];

export default function TrackerSyncModal({ open, onClose, onSynced }) {
  const [source, setSource] = useState('mock');
  const [since, setSince] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [logs, setLogs] = useState([]);
  const [scheduler, setScheduler] = useState(null);

  const loadMeta = async () => {
    try {
      const [l, s] = await Promise.all([api.getSyncLogs(), api.getSchedulerStatus()]);
      setLogs(l);
      setScheduler(s);
    } catch {
      // ignore meta errors inside modal
    }
  };

  useEffect(() => {
    if (open) {
      setResult(null);
      setError('');
      loadMeta();
    }
  }, [open]);

  if (!open) return null;

  const handleSync = async (e) => {
    e.preventDefault();
    setSyncing(true);
    setError('');
    setResult(null);
    try {
      const payload = { source };
      if (since) payload.since = since;
      const res = await api.syncTracker(payload);
      setResult(res);
      await loadMeta();
      if (res.status === 'Success' && onSynced) onSynced();
    } catch (err) {
      setError(err.message || 'Tracker sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-brand-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-4 h-4" />
            <span className="text-sm font-bold">Sync External Tracker</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {scheduler && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B0D14] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-brand-500" />
                <span className="font-semibold text-slate-900 dark:text-white">
                  Background Scheduler:
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    scheduler.running
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {scheduler.running ? `RUNNING (every ${scheduler.interval_minutes}m)` : 'DISABLED'}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Source: <strong>{scheduler.source}</strong>
              </span>
            </div>
          )}

          <form onSubmit={handleSync} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                Tracker Source
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                {SOURCES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                Updated Since (optional)
              </label>
              <input
                type="date"
                value={since}
                onChange={(e) => setSince(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            {result && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                  result.status === 'Success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                }`}
              >
                {result.status === 'Success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>
                  <strong>{result.status}:</strong> {result.message} (fetched {result.tickets_fetched}, upserted {result.tickets_updated})
                </span>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={syncing}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing...' : 'Run Sync Now'}
              </button>
            </div>
          </form>

          <div>
            <h4 className="text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-2">
              Recent Sync History
            </h4>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden max-h-48 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-brand-700 text-white">
                  <tr>
                    <th className="px-3 py-2 text-left">Source</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-left">Message</th>
                    <th className="px-3 py-2 text-left">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-3 text-center text-slate-500">
                        No sync runs recorded yet.
                      </td>
                    </tr>
                  ) : (
                    logs.slice(0, 10).map((l) => (
                      <tr key={l.id} className="bg-white dark:bg-[#141824]">
                        <td className="px-3 py-2 font-semibold">{l.tracker_source}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              l.status === 'Success'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                            }`}
                          >
                            {l.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{l.message}</td>
                        <td className="px-3 py-2 text-slate-500 whitespace-nowrap">
                          {new Date(l.synced_at).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
