import React, { useEffect, useState } from 'react';
import {
  Download,
  Upload,
  Plus,
  Edit3,
  Trash2,
  Lock,
  RefreshCw,
  Search,
  X,
  BookOpen,
} from 'lucide-react';
import { api } from '../../api/client';

const EMPTY_FILTERS = {
  lob_group: 'All',
  lob: 'All',
  letter_type: 'All',
  language: 'All',
  state: 'All',
  trigger: 'All',
  search: '',
};

export default function LetterCatalogSheet2Tab({ actorRole, onDataChanged }) {
  const isAdmin = actorRole === 'Admin';
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [data, setData] = useState({
    rows: [],
    columns: [],
    available_filters: { lobs: [], letter_types: [], languages: [], states: [], triggers: [] },
    lob_counts: { All: 0, Medicaid: 0, Medicare: 0, DSNP: 0, Commercial: 0 },
    total_all: 0,
    total_filtered: 0,
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [editModal, setEditModal] = useState({ open: false, mode: 'create', row: null });
  const [uploadModal, setUploadModal] = useState({ open: false, file: null, mode: 'replace', scope: 'sheet2', busy: false });

  const load = async (active = filters) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getSheet2(active);
      setData(res);
    } catch (e) {
      setError(e.message || 'Failed to load Sheet2 catalog.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => load(filters), 120);
    return () => clearTimeout(t);
  }, [filters]);

  const setF = (key, val) => setFilters((prev) => ({ ...prev, [key]: val }));
  const reset = () => setFilters(EMPTY_FILTERS);

  const openCreate = () => {
    setEditModal({
      open: true,
      mode: 'create',
      row: {
        mvp_letter_name: '',
        lob: 'Medicaid',
        recipient_version: 'Member',
        letter_type_status: 'Denial',
        trigger_required: 'No',
        language: 'English',
        state: 'NY',
        keyword_rule: 'N/A',
        dropdown_reasons: '',
        md_name_signature: 'N/A',
        reviewed_with_mvp: '',
        nlx_letter_name: '',
        notes: '',
      },
    });
  };

  const openEdit = (row) => {
    setEditModal({ open: true, mode: 'edit', row: { ...row } });
  };

  const saveRow = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      if (editModal.mode === 'create') {
        await api.createSheet2Row(editModal.row, actorRole);
        setMessage('New Sheet2 letter catalog entry created.');
      } else {
        await api.updateSheet2Row(editModal.row.id, editModal.row, actorRole);
        setMessage(`Sheet2 row #${editModal.row.id} updated.`);
      }
      setEditModal({ open: false, mode: 'create', row: null });
      await load(filters);
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const deleteRow = async (row) => {
    if (!window.confirm(`Delete "${row.mvp_letter_name}"?`)) return;
    try {
      await api.deleteSheet2Row(row.id, actorRole);
      setMessage(`Deleted row #${row.id}.`);
      await load(filters);
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!uploadModal.file) return;
    setUploadModal((u) => ({ ...u, busy: true }));
    setError('');
    setMessage('');
    try {
      const fd = new FormData();
      fd.append('file', uploadModal.file);
      fd.append('mode', uploadModal.mode);
      fd.append('actor_role', actorRole);
      if (uploadModal.scope === 'workbook') {
        const res = await api.uploadCombinedWorkbook(fd);
        setMessage(`Workbook uploaded: Sheet1 (${res.sheet1_imported} rows), Sheet2 (${res.sheet2_imported} rows).`);
      } else {
        const res = await api.uploadSheet2(fd);
        setMessage(`Sheet2 updated: ${res.imported} rows imported (${res.mode}).`);
      }
      setUploadModal({ open: false, file: null, mode: 'replace', scope: 'sheet2', busy: false });
      await load(filters);
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
      setUploadModal((u) => ({ ...u, busy: false }));
    }
  };

  const mergeCur = (opts, cur) => (!cur || cur === 'All' ? opts : opts.includes(cur) ? opts : [cur, ...opts]);

  const selectCls =
    'w-full rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950 text-brand-950 dark:text-brand-50 px-2.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500';

  const lobPills = [
    { id: 'All', label: `All (${data.lob_counts.All || 0})` },
    { id: 'Medicaid', label: `Medicaid (${data.lob_counts.Medicaid || 0})` },
    { id: 'Medicare', label: `Medicare (${data.lob_counts.Medicare || 0})` },
    { id: 'DSNP', label: `Medicare-DSNP (${data.lob_counts.DSNP || 0})` },
    { id: 'Commercial', label: `Commercial (${data.lob_counts.Commercial || 0})` },
  ];

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-900 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-brand-600 dark:text-brand-400" />
            <div>
              <h3 className="text-sm font-bold text-brand-950 dark:text-brand-25">
                Medicare, Medicaid &amp; Commercial Letter Catalog ({data.total_filtered} / {data.total_all} rows)
              </h3>
              <p className="text-[11px] text-brand-700 dark:text-brand-300">
                Dedicated catalog tab with NLX naming conventions, conditional keywords, translations, review dates, and notes.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isAdmin && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-[11px] font-semibold">
                <Lock className="w-3 h-3" /> Read-Only (Admin to edit)
              </span>
            )}
            <a
              href={api.getSheet2ExportUrl(filters, 'xlsx', actorRole)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-700 hover:bg-brand-800 text-white"
            >
              <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
            </a>
            <a
              href={api.getSheet2ExportUrl(filters, 'csv', actorRole)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700 bg-brand-100 dark:bg-brand-800 hover:bg-brand-200 dark:hover:bg-brand-700"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </a>
            <a
              href={api.getCombinedWorkbookExportUrl(actorRole)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700 hover:bg-brand-100 dark:hover:bg-brand-800"
            >
              <Download className="w-3.5 h-3.5" /> Full Workbook
            </a>
            {isAdmin && (
              <>
                <button
                  onClick={() => setUploadModal({ open: true, file: null, mode: 'replace', scope: 'sheet2', busy: false })}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
                >
                  <Upload className="w-3.5 h-3.5" /> Upload XLSX/CSV
                </button>
                <button
                  onClick={openCreate}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Letter
                </button>
              </>
            )}
            <button
              onClick={reset}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700 hover:bg-brand-100 dark:hover:bg-brand-800"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>

        {/* LOB Quick Filter Pills */}
        <div className="flex flex-wrap gap-2">
          {lobPills.map((pill) => (
            <button
              key={pill.id}
              onClick={() => setF('lob_group', pill.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                filters.lob_group === pill.id
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-brand-100 dark:bg-brand-800 text-brand-900 dark:text-brand-100 hover:bg-brand-200 dark:hover:bg-brand-700'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {/* Cascading Dropdown Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">Exact LOB</label>
            <select className={selectCls} value={filters.lob} onChange={(e) => setF('lob', e.target.value)}>
              <option value="All">All LOBs</option>
              {mergeCur(data.available_filters.lobs, filters.lob).map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">Type / Status</label>
            <select className={selectCls} value={filters.letter_type} onChange={(e) => setF('letter_type', e.target.value)}>
              <option value="All">All Types</option>
              {['Denial', 'Approval', 'Split Decision', 'Admin Deny', 'P2P', 'Reopen', 'IRE', 'Withdrawal', 'Dismissal', 'Request for Info', 'Additional Info', 'Provider Action'].map((lt) => (
                <option key={lt} value={lt}>
                  {lt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">Language</label>
            <select className={selectCls} value={filters.language} onChange={(e) => setF('language', e.target.value)}>
              <option value="All">All</option>
              {mergeCur(data.available_filters.languages, filters.language).map((lg) => (
                <option key={lg} value={lg}>
                  {lg}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">State</label>
            <select className={selectCls} value={filters.state} onChange={(e) => setF('state', e.target.value)}>
              <option value="All">All</option>
              {mergeCur(data.available_filters.states, filters.state).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">Trigger</label>
            <select className={selectCls} value={filters.trigger} onChange={(e) => setF('trigger', e.target.value)}>
              <option value="All">All</option>
              {mergeCur(data.available_filters.triggers, filters.trigger).map((tr) => (
                <option key={tr} value={tr}>
                  {tr}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">Search</label>
            <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950">
              <Search className="w-3.5 h-3.5 text-brand-400 shrink-0" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => setF('search', e.target.value)}
                placeholder="MVP / NLX name..."
                className="w-full bg-transparent text-xs focus:outline-none"
              />
            </div>
          </div>
        </div>

        {message && (
          <div className="p-2.5 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-200 text-xs font-medium">
            {message}
          </div>
        )}
        {error && (
          <div className="p-2.5 rounded-lg bg-red-100 dark:bg-red-900/40 text-red-900 dark:text-red-200 text-xs font-medium">
            {error}
          </div>
        )}
      </div>

      {/* Sheet2 Table */}
      <div className="rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900 overflow-hidden">
        <div className="overflow-x-auto max-h-[600px]">
          <table className="w-max min-w-full text-left text-[11px] border-collapse">
            <thead className="sticky top-0 z-20 bg-brand-100 dark:bg-brand-950 text-brand-950 dark:text-brand-100 uppercase">
              <tr>
                {isAdmin && (
                  <th className="px-2 py-3 border border-brand-200 dark:border-brand-800 sticky left-0 bg-brand-100 dark:bg-brand-950 z-30">
                    Edit
                  </th>
                )}
                <th className="px-3 py-3 border border-brand-200 dark:border-brand-800 min-w-[210px]">MVP Letter Name</th>
                <th className="px-3 py-3 border border-brand-200 dark:border-brand-800 min-w-[130px]">LOB</th>
                <th className="px-3 py-3 border border-brand-200 dark:border-brand-800 min-w-[150px]">Version / Recipient</th>
                <th className="px-3 py-3 border border-brand-200 dark:border-brand-800 min-w-[150px]">Type / Status</th>
                <th className="px-3 py-3 border border-brand-200 dark:border-brand-800">Trigger</th>
                <th className="px-3 py-3 border border-brand-200 dark:border-brand-800">Lang</th>
                <th className="px-3 py-3 border border-brand-200 dark:border-brand-800">State</th>
                <th className="px-3 py-3 border border-brand-200 dark:border-brand-800 min-w-[210px]">NLX Letter Name &amp; Drop Down</th>
                <th className="px-3 py-3 border border-brand-200 dark:border-brand-800 min-w-[180px]">Keyword?</th>
                <th className="px-3 py-3 border border-brand-200 dark:border-brand-800">Reviewed</th>
                <th className="px-3 py-3 border border-brand-200 dark:border-brand-800 min-w-[200px]">Notes</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.id} className="hover:bg-brand-50 dark:hover:bg-brand-800/50 transition">
                  {isAdmin && (
                    <td className="px-2 py-2 border border-brand-100 dark:border-brand-800 sticky left-0 z-10 bg-brand-25 dark:bg-brand-900 whitespace-nowrap align-top">
                      <button
                        onClick={() => openEdit(row)}
                        className="p-1 rounded hover:bg-brand-200 dark:hover:bg-brand-700 text-brand-700 dark:text-brand-300"
                        title="Edit Letter Row"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteRow(row)}
                        className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-300 ml-0.5"
                        title="Delete Letter Row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                  <td className="px-3 py-2 border border-brand-100 dark:border-brand-800 align-top font-semibold whitespace-pre-wrap">
                    {row.mvp_letter_name}
                  </td>
                  <td className="px-3 py-2 border border-brand-100 dark:border-brand-800 align-top whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-full bg-brand-200 dark:bg-brand-800 text-brand-900 dark:text-brand-100 text-[10px] font-semibold">
                      {row.lob}
                    </span>
                  </td>
                  <td className="px-3 py-2 border border-brand-100 dark:border-brand-800 align-top whitespace-pre-wrap">
                    {row.recipient_version}
                  </td>
                  <td className="px-3 py-2 border border-brand-100 dark:border-brand-800 align-top whitespace-pre-wrap font-medium">
                    {row.letter_type_status}
                  </td>
                  <td className="px-3 py-2 border border-brand-100 dark:border-brand-800 align-top text-center">
                    {row.trigger_required}
                  </td>
                  <td className="px-3 py-2 border border-brand-100 dark:border-brand-800 align-top">
                    {row.language}
                  </td>
                  <td className="px-3 py-2 border border-brand-100 dark:border-brand-800 align-top">
                    {row.state}
                  </td>
                  <td className="px-3 py-2 border border-brand-100 dark:border-brand-800 align-top font-mono text-[10px] whitespace-pre-wrap">
                    {row.nlx_letter_name || '—'}
                  </td>
                  <td className="px-3 py-2 border border-brand-100 dark:border-brand-800 align-top text-[10px] whitespace-pre-wrap">
                    {row.keyword_rule || '—'}
                  </td>
                  <td className="px-3 py-2 border border-brand-100 dark:border-brand-800 align-top whitespace-nowrap">
                    {row.reviewed_with_mvp || '—'}
                  </td>
                  <td className="px-3 py-2 border border-brand-100 dark:border-brand-800 align-top text-[10px] whitespace-pre-wrap">
                    {row.notes || '—'}
                  </td>
                </tr>
              ))}
              {!loading && data.rows.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-4 py-8 text-center text-brand-600 dark:text-brand-300">
                    No Sheet2 letter entries match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin Edit / Create Modal */}
      {editModal.open && editModal.row && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={saveRow}
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-brand-300 dark:border-brand-700 bg-brand-25 dark:bg-brand-900 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editModal.mode === 'create' ? 'Add New Sheet2 Letter Catalog Row' : `Edit Sheet2 Row #${editModal.row.id}`}
              </h3>
              <button type="button" onClick={() => setEditModal({ open: false, mode: 'create', row: null })}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {data.columns.map((c) => {
                const isLong = ['keyword_rule', 'nlx_letter_name', 'notes', 'recipient_version', 'letter_type_status'].includes(c.key);
                return (
                  <div key={c.key} className={isLong ? 'sm:col-span-2' : ''}>
                    <label className="block text-[10px] font-bold uppercase mb-1">{c.label}</label>
                    {isLong ? (
                      <textarea
                        rows={c.key === 'nlx_letter_name' ? 3 : 2}
                        className={`${selectCls} ${c.key === 'nlx_letter_name' ? 'font-mono' : ''}`}
                        value={editModal.row[c.key] || ''}
                        onChange={(e) =>
                          setEditModal((m) => ({ ...m, row: { ...m.row, [c.key]: e.target.value } }))
                        }
                      />
                    ) : (
                      <input
                        className={selectCls}
                        value={editModal.row[c.key] || ''}
                        onChange={(e) =>
                          setEditModal((m) => ({ ...m, row: { ...m.row, [c.key]: e.target.value } }))
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditModal({ open: false, mode: 'create', row: null })}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Upload Modal */}
      {uploadModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleUpload}
            className="w-full max-w-md rounded-2xl border border-brand-300 dark:border-brand-700 bg-brand-25 dark:bg-brand-900 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Upload Letter Catalog Excel / CSV</h3>
              <button type="button" onClick={() => setUploadModal({ open: false, file: null, mode: 'replace', scope: 'sheet2', busy: false })}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase mb-1">Import Target</label>
              <select
                className={selectCls}
                value={uploadModal.scope}
                onChange={(e) => setUploadModal((u) => ({ ...u, scope: e.target.value }))}
              >
                <option value="sheet2">Update Letter Catalog Only (.xlsx or .csv)</option>
                <option value="workbook">Update Both Trigger Grid &amp; Letter Catalog (.xlsx)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase mb-1">Update Mode</label>
              <select
                className={selectCls}
                value={uploadModal.mode}
                onChange={(e) => setUploadModal((u) => ({ ...u, mode: e.target.value }))}
              >
                <option value="replace">Replace All Existing Rows</option>
                <option value="append">Append / Add New Rows</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase mb-1">Select File</label>
              <input
                type="file"
                accept=".xlsx,.xlsm,.csv"
                onChange={(e) => setUploadModal((u) => ({ ...u, file: e.target.files?.[0] || null }))}
                className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-brand-600 file:text-white file:text-xs file:font-semibold"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUploadModal({ open: false, file: null, mode: 'replace', scope: 'sheet2', busy: false })}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!uploadModal.file || uploadModal.busy}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white"
              >
                {uploadModal.busy ? 'Importing...' : 'Upload & Apply'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
