import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Play,
  HardDrive,
  Cloud,
  CheckCircle2,
  XCircle,
  Save,
  Trash2,
} from 'lucide-react';
import { api } from '../../api/client';

export default function RetentionManagerPanel({ user }) {
  const isAdmin = (user?.role || '').toLowerCase() === 'admin';
  const [usage, setUsage] = useState(null);
  const [policies, setPolicies] = useState([]);
  const [purges, setPurges] = useState([]);
  const [edits, setEdits] = useState({});
  const [runSummary, setRunSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const [u, p] = await Promise.all([api.getStorageUsage(), api.getRetentionPolicies()]);
      setUsage(u);
      setPolicies(p);
      const nextEdits = {};
      p.forEach((row) => {
        nextEdits[row.id] = {
          active_days: row.active_days,
          archive_days: row.archive_days,
          retain_days: row.retain_days,
          legal_hold_default: row.legal_hold_default,
        };
      });
      setEdits(nextEdits);
      if (isAdmin) {
        const pr = await api.listPendingPurges();
        setPurges(pr);
      }
    } catch (e) {
      setErr(e.message || 'Unable to load retention data.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSavePolicy = async (id) => {
    setMsg('');
    setErr('');
    try {
      await api.updateRetentionPolicy(id, edits[id]);
      setMsg('Retention policy updated.');
      await loadAll();
    } catch (e) {
      setErr(e.message || 'Policy update failed.');
    }
  };

  const handleRunLifecycle = async () => {
    setRunning(true);
    setMsg('');
    setErr('');
    try {
      const res = await api.runLifecycle();
      setRunSummary(res);
      setMsg(
        `Lifecycle pass finished on ${res.backend}: moved_to_cool=${res.moved_to_cool}, moved_to_archive=${res.moved_to_archive}, skipped_legal_hold=${res.skipped_legal_hold}.`
      );
      await loadAll();
    } catch (e) {
      setErr(e.message || 'Lifecycle run failed.');
    } finally {
      setRunning(false);
    }
  };

  const handlePurgeAction = async (id, action) => {
    setMsg('');
    setErr('');
    try {
      if (action === 'approve') await api.approvePurge(id);
      else await api.rejectPurge(id);
      setMsg(`Purge request #${id} ${action === 'approve' ? 'approved' : 'rejected'}.`);
      await loadAll();
    } catch (e) {
      setErr(e.message || `Purge ${action} failed.`);
    }
  };

  const isAzure = usage?.backend === 'azure';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Archive className="w-5 h-5 text-brand-600 dark:text-brand-400" />
            Storage Lifecycle &amp; Retention Manager
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Content-addressed vault tiering (Hot → Cool → Archive), legal hold enforcement, and two-person purge approval.
          </p>
        </div>

        <button
          type="button"
          disabled={!isAdmin || running}
          onClick={handleRunLifecycle}
          title={isAdmin ? 'Execute retention tiering pass now' : 'Admin access required'}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Play className={`w-3.5 h-3.5 ${running ? 'animate-pulse' : ''}`} />
          {running ? 'Running...' : 'Run Lifecycle'}
        </button>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
          {msg}
        </div>
      )}
      {err && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
          {err}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Total Storage</div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
            {usage?.total_megabytes ?? 0} MB
          </div>
          <div className="text-[10px] text-slate-500">{usage?.total_bytes ?? 0} bytes</div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Categories</div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
            {usage?.categories_count ?? 0}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Pending Purges</div>
          <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
            {usage?.pending_purges_count ?? 0}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Policies</div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
            {usage?.policies_count ?? 0}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm">
          <div className="text-[10px] font-bold uppercase text-slate-500">Backend</div>
          <div className="mt-1.5">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                isAzure
                  ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}
            >
              {isAzure ? <Cloud className="w-3.5 h-3.5" /> : <HardDrive className="w-3.5 h-3.5" />}
              {usage?.backend_label || 'Local Vault'}
            </span>
          </div>
        </div>
      </div>

      {/* Storage Usage by Category */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
        <div className="px-4 py-2.5 bg-brand-700 text-white text-xs font-bold">
          Storage Usage by Task Category
        </div>
        <div className="p-4 space-y-2.5">
          {(usage?.by_category || []).map((c) => (
            <div key={c.task_category} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-800 dark:text-slate-200">{c.task_category}</span>
                <span className="text-slate-500 font-mono text-[11px]">
                  {c.versions} versions · {c.bytes.toLocaleString()} B ({c.percent}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-brand-600 transition-all"
                  style={{ width: `${Math.max(c.percent, 2)}%` }}
                />
              </div>
            </div>
          ))}
          {!loading && (!usage?.by_category || usage.by_category.length === 0) && (
            <p className="text-xs text-slate-500">No stored document versions yet.</p>
          )}
        </div>
      </div>

      {/* Retention Policies Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
        <div className="px-4 py-2.5 bg-brand-700 text-white text-xs font-bold">
          Retention Policies ({policies.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 dark:bg-[#0B0D14] text-[10px] uppercase text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-3 py-2 text-left">Task Category</th>
                <th className="px-3 py-2 text-left">Active (Hot) Days</th>
                <th className="px-3 py-2 text-left">Archive Days</th>
                <th className="px-3 py-2 text-left">Retain Days</th>
                <th className="px-3 py-2 text-center">Legal Hold Default</th>
                <th className="px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {policies.map((p) => {
                const draft = edits[p.id] || p;
                return (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-semibold whitespace-nowrap">{p.task_category}</td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        disabled={!isAdmin}
                        value={draft.active_days}
                        onChange={(e) =>
                          setEdits({ ...edits, [p.id]: { ...draft, active_days: Number(e.target.value) } })
                        }
                        className="w-24 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] px-2 py-1 text-xs disabled:opacity-60"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        disabled={!isAdmin}
                        value={draft.archive_days}
                        onChange={(e) =>
                          setEdits({ ...edits, [p.id]: { ...draft, archive_days: Number(e.target.value) } })
                        }
                        className="w-24 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] px-2 py-1 text-xs disabled:opacity-60"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        disabled={!isAdmin}
                        value={draft.retain_days}
                        onChange={(e) =>
                          setEdits({ ...edits, [p.id]: { ...draft, retain_days: Number(e.target.value) } })
                        }
                        className="w-24 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] px-2 py-1 text-xs disabled:opacity-60"
                      />
                    </td>
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        disabled={!isAdmin}
                        checked={Boolean(draft.legal_hold_default)}
                        onChange={(e) =>
                          setEdits({ ...edits, [p.id]: { ...draft, legal_hold_default: e.target.checked } })
                        }
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        disabled={!isAdmin}
                        onClick={() => handleSavePolicy(p.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-brand-600 hover:bg-brand-700 text-white text-[10px] font-bold disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Save className="w-3 h-3" /> Save
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Run Summary */}
      {runSummary && (
        <div className="p-4 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50/70 dark:bg-brand-950/30 text-xs flex flex-wrap gap-4">
          <span><strong>Moved to Cool:</strong> {runSummary.moved_to_cool}</span>
          <span><strong>Moved to Archive:</strong> {runSummary.moved_to_archive}</span>
          <span><strong>Skipped Legal Hold:</strong> {runSummary.skipped_legal_hold}</span>
          <span><strong>Backend:</strong> {runSummary.backend}</span>
        </div>
      )}

      {/* Pending Purge Requests (Admin Only) */}
      {isAdmin && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 bg-brand-700 text-white flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <Trash2 className="w-3.5 h-3.5" /> Purge Requests — Two-Person Approval ({purges.length})
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 dark:bg-[#0B0D14] text-[10px] uppercase text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2 text-left">Document / Ver</th>
                  <th className="px-3 py-2 text-left">Requested By</th>
                  <th className="px-3 py-2 text-left">Reason</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {purges.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-5 text-center text-slate-500">
                      No purge requests submitted yet.
                    </td>
                  </tr>
                ) : (
                  purges.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-mono">{r.file_name || `Version #${r.document_version_id}`} ({r.version})</td>
                      <td className="px-3 py-2">{r.requested_by_name}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{r.reason}</td>
                      <td className="px-3 py-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800">
                          {r.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right space-x-1 whitespace-nowrap">
                        {r.status === 'Pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handlePurgeAction(r.id, 'approve')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold"
                            >
                              <CheckCircle2 className="w-3 h-3" /> Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePurgeAction(r.id, 'reject')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold"
                            >
                              <XCircle className="w-3 h-3" /> Reject
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
