import React, { useEffect, useState } from 'react';
import {
  GitBranch,
  X,
  Download,
  FileText,
  GitCompare,
  Link2,
  Ticket,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../../api/client';

function LineageSection({ icon: Icon, title, count, children }) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1019] overflow-hidden">
      <div className="px-4 py-2 bg-slate-100 dark:bg-[#141824] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-white">
          <Icon className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
          {title}
        </span>
        <span className="px-2 py-0.5 rounded-full bg-brand-100 dark:bg-brand-900/60 text-brand-800 dark:text-brand-200 text-[10px] font-bold">
          {count}
        </span>
      </div>
      <div className="p-3 text-xs space-y-1.5 max-h-48 overflow-y-auto">{children}</div>
    </div>
  );
}

export default function LineageGraph({ templateId, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!templateId) return;
    setLoading(true);
    setError('');
    api
      .getTemplateLineage(templateId)
      .then(setData)
      .catch((e) => setError(e.message || 'Failed to load lineage graph.'))
      .finally(() => setLoading(false));
  }, [templateId]);

  const handleDownloadJson = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lineage_template_${templateId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-brand-700 text-white flex flex-wrap items-center justify-between gap-2 sticky top-0 z-10">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-bold">
              <GitBranch className="w-4 h-4 shrink-0" />
              <span className="truncate">Full Traceability Lineage Graph</span>
            </div>
            {data?.template && (
              <div className="text-[11px] font-mono text-brand-100 truncate">
                {data.template.file_name}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadJson}
              disabled={!data}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/15 hover:bg-white/25 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> Lineage JSON
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {loading && <div className="text-xs text-slate-500 py-8 text-center">Loading lineage graph...</div>}
          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {data && (
            <>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0D14] border border-slate-200 dark:border-slate-800 text-[11px] flex flex-wrap gap-3">
                <span><strong>Client:</strong> {data.template.client}</span>
                <span><strong>Category:</strong> {data.template.task_category}</span>
                <span><strong>Scenario:</strong> {data.template.scenario_group}</span>
                <span><strong>Channel / LOB:</strong> {data.template.channel} / {data.template.lob}</span>
                <span><strong>Current Ver:</strong> {data.template.current_version}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <LineageSection icon={FileText} title="Versions" count={data.versions.length}>
                  {data.versions.length === 0 ? (
                    <p className="text-slate-500">No versions stored.</p>
                  ) : (
                    data.versions.map((v) => (
                      <div key={v.id} className="p-2 rounded bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2">
                        <span className="font-mono font-bold">{v.version}</span>
                        <span className="text-[10px] text-slate-500">
                          {v.storage_backend} · {v.content_hash ? v.content_hash.slice(0, 10) : 'unhashed'} · {v.size}B
                        </span>
                      </div>
                    ))
                  )}
                </LineageSection>

                <LineageSection icon={GitCompare} title="Comparisons" count={data.comparisons.length}>
                  {data.comparisons.length === 0 ? (
                    <p className="text-slate-500">No comparisons recorded.</p>
                  ) : (
                    data.comparisons.map((c) => (
                      <div key={c.id} className="p-2 rounded bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2">
                        <span className="font-mono">{c.old_version} → {c.new_version}</span>
                        <span className="text-[10px] font-bold text-brand-700 dark:text-brand-300">
                          {c.delta_percent}% · {c.audit_status}
                        </span>
                      </div>
                    ))
                  )}
                </LineageSection>

                <LineageSection icon={Link2} title="Linked Documents" count={data.linked_documents.length}>
                  {data.linked_documents.length === 0 ? (
                    <p className="text-slate-500">No linked documents.</p>
                  ) : (
                    data.linked_documents.map((d) => (
                      <div key={d.id} className="p-2 rounded bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2">
                        <span className="font-mono truncate">{d.file_name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            d.convention_matches
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                          }`}
                        >
                          {d.convention_matches ? 'Conforms' : 'Mismatch'}
                        </span>
                      </div>
                    ))
                  )}
                </LineageSection>

                <LineageSection icon={Ticket} title="Tickets" count={data.tickets.length}>
                  {data.tickets.length === 0 ? (
                    <p className="text-slate-500">No tickets linked yet.</p>
                  ) : (
                    data.tickets.map((t) => (
                      <div key={t.id} className="p-2 rounded bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-brand-700 dark:text-brand-300">{t.ticket_number}</span>
                        <span className="text-[10px] font-bold">{t.status}</span>
                      </div>
                    ))
                  )}
                </LineageSection>

                <LineageSection icon={Clock} title="Work Logs" count={data.work_logs.length}>
                  {data.work_logs.length === 0 ? (
                    <p className="text-slate-500">No work logs linked.</p>
                  ) : (
                    data.work_logs.map((w) => (
                      <div key={w.id} className="p-2 rounded bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2">
                        <span>{w.user_name || `User #${w.user_id}`} — {w.action_type}</span>
                        <span className="text-[10px] font-semibold">{w.duration_minutes}m</span>
                      </div>
                    ))
                  )}
                </LineageSection>

                <LineageSection icon={AlertTriangle} title="Errors" count={data.errors.length}>
                  {data.errors.length === 0 ? (
                    <p className="text-slate-500">No errors recorded.</p>
                  ) : (
                    data.errors.map((e) => (
                      <div key={e.id} className="p-2 rounded bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2">
                        <span className="truncate">{e.error_type}: {e.description}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            e.resolved
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {e.resolved ? 'Resolved' : 'Open'}
                        </span>
                      </div>
                    ))
                  )}
                </LineageSection>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
