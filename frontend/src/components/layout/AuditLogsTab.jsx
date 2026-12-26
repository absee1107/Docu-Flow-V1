import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, Activity } from 'lucide-react';
import { api } from '../../api/client';

export default function AuditLogsTab() {
  const [logs, setLogs] = useState([]);
  const [actionFilter, setActionFilter] = useState('All');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.getAuditLogs({ action: actionFilter });
      setLogs(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [actionFilter]);

  const actions = Array.from(new Set(logs.map((l) => l.action)));

  return (
    <div className="space-y-5">
      <div className="p-5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-900 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-brand-600 dark:text-brand-400" />
          <div>
            <h2 className="text-lg font-bold text-brand-950 dark:text-brand-25">
              Live Audit Traceability Log ({logs.length})
            </h2>
            <p className="text-xs text-brand-700 dark:text-brand-300">
              Every upload, version compare, rule edit, status change, and export is permanently logged.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950 px-3 py-2 text-xs"
          >
            <option value="All">All Actions</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <button
            onClick={load}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700 hover:bg-brand-100 dark:hover:bg-brand-800"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <a
            href={api.exportAuditLogsCsvUrl}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </a>
          <a
            href={api.exportAuditLogsJsonUrl}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-brand-700 hover:bg-brand-800 text-white"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </a>
        </div>
      </div>

      <div className="rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900 overflow-hidden">
        <div className="overflow-x-auto max-h-[600px]">
          <table className="w-full text-left text-xs">
            <thead className="bg-brand-100 dark:bg-brand-950 text-brand-900 dark:text-brand-200 uppercase sticky top-0">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor / Role</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-100 dark:divide-brand-800">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-brand-50 dark:hover:bg-brand-800/50">
                  <td className="px-4 py-2.5 whitespace-nowrap text-[11px] font-mono">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className="font-semibold">{log.actor}</span>{' '}
                    <span className="opacity-70">({log.role})</span>
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded bg-brand-200 dark:bg-brand-800 text-brand-900 dark:text-brand-100 font-mono text-[10px] font-bold">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] max-w-xs truncate">{log.target}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{log.status}</td>
                  <td className="px-4 py-2.5 text-brand-800 dark:text-brand-200">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
