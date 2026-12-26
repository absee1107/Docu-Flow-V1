import React, { useEffect, useState } from 'react';
import {
  Download,
  X,
  CheckCircle2,
  XCircle,
  FileText,
  GitCompare,
  ShieldCheck,
  Code2,
} from 'lucide-react';
import { api } from '../../api/client';
import VaultIntegrityPanel from '../storage/VaultIntegrityPanel';

export default function DocumentViewer({ documentId, onClose, onOpenCompare, actorRole = 'Viewer' }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedVersion, setSelectedVersion] = useState('');
  const [rawMode, setRawMode] = useState(false);

  useEffect(() => {
    if (!documentId) return;
    setLoading(true);
    setError('');
    api
      .viewDocument(documentId)
      .then((res) => {
        setData(res);
        setSelectedVersion(res.versions?.[0]?.version || res.document?.current_version || '');
      })
      .catch((e) => setError(e.message || 'Failed to load document.'))
      .finally(() => setLoading(false));
  }, [documentId]);

  const activeVersionObj = data?.versions?.find((v) => v.version === selectedVersion);
  const displayContent = activeVersionObj?.raw_content || data?.content || '';

  const handleDownload = () => {
    if (!data) return;
    const blob = new Blob([displayContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = data.document.file_name;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
        <div className="px-6 py-4 rounded-xl bg-white dark:bg-[#141824] border border-slate-200 dark:border-slate-800 text-xs font-semibold">
          Loading document &amp; naming convention analysis...
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4" onClick={onClose}>
        <div className="p-6 rounded-xl bg-white dark:bg-[#141824] border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
          {error || 'Document not found.'}
        </div>
      </div>
    );
  }

  const {
    document: doc,
    template,
    naming_convention_breakdown: nb,
    convention_matches,
    mismatches,
    suggestions,
    applicable_rules,
  } = data;

  const mismatchedFields = new Set((mismatches || []).map((m) => m.field));

  const fieldLabels = [
    ['LOB', 'LOB'],
    ['Product', 'Product'],
    ['TaskCode', 'Task Code'],
    ['DocumentOrRule', 'Document / Rule'],
    ['Scenario', 'Scenario'],
    ['Channel', 'Channel'],
    ['Client', 'Client'],
    ['Version', 'Version'],
    ['extension', 'Extension'],
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141824] border border-slate-200 dark:border-slate-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Purple Header */}
        <div className="px-6 py-4 bg-brand-700 text-white flex flex-wrap items-start justify-between gap-3 sticky top-0 z-10">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-bold font-mono break-all">{doc.file_name}</h3>
            </div>
            <p className="text-[11px] text-brand-100 mt-1">
              {doc.client} • {doc.scenario_group} • {doc.delivery_channel} • {doc.lob} • {doc.current_version}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/15 hover:bg-white/25 transition"
            >
              <Download className="w-3.5 h-3.5" /> Download
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition"
              title="Close Viewer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4">
          {/* Naming Convention Breakdown */}
          <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1019]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-white">
                Naming Convention Enforcement Breakdown
              </h4>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  convention_matches
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                    : 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200'
                }`}
              >
                {convention_matches ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                {convention_matches ? 'Conforms to Convention' : 'Convention Mismatch'}
              </span>
            </div>
            <p className="text-[11px] font-mono text-brand-700 dark:text-brand-300 mb-3">
              Pattern: {doc.naming_convention}
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
              {fieldLabels.map(([key, label]) => {
                const isBad = mismatchedFields.has(key);
                return (
                  <div
                    key={key}
                    className={`p-2 rounded-lg border ${
                      isBad
                        ? 'border-red-400 bg-red-50 dark:bg-red-950/40'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824]'
                    }`}
                  >
                    <p className="text-[9px] uppercase font-bold text-slate-500 dark:text-slate-400">{label}</p>
                    <p className={`text-[11px] font-mono font-bold truncate ${isBad ? 'text-red-700 dark:text-red-300' : 'text-slate-900 dark:text-white'}`}>
                      {nb?.[key] || '—'}
                    </p>
                  </div>
                );
              })}
            </div>
            {!convention_matches && mismatches?.length > 0 && (
              <div className="mt-3 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-[11px]">
                <p className="font-bold text-red-800 dark:text-red-200 mb-1">Mismatched Segments:</p>
                <ul className="list-disc pl-4 space-y-0.5 text-red-700 dark:text-red-300">
                  {mismatches.map((m, i) => (
                    <li key={i}>
                      <strong>{m.field}</strong>: expected <code>{String(m.expected)}</code>, got <code>{String(m.actual)}</code>
                    </li>
                  ))}
                </ul>
                {suggestions?.length > 0 && (
                  <p className="mt-1.5 text-slate-700 dark:text-slate-300">
                    <strong>Suggested fix:</strong> {suggestions.join(' • ')}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Linked Template + Applicable Trigger Rules */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1019]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-white mb-2">
                Parent Template Metadata
              </h4>
              <p className="text-xs font-mono font-semibold text-brand-700 dark:text-brand-300 break-all mb-2">
                {template.file_name}
              </p>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div><span className="text-slate-500">Task Category:</span> <strong>{template.task_category}</strong></div>
                <div><span className="text-slate-500">Folder:</span> <strong>{template.folder_group}</strong></div>
                <div><span className="text-slate-500">Scenario:</span> <strong>{template.scenario_group}</strong></div>
                <div><span className="text-slate-500">Channel / LOB:</span> <strong>{template.delivery_channel} / {template.lob}</strong></div>
              </div>
            </section>

            <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1019]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-white mb-2 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-brand-600" />
                Applicable Trigger Rules ({applicable_rules?.length || 0})
              </h4>
              <div className="space-y-1.5 max-h-28 overflow-y-auto text-[11px]">
                {(applicable_rules || []).map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-50 dark:bg-slate-900">
                    <span className="font-semibold truncate">{r.rule_name}</span>
                    <span className="font-mono text-[10px] text-brand-700 dark:text-brand-300 shrink-0">{r.outputs}</span>
                  </div>
                ))}
                {(!applicable_rules || applicable_rules.length === 0) && (
                  <p className="text-slate-500">No scenario-specific trigger rules attached.</p>
                )}
              </div>
            </section>
          </div>

          {/* Document Content & Version Switcher */}
          <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1019] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-white">
                Document Content
              </h4>
              <div className="flex items-center gap-2">
                {data.versions?.length > 0 && (
                  <select
                    value={selectedVersion}
                    onChange={(e) => setSelectedVersion(e.target.value)}
                    className="text-[11px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1"
                  >
                    {data.versions.map((v) => (
                      <option key={v.id} value={v.version}>
                        {v.version} ({v.effective_date})
                      </option>
                    ))}
                  </select>
                )}
                <button
                  onClick={() => setRawMode((r) => !r)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Code2 className="w-3 h-3" /> {rawMode ? 'Formatted View' : 'Raw View'}
                </button>
              </div>
            </div>
            <pre
              className={`p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 whitespace-pre-wrap max-h-72 overflow-y-auto ${
                rawMode ? 'font-mono text-[11px]' : 'font-sans text-xs leading-relaxed'
              }`}
            >
              {displayContent || 'No stored content available for this document.'}
            </pre>
          </section>

          {/* Vault Integrity & Immutable Hash Chain */}
          <VaultIntegrityPanel documentId={template.id} actorRole={actorRole} />

          {/* Latest Diff Summary + Jump to Compare */}
          {data.diff_summary && (
            <section className="p-4 rounded-xl border border-brand-200 dark:border-slate-800 bg-brand-50/70 dark:bg-brand-950/40 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold flex items-center gap-1.5 text-slate-900 dark:text-white">
                  <GitCompare className="w-4 h-4 text-brand-600" />
                  Latest Version Comparison
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  {data.diff_summary.old_version} → {data.diff_summary.new_version} •{' '}
                  <strong>{data.diff_summary.delta_percent}% Delta</strong> • {data.diff_summary.audit_status}
                </p>
              </div>
              {onOpenCompare && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenCompare(data.diff_summary.comparison_id);
                  }}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold bg-brand-600 hover:bg-brand-700 text-white"
                >
                  Open in Compare →
                </button>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
