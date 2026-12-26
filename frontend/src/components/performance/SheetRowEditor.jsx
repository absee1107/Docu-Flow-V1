import React, { useEffect, useState } from 'react';
import { X, Save } from 'lucide-react';

const TICKET_FIELDS = [
  { key: 'ticket_number', label: 'Ticket #', required: true },
  { key: 'assignee', label: 'Assignee', required: true },
  { key: 'status', label: 'Status', options: ['Open', 'In Progress', 'Completed', 'Blocked', 'Reopened'] },
  { key: 'priority', label: 'Priority', options: ['Low', 'Medium', 'High'] },
  { key: 'task_category', label: 'Task Category' },
  { key: 'client', label: 'Client' },
  { key: 'scenario_group', label: 'Scenario' },
  { key: 'created_at', label: 'Created At (ISO)' },
  { key: 'due_date', label: 'Due Date (ISO)' },
  { key: 'completed_at', label: 'Completed At (ISO)' },
  { key: 'external_url', label: 'External URL' },
  { key: 'notes', label: 'Notes' },
];

const ERROR_FIELDS = [
  { key: 'error_id', label: 'Error ID', required: true },
  { key: 'ticket_number', label: 'Ticket #' },
  { key: 'assignee', label: 'Assignee', required: true },
  { key: 'error_type', label: 'Error Type', options: ['Naming Convention', 'Content', 'Trigger', 'Translation', 'Formatting', 'Other'] },
  { key: 'severity', label: 'Severity', options: ['Low', 'Medium', 'High', 'Critical'] },
  { key: 'description', label: 'Description' },
  { key: 'detected_at', label: 'Detected At (ISO)' },
  { key: 'resolved_at', label: 'Resolved At (ISO)' },
  { key: 'resolved_by', label: 'Resolved By' },
];

export default function SheetRowEditor({ sheet, initialRow, onCancel, onSave }) {
  const fields = sheet === 'TicketAnalytics' ? TICKET_FIELDS : ERROR_FIELDS;
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const next = {};
    fields.forEach((f) => {
      next[f.key] = initialRow?.[f.key] ?? (f.options ? f.options[0] : '');
    });
    setForm(next);
  }, [sheet, initialRow]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(form);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-brand-700 text-white flex items-center justify-between">
          <span className="text-sm font-bold">
            {initialRow ? `Edit Row #${initialRow._row_id}` : 'Add New Row'} — {sheet}
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-lg bg-white/15 hover:bg-white/25"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {fields.map((f) => (
              <div key={f.key} className={f.key === 'description' || f.key === 'notes' ? 'sm:col-span-2' : ''}>
                <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                  {f.label}
                  {f.required && <span className="text-red-500 ml-0.5">*</span>}
                </label>
                {f.options ? (
                  <select
                    value={form[f.key] || ''}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    {f.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required={f.required}
                    value={form[f.key] || ''}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save to tracker.xlsx'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
