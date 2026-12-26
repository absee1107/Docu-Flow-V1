import React, { useEffect, useState } from 'react';
import { Link2, Unlink, Eye, Plus, CheckCircle2, XCircle, X } from 'lucide-react';
import { api } from '../../api/client';

export default function TemplateDocumentsPanel({
  template,
  actorRole = 'Admin',
  onViewDocument,
  onClose,
  onChanged,
}) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    file_name: '',
    document_type: 'Letter',
    current_version: 'v2',
    content: '',
  });
  const [validation, setValidation] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    if (!template) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.listTemplateDocuments(template.id);
      setDocs(res);
    } catch (e) {
      setError(e.message || 'Failed to load linked documents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [template?.id]);

  // Real-time validation as user types filename
  useEffect(() => {
    if (!showModal || !template || !form.file_name.trim()) {
      setValidation(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.validateConvention(template.id, form.file_name.trim());
        setValidation(res);
      } catch {
        setValidation(null);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [form.file_name, showModal, template?.id]);

  const handleLink = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.linkDocument(template.id, form);
      setShowModal(false);
      setForm({ file_name: '', document_type: 'Letter', current_version: 'v2', content: '' });
      setValidation(null);
      await load();
      onChanged?.();
    } catch (err) {
      setError(err.message || 'Failed to link document.');
    }
  };

  const handleUnlink = async (doc) => {
    if (!window.confirm(`Unlink "${doc.file_name}" from this template?`)) return;
    try {
      await api.unlinkDocument(template.id, doc.id);
      await load();
      onChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!template) return null;

  return (
    <div className="fixed inset-0 z-40 bg-black/50 flex justify-end" onClick={onClose}>
      <div
        className="w-full max-w-xl h-full bg-white dark:bg-[#141824] border-l border-slate-200 dark:border-slate-800 overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 bg-brand-700 text-white flex items-start justify-between gap-3 sticky top-0 z-10">
          <div className="min-w-0">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Link2 className="w-4 h-4" /> Linked Documents ({docs.length})
            </h3>
            <p className="text-[11px] font-mono text-brand-100 break-all mt-1">{template.file_name}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-600 dark:text-slate-300">
              {template.task_category} • {template.scenario_group} • {template.client}
            </span>
            {actorRole !== 'Viewer' && (
              <button
                onClick={() => {
                  setForm({
                    file_name: '',
                    document_type: template.folder_group === 'Letters' ? 'Letter' : 'Fax Form',
                    current_version: 'v2',
                    content: '',
                  });
                  setShowModal(true);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
              >
                <Plus className="w-3.5 h-3.5" /> Link Document
              </button>
            )}
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-200 text-xs">
              {error}
            </div>
          )}

          {loading ? (
            <p className="text-xs text-slate-500">Loading linked documents...</p>
          ) : docs.length === 0 ? (
            <p className="text-xs text-slate-500">No documents linked to this template yet.</p>
          ) : (
            <div className="space-y-2.5">
              {docs.map((d) => {
                const mismatchTooltip = d.mismatches?.length
                  ? d.mismatches.map((m) => `${m.field}: expected ${m.expected}, got ${m.actual}`).join(' | ')
                  : 'Filename conforms to naming convention';
                return (
                  <div
                    key={d.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1019] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-mono font-bold text-slate-900 dark:text-white break-all">
                          {d.file_name}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                          {d.document_type} • {d.current_version} • {d.delivery_channel} • {d.lob}
                        </p>
                      </div>
                      <span
                        title={mismatchTooltip}
                        className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          d.convention_matches
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                            : 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200'
                        }`}
                      >
                        {d.convention_matches ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        {d.convention_matches ? 'Conforms' : 'Mismatch'}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => onViewDocument(d.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-brand-600 hover:bg-brand-700 text-white"
                      >
                        <Eye className="w-3 h-3" /> View Document
                      </button>
                      {actorRole !== 'Viewer' && (
                        <button
                          onClick={() => handleUnlink(d)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-300 dark:border-slate-700 hover:bg-red-50 hover:text-red-600 hover:border-red-300 transition"
                        >
                          <Unlink className="w-3 h-3" /> Unlink
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Link Document Modal with Live Convention Validation */}
        {showModal && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <form
              onSubmit={handleLink}
              className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#141824] border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold">Link Document to Template</h4>
                <button type="button" onClick={() => setShowModal(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] font-mono text-brand-700 dark:text-brand-300 break-all">
                Template: {template.file_name}
              </p>

              <div>
                <label className="block text-[11px] font-semibold mb-1">Candidate Document File Name</label>
                <input
                  required
                  value={form.file_name}
                  onChange={(e) => setForm({ ...form, file_name: e.target.value })}
                  placeholder={template.file_name.replace(/_v\d+\./, '_v5.')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                {validation && (
                  <div
                    className={`mt-2 p-2.5 rounded-lg border text-[11px] ${
                      validation.matches
                        ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                        : 'border-red-300 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200'
                    }`}
                  >
                    {validation.matches ? (
                      <span className="font-semibold">✓ Filename conforms to template naming convention.</span>
                    ) : (
                      <div className="space-y-1">
                        <p className="font-bold">✗ Convention Mismatch ({validation.mismatches.length}):</p>
                        <ul className="list-disc pl-4">
                          {validation.mismatches.map((m, i) => (
                            <li key={i}>
                              <strong>{m.field}</strong>: expected <code>{String(m.expected)}</code>, got <code>{String(m.actual)}</code>
                            </li>
                          ))}
                        </ul>
                        {validation.suggestions?.length > 0 && (
                          <p className="pt-1 text-slate-700 dark:text-slate-200">
                            <strong>Tip:</strong> {validation.suggestions.join(' • ')}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Document Type</label>
                  <select
                    value={form.document_type}
                    onChange={(e) => setForm({ ...form, document_type: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  >
                    <option>Letter</option>
                    <option>Fax Form</option>
                    <option>Med Policy</option>
                    <option>Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Version</label>
                  <input
                    value={form.current_version}
                    onChange={(e) => setForm({ ...form, current_version: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">Document Content (Optional)</label>
                <textarea
                  rows={4}
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  placeholder="Paste text or leave blank to auto-populate metadata..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-brand-600 hover:bg-brand-700 text-white"
                >
                  <Link2 className="w-3.5 h-3.5" /> Link Document
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
