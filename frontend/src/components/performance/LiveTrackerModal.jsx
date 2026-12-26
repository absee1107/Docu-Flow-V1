import React, { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  X,
  Plus,
  RefreshCw,
  Pencil,
  Trash2,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../api/client';
import SheetRowEditor from './SheetRowEditor';

const TICKET_COLS = ['ticket_number', 'assignee', 'status', 'priority', 'task_category', 'client', 'scenario_group', 'created_at', 'due_date', 'completed_at'];
const ERROR_COLS = ['error_id', 'ticket_number', 'assignee', 'error_type', 'severity', 'description', 'detected_at', 'resolved_at'];

export default function LiveTrackerModal({ open, onClose, onSynced }) {
  const [sheet, setSheet] = useState('TicketAnalytics');
  const [meta, setMeta] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [editorState, setEditorState] = useState(null); // { mode: 'add' | 'edit', row }

  const loadAll = async (targetSheet = sheet) => {
    setLoading(true);
    setError('');
    try {
      const [m, s] = await Promise.all([api.getTrackerFileMeta(), api.getTrackerSheet(targetSheet)]);
      setMeta(m);
      setRows(s.rows || []);
    } catch (e) {
      setError(e.message || 'Unable to load live tracker workbook.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setMessage('');
      loadAll(sheet);
    }
  }, [open, sheet]);

  if (!open) return null;

  const cols = sheet === 'TicketAnalytics' ? TICKET_COLS : ERROR_COLS;

  const handleSaveRow = async (formData) => {
    setError('');
    setMessage('');
    try {
      if (editorState.mode === 'add') {
        await api.addTrackerRow(sheet, formData);
        setMessage(`Added row to ${sheet} in data/tracker.xlsx.`);
      } else {
        await api.updateTrackerRow(sheet, editorState.row._row_id, formData);
        setMessage(`Updated row #${editorState.row._row_id} in ${sheet}.`);
      }
      setEditorState(null);
      await loadAll(sheet);
    } catch (e) {
      setError(e.message || 'Failed to save row.');
    }
  };

  const handleDeleteRow = async (rowId) => {
    if (!window.confirm(`Delete row #${rowId} from ${sheet}? This edits data/tracker.xlsx directly.`)) return;
    setError('');
    setMessage('');
    try {
      await api.deleteTrackerRow(sheet, rowId);
      setMessage(`Deleted row #${rowId} from ${sheet}.`);
      await loadAll(sheet);
    } catch (e) {
      setError(e.message || 'Failed to delete row.');
    }
  };

  const handleSyncToDashboard = async () => {
    setSyncing(true);
    setError('');
    setMessage('');
    try {
      const res = await api.syncTrackerFile();
      setMessage(
        `Synced to dashboard: +${res.tickets_created} new / ${res.tickets_updated} updated tickets, +${res.errors_created} new / ${res.errors_updated} updated errors.`
      );
      if (onSynced) onSynced();
      await loadAll(sheet);
    } catch (e) {
      setError(e.message || 'Sync to dashboard failed.');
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
        className="w-full max-w-6xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-brand-700 text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">Live Tracker Workbook (Admin Only)</div>
              <div className="text-[11px] text-brand-100 truncate">
                {meta ? `data/tracker.xlsx · Hash ${meta.file_hash?.slice(0, 12)}` : 'Loading workbook...'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition"
            aria-label="Close Live Tracker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar & KPI Strip */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            {['TicketAnalytics', 'ErrorAnalytics'].map((tab) => {
              const active = sheet === tab;
              const count = meta?.row_counts?.[tab] ?? 0;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSheet(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    active
                      ? 'bg-brand-600 text-white shadow'
                      : 'bg-white dark:bg-[#141824] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-brand-400'
                  }`}
                >
                  {tab} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadAll(sheet)}
              disabled={loading}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141824] text-slate-700 dark:text-slate-200 hover:border-brand-400"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setEditorState({ mode: 'add', row: null })}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Row
            </button>
            <button
              type="button"
              onClick={handleSyncToDashboard}
              disabled={syncing}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60"
            >
              <UploadCloud className={`w-3.5 h-3.5 ${syncing ? 'animate-pulse' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync to Dashboard'}
            </button>
          </div>
        </div>

        {/* Status Banners */}
        {(message || error) && (
          <div className="px-5 pt-3 shrink-0 space-y-2">
            {message && (
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {message}
              </div>
            )}
            {error && (
              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}
          </div>
        )}

        {/* Table */}
        <div className="p-5 overflow-auto flex-1">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-brand-700 text-white sticky top-0">
                <tr>
                  <th className="px-3 py-2 text-left whitespace-nowrap">#</th>
                  {cols.map((c) => (
                    <th key={c} className="px-3 py-2 text-left whitespace-nowrap uppercase text-[10px]">
                      {c.replace(/_/g, ' ')}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-right whitespace-nowrap uppercase text-[10px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={cols.length + 2} className="px-4 py-8 text-center text-slate-500">
                      Loading {sheet}...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={cols.length + 2} className="px-4 py-8 text-center text-slate-500">
                      No rows found in {sheet}.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r._row_id} className="bg-white dark:bg-[#141824] hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{r._row_id}</td>
                      {cols.map((c) => {
                        const val = r[c] || '';
                        const display =
                          (c.endsWith('_at') || c === 'due_date') && val
                            ? String(val).slice(0, 10)
                            : String(val);
                        return (
                          <td key={c} className="px-3 py-2 whitespace-nowrap max-w-[220px] truncate text-slate-800 dark:text-slate-200" title={String(val)}>
                            {display || '—'}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditorState({ mode: 'edit', row: r })}
                          className="p-1.5 rounded hover:bg-brand-100 dark:hover:bg-brand-900/50 text-brand-700 dark:text-brand-300"
                          title="Edit row"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(r._row_id)}
                          className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-950/60 text-red-600 dark:text-red-400 ml-1"
                          title="Delete row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {editorState && (
        <SheetRowEditor
          sheet={sheet}
          initialRow={editorState.row}
          onCancel={() => setEditorState(null)}
          onSave={handleSaveRow}
        />
      )}
    </div>
  );
}
