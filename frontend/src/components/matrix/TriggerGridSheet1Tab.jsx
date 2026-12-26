import React, { useEffect, useState } from 'react';
import {
  Filter,
  RefreshCw,
  Download,
  Upload,
  Plus,
  Edit3,
  Trash2,
  Lock,
  Search,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { api } from '../../api/client';

const EMPTY_FILTERS = {
  scenario: 'All',
  lob: 'All',
  exception_group: 'All',
  benefit_type: 'All',
  policy_state: 'All',
  language: 'All',
  network: 'All',
  search: '',
};

export default function TriggerGridSheet1Tab({ actorRole, onDataChanged }) {
  const isAdmin = actorRole === 'Admin';
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [data, setData] = useState({
    rows: [],
    core_columns: [],
    output_groups: [],
    all_output_groups: [],
    available_filters: {
      lobs: [],
      exception_groups: [],
      benefit_types: [],
      policy_states: [],
      languages: [],
      networks: [],
    },
    all_options: { lobs: [], scenarios: [] },
    total_all: 0,
    total_filtered: 0,
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Edit / Create Modal
  const [editModal, setEditModal] = useState({ open: false, mode: 'create', row: null });
  // Upload Modal
  const [uploadModal, setUploadModal] = useState({ open: false, file: null, mode: 'replace', scope: 'sheet1', busy: false });

  const load = async (active = filters) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getSheet1(active);
      setData(res);
    } catch (e) {
      setError(e.message || 'Failed to load Sheet1 Trigger Grid.');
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
        line_of_business: 'Commercial',
        exception_group_name: '',
        benefit_type: 'Medical',
        policy_state: 'NY',
        drug_name: 'N/A',
        rendering_provider_network: 'ANY',
        preferred_language: 'ANY',
        entity_type: 'N/A',
        request_category: 'N/A',
        stacking_appeal_documents: 'N/A',
        outputs: {},
      },
    });
  };

  const openEdit = (row) => {
    setEditModal({
      open: true,
      mode: 'edit',
      row: { ...row, outputs: { ...(row.outputs || {}) } },
    });
  };

  const saveRow = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      if (editModal.mode === 'create') {
        await api.createSheet1Row(editModal.row, actorRole);
        setMessage('New Sheet1 row added and logged.');
      } else {
        await api.updateSheet1Row(editModal.row.id, editModal.row, actorRole);
        setMessage(`Sheet1 row #${editModal.row.id} updated and logged.`);
      }
      setEditModal({ open: false, mode: 'create', row: null });
      await load(filters);
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const deleteRow = async (row) => {
    if (!window.confirm(`Delete row "${row.line_of_business} / ${row.exception_group_name}"?`)) return;
    setError('');
    try {
      await api.deleteSheet1Row(row.id, actorRole);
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
        const res = await api.uploadSheet1(fd);
        setMessage(`Sheet1 updated: ${res.imported} rows imported (${res.mode}).`);
      }
      setUploadModal({ open: false, file: null, mode: 'replace', scope: 'sheet1', busy: false });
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

  const visibleOutputCols = data.output_groups.flatMap((g) =>
    g.columns.map((c) => ({ ...c, groupLabel: g.label, groupScenario: g.scenario, groupColor: g.color }))
  );

  return (
    <div className="space-y-4">
      {/* Toolbar & Cascading Filters */}
      <div className="p-4 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-900 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-brand-600 dark:text-brand-400" />
            <div>
              <h3 className="text-sm font-bold text-brand-950 dark:text-brand-25">
                NovoLogix Exception Trigger Grid ({data.total_filtered} / {data.total_all} rows)
              </h3>
              <p className="text-[11px] text-brand-700 dark:text-brand-300">
                Full 56-column trigger matrix (Commercial, Essential Plan, Medicaid, Medicare, DSNP). Use <strong>Scenario Focus</strong> to view only Denial / Approval / Split Decision / IRE / etc. columns.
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
              href={api.getSheet1ExportUrl(filters, 'xlsx', actorRole)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-700 hover:bg-brand-800 text-white"
            >
              <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
            </a>
            <a
              href={api.getSheet1ExportUrl(filters, 'csv', actorRole)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700 bg-brand-100 dark:bg-brand-800 hover:bg-brand-200 dark:hover:bg-brand-700"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </a>
            <a
              href={api.getCombinedWorkbookExportUrl(actorRole)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700 hover:bg-brand-100 dark:hover:bg-brand-800"
              title="Download both Sheet1 + Sheet2 in original Excel format"
            >
              <Download className="w-3.5 h-3.5" /> Full Workbook
            </a>
            {isAdmin && (
              <>
                <button
                  onClick={() => setUploadModal({ open: true, file: null, mode: 'replace', scope: 'sheet1', busy: false })}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
                >
                  <Upload className="w-3.5 h-3.5" /> Upload XLSX/CSV
                </button>
                <button
                  onClick={openCreate}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Row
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

        {/* Cascading Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">
              Scenario Focus
            </label>
            <select className={selectCls} value={filters.scenario} onChange={(e) => setF('scenario', e.target.value)}>
              <option value="All">All Groups (20)</option>
              {(data.all_options?.scenarios || []).map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">
              Line of Business
            </label>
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
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">
              Exception Group
            </label>
            <select className={selectCls} value={filters.exception_group} onChange={(e) => setF('exception_group', e.target.value)}>
              <option value="All">All Groups</option>
              {mergeCur(data.available_filters.exception_groups, filters.exception_group).map((g) => (
                <option key={g} value={g}>
                  {g.replace(/\n/g, ' / ')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">
              Benefit Type
            </label>
            <select className={selectCls} value={filters.benefit_type} onChange={(e) => setF('benefit_type', e.target.value)}>
              <option value="All">All Benefits</option>
              {mergeCur(data.available_filters.benefit_types, filters.benefit_type).map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">
              Policy State
            </label>
            <select className={selectCls} value={filters.policy_state} onChange={(e) => setF('policy_state', e.target.value)}>
              <option value="All">All States</option>
              {mergeCur(data.available_filters.policy_states, filters.policy_state).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">
              Language
            </label>
            <select className={selectCls} value={filters.language} onChange={(e) => setF('language', e.target.value)}>
              <option value="All">All Languages</option>
              {mergeCur(data.available_filters.languages, filters.language).map((lg) => (
                <option key={lg} value={lg}>
                  {lg}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">
              Net Check
            </label>
            <select className={selectCls} value={filters.network} onChange={(e) => setF('network', e.target.value)}>
              <option value="All">All</option>
              {mergeCur(data.available_filters.networks, filters.network).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase mb-1 text-brand-800 dark:text-brand-300">
              Search
            </label>
            <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950">
              <Search className="w-3.5 h-3.5 text-brand-400 shrink-0" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => setF('search', e.target.value)}
                placeholder="Letter name..."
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

      {/* Wide Scrollable Trigger Grid Matrix Table */}
      <div className="rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900 overflow-hidden">
        <div className="overflow-x-auto max-h-[600px]">
          <table className="w-max min-w-full text-left text-[11px] border-collapse">
            <thead className="sticky top-0 z-20">
              {/* Row 1: Grouped Scenario Headers */}
              <tr>
                <th
                  colSpan={10 + (isAdmin ? 1 : 0)}
                  className="px-3 py-2 bg-brand-900 text-white font-bold uppercase tracking-wider text-center border border-brand-700"
                >
                  Trigger Criteria (Columns A–J){filters.scenario !== 'All' ? ` • Filtered: ${filters.scenario}` : ''}
                </th>
                {data.output_groups.map((grp) => (
                  <th
                    key={grp.id}
                    colSpan={grp.columns.length}
                    className="px-2 py-2 text-center font-bold border border-brand-300 dark:border-brand-700 bg-brand-200 dark:bg-brand-800 text-brand-950 dark:text-brand-50"
                    title={grp.status_note}
                  >
                    <div>{grp.label}</div>
                    <div className="text-[9px] font-normal opacity-80">{grp.status_note}</div>
                  </th>
                ))}
              </tr>
              {/* Row 2: Column Names & Channel / Recipient */}
              <tr className="bg-brand-100 dark:bg-brand-950 text-brand-950 dark:text-brand-100">
                {isAdmin && (
                  <th className="px-2 py-2 border border-brand-200 dark:border-brand-800 sticky left-0 z-30 bg-brand-100 dark:bg-brand-950">
                    Edit
                  </th>
                )}
                {data.core_columns.map((c, idx) => (
                  <th
                    key={c.key}
                    className={`px-2.5 py-2 border border-brand-200 dark:border-brand-800 min-w-[130px] font-semibold ${
                      idx === 0 ? (isAdmin ? 'sticky left-[68px] z-30 bg-brand-100 dark:bg-brand-950' : 'sticky left-0 z-30 bg-brand-100 dark:bg-brand-950') : ''
                    }`}
                  >
                    {c.label}
                  </th>
                ))}
                {visibleOutputCols.map((c) => (
                  <th
                    key={c.col}
                    className="px-2.5 py-1.5 border border-brand-200 dark:border-brand-800 min-w-[190px] font-semibold"
                  >
                    <div className="text-[9px] font-mono text-brand-600 dark:text-brand-300">{c.col} • {c.channel}</div>
                    <div>{c.recipient}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.id} className="hover:bg-brand-50 dark:hover:bg-brand-800/50 transition">
                  {isAdmin && (
                    <td className="px-2 py-2 border border-brand-100 dark:border-brand-800 sticky left-0 z-10 bg-brand-25 dark:bg-brand-900 whitespace-nowrap">
                      <button
                        onClick={() => openEdit(row)}
                        className="p-1 rounded hover:bg-brand-200 dark:hover:bg-brand-700 text-brand-700 dark:text-brand-300"
                        title="Edit Row"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteRow(row)}
                        className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-300 ml-0.5"
                        title="Delete Row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                  {data.core_columns.map((c, idx) => (
                    <td
                      key={c.key}
                      className={`px-2.5 py-2 border border-brand-100 dark:border-brand-800 align-top whitespace-pre-wrap ${
                        idx === 0
                          ? `font-semibold ${isAdmin ? 'sticky left-[68px]' : 'sticky left-0'} z-10 bg-brand-25 dark:bg-brand-900`
                          : ''
                      }`}
                    >
                      {row[c.key]}
                    </td>
                  ))}
                  {visibleOutputCols.map((c) => {
                    const v = row.outputs?.[c.col] || '';
                    const isEmpty = !v || v === 'N/A';
                    return (
                      <td
                        key={c.col}
                        className={`px-2.5 py-2 border border-brand-100 dark:border-brand-800 align-top whitespace-pre-wrap text-[10px] ${
                          isEmpty ? 'opacity-40 text-center' : 'font-medium text-brand-950 dark:text-brand-50'
                        }`}
                      >
                        {v || '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {!loading && data.rows.length === 0 && (
                <tr>
                  <td colSpan={15} className="px-4 py-8 text-center text-brand-600 dark:text-brand-300">
                    No Sheet1 trigger rows match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin Edit / Add Modal */}
      {editModal.open && editModal.row && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={saveRow}
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-brand-300 dark:border-brand-700 bg-brand-25 dark:bg-brand-900 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editModal.mode === 'create' ? 'Add New Sheet1 Trigger Grid Row' : `Edit Sheet1 Row #${editModal.row.id}`}
              </h3>
              <button type="button" onClick={() => setEditModal({ open: false, mode: 'create', row: null })}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.core_columns.map((c) => (
                <div key={c.key}>
                  <label className="block text-[10px] font-bold uppercase mb-1">{c.label}</label>
                  <input
                    className={selectCls}
                    value={editModal.row[c.key] || ''}
                    onChange={(e) =>
                      setEditModal((m) => ({ ...m, row: { ...m.row, [c.key]: e.target.value } }))
                    }
                  />
                </div>
              ))}
            </div>

            <div className="space-y-3 pt-2 border-t border-brand-200 dark:border-brand-800">
              <h4 className="text-xs font-bold uppercase text-brand-700 dark:text-brand-300">
                Letter &amp; Output Columns {filters.scenario !== 'All' ? `(Showing ${filters.scenario})` : '(All Groups)'}
              </h4>
              {data.output_groups.map((grp) => (
                <div key={grp.id} className="p-3 rounded-lg border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/60 space-y-2">
                  <div className="text-xs font-bold">{grp.label} <span className="font-normal opacity-70">— {grp.status_note}</span></div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    {grp.columns.map((col) => (
                      <div key={col.col}>
                        <label className="block text-[10px] font-mono mb-0.5">{col.col}: {col.recipient} ({col.channel})</label>
                        <textarea
                          rows={2}
                          className={`${selectCls} font-mono text-[10px]`}
                          value={editModal.row.outputs?.[col.col] || ''}
                          onChange={(e) =>
                            setEditModal((m) => ({
                              ...m,
                              row: {
                                ...m.row,
                                outputs: { ...(m.row.outputs || {}), [col.col]: e.target.value },
                              },
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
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
              <h3 className="text-base font-bold">Upload Trigger Grid Excel / CSV</h3>
              <button type="button" onClick={() => setUploadModal({ open: false, file: null, mode: 'replace', scope: 'sheet1', busy: false })}>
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
                <option value="sheet1">Update Trigger Grid Only (.xlsx or .csv)</option>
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
                onClick={() => setUploadModal({ open: false, file: null, mode: 'replace', scope: 'sheet1', busy: false })}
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
