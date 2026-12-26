import React, { useEffect, useState } from 'react';
import {
  Upload,
  Download,
  CheckCircle2,
  Clock,
  FileText,
  Columns,
  AlignLeft,
  X,
  FileDown,
  Sparkles,
  Copy,
  Check,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { api } from '../../api/client';
import DraftableCompareWorkspace from './DraftableCompareWorkspace';

const TASK_CATEGORIES = [
  'FAX Forms Content Tests',
  'Fax Form Trigger Tests',
  'Fax Form Builds',
  'Letter Builds/Edit',
  'Letter Content Tests',
  'Letter Trigger Tests',
  'Med Policy Builds',
  'Med Policy Content Tests',
  'Med Policy Trigger Tests',
  'Other Items',
];

const SCENARIOS = [
  'Denial',
  'Approval',
  'Split Decision',
  'IRE Review',
  'VT Acknowledgement',
  'Pending / Additional Info',
  'Dismissal',
  'Withdrawal',
];

export default function WordingAnalysisCompare({
  initialParams = {},
  onClearInitialParams,
  actorRole,
}) {
  const [comparisons, setComparisons] = useState([]);
  const [activeDetail, setActiveDetail] = useState(null);
  const [diffMode, setDiffMode] = useState('side-by-side'); // 'side-by-side' | 'unified'
  const [filters, setFilters] = useState({
    client: 'All',
    folder_group: 'All',
    delta_range: initialParams.delta_range || 'All',
    audit_status: 'All',
  });
  const [docs, setDocs] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Upload Changed Document Modal
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadDocId, setUploadDocId] = useState('');
  const [uploadBaseVersion, setUploadBaseVersion] = useState('');
  const [uploadVersion, setUploadVersion] = useState('v4');
  const [uploadClient, setUploadClient] = useState('All');
  const [uploadTask, setUploadTask] = useState('All');
  const [uploadScenario, setUploadScenario] = useState('All');
  const [uploadChannel, setUploadChannel] = useState('All');
  const [uploadLob, setUploadLob] = useState('All');
  const [uploadFile, setUploadFile] = useState(null);
  const [pastedText, setPastedText] = useState('');
  const [uploading, setUploading] = useState(false);

  // Audit Report Modal
  const [reportModal, setReportModal] = useState({ open: false, markdown: '', loading: false, copied: false });

  const loadComparisons = async (selectId = null) => {
    setLoading(true);
    setError('');
    try {
      const list = await api.listComparisons(filters);
      setComparisons(list);
      const targetId = selectId || initialParams.comparisonId || activeDetail?.id || list[0]?.id;
      if (targetId && list.some((c) => c.id === targetId)) {
        const detail = await api.getComparisonDetail(targetId);
        setActiveDetail(detail);
      } else if (list.length > 0) {
        const detail = await api.getComparisonDetail(list[0].id);
        setActiveDetail(detail);
      } else {
        setActiveDetail(null);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.getRepository().then((res) => {
      setDocs(res);
      if (res.length > 0 && !uploadDocId) {
        setUploadDocId(String(res[0].id));
      }
    });
    api.getClients().then(setClients);
  }, []);

  useEffect(() => {
    if (initialParams.uploadDocId) {
      setUploadDocId(String(initialParams.uploadDocId));
      setShowUploadModal(true);
      onClearInitialParams?.();
    } else if (initialParams.delta_range) {
      setFilters((prev) => ({ ...prev, delta_range: initialParams.delta_range }));
      onClearInitialParams?.();
    } else if (initialParams.comparisonId) {
      loadComparisons(initialParams.comparisonId);
      onClearInitialParams?.();
    }
  }, [initialParams]);

  useEffect(() => {
    loadComparisons();
  }, [filters]);

  const handleSelectComparison = async (id) => {
    try {
      const detail = await api.getComparisonDetail(id);
      setActiveDetail(detail);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleToggleStatus = async (comp) => {
    const nextStatus = comp.audit_status === 'Reviewed' ? 'Pending Review' : 'Reviewed';
    try {
      await api.updateComparisonStatus(comp.id, nextStatus, actorRole);
      await loadComparisons(comp.id);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!uploadDocId || (!uploadFile && !pastedText.trim())) {
      setError('Select a file or paste revised document text before comparing.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('document_id', uploadDocId);
      fd.append('new_version', uploadVersion || 'v4');
      if (uploadBaseVersion.trim()) fd.append('base_version', uploadBaseVersion.trim());
      if (uploadClient !== 'All') fd.append('client', uploadClient);
      if (uploadTask !== 'All') fd.append('task_category', uploadTask);
      if (uploadScenario !== 'All') fd.append('scenario_group', uploadScenario);
      if (uploadChannel !== 'All') fd.append('delivery_channel', uploadChannel);
      if (uploadLob !== 'All') fd.append('lob', uploadLob);
      fd.append('actor_role', actorRole);
      if (uploadFile) fd.append('file', uploadFile);
      else fd.append('pasted_text', pastedText);

      const detail = await api.uploadChangedDocument(fd);
      setActiveDetail(detail);
      setShowUploadModal(false);
      setUploadFile(null);
      setPastedText('');
      await loadComparisons(detail.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleGenerateReport = async () => {
    if (!activeDetail) return;
    setReportModal({ open: true, markdown: '', loading: true, copied: false });
    try {
      const res = await api.getAuditReport(activeDetail.id, actorRole);
      setReportModal({ open: true, markdown: res.markdown, loading: false, copied: false });
    } catch (err) {
      setReportModal({ open: true, markdown: `Error generating report: ${err.message}`, loading: false, copied: false });
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([reportModal.markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit_report_${activeDetail?.old_version}_to_${activeDetail?.new_version}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const deltaBarHex = (pct) => {
    if (pct >= 30) return '#EF4444'; // Red >= 30%
    if (pct >= 10) return '#F59E0B'; // Amber 10-30%
    return '#3B82F6'; // Blue < 10%
  };

  const deltaBadgeClass = (pct) => {
    if (pct >= 30) return 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200';
    if (pct >= 10) return 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200';
    return 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200';
  };

  const selectClass =
    'rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950 text-brand-950 dark:text-brand-50 px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500';

  const chartData = [...comparisons]
    .reverse()
    .map((c) => ({
      id: c.id,
      label: `${c.compared_date} (${c.old_version}→${c.new_version})`,
      shortDate: c.compared_date,
      delta: c.delta_percent,
      name: c.document_name,
    }));

  const sideBySideRows = activeDetail?.diff_data?.side_by_side || [];
  const lineDiffRows = activeDetail?.diff_data?.line_diffs || [];
  const clauseSummary = activeDetail?.diff_data?.clause_summary || [];
  const stats = activeDetail?.diff_data?.stats || {};

  return (
    <div className="space-y-6">
      {/* Draftable-Style 3-Pane Local Confidential Word Comparison */}
      <DraftableCompareWorkspace preloadedComparison={activeDetail} actorRole={actorRole} />

      {/* Header & Action Bar */}
      <div className="p-5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-brand-950 dark:text-brand-25">
              Wording Analysis &amp; Compare (Live Diff Engine)
            </h2>
            <p className="text-xs text-brand-700 dark:text-brand-300">
              Real FastAPI diffing with exact % Delta, Side-by-Side Comparison, Clause Audit Summary, PDF/Markdown reports &amp; CSV/JSON exports.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {actorRole !== 'Viewer' && (
              <button
                onClick={() => setShowUploadModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white transition"
              >
                <Upload className="w-3.5 h-3.5" /> Upload Changed Document
              </button>
            )}
            <button
              onClick={handleGenerateReport}
              disabled={!activeDetail}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-brand-700 hover:bg-brand-800 disabled:opacity-50 text-white transition"
            >
              <Sparkles className="w-3.5 h-3.5" /> Generate Audit Report
            </button>
            {activeDetail && (
              <a
                href={api.getAuditPdfUrl(activeDetail.id, actorRole)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700 bg-brand-100 dark:bg-brand-800 text-brand-900 dark:text-brand-50 hover:bg-brand-200 dark:hover:bg-brand-700 transition"
              >
                <FileDown className="w-3.5 h-3.5" /> Export Audit PDF
              </a>
            )}
            <a
              href={api.exportAuditLogsCsvUrl}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700 hover:bg-brand-100 dark:hover:bg-brand-800 transition"
            >
              <Download className="w-3.5 h-3.5" /> CSV Logs
            </a>
            <a
              href={api.exportAuditLogsJsonUrl}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700 hover:bg-brand-100 dark:hover:bg-brand-800 transition"
            >
              <Download className="w-3.5 h-3.5" /> JSON Logs
            </a>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            className={selectClass}
            value={filters.client}
            onChange={(e) => setFilters((f) => ({ ...f, client: e.target.value }))}
          >
            <option value="All">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            className={selectClass}
            value={filters.folder_group}
            onChange={(e) => setFilters((f) => ({ ...f, folder_group: e.target.value }))}
          >
            <option value="All">All Folder Groups</option>
            <option value="Letters">Letters</option>
            <option value="Templates">Templates</option>
            <option value="Fax Forms">Fax Forms</option>
          </select>

          <select
            className={selectClass}
            value={filters.delta_range}
            onChange={(e) => setFilters((f) => ({ ...f, delta_range: e.target.value }))}
          >
            <option value="All">All % Change Ranges</option>
            <option value="high">High (≥ 30% • Red)</option>
            <option value="medium">Medium (10%–30% • Amber)</option>
            <option value="low">Low (&lt; 10% • Blue)</option>
          </select>

          <select
            className={selectClass}
            value={filters.audit_status}
            onChange={(e) => setFilters((f) => ({ ...f, audit_status: e.target.value }))}
          >
            <option value="All">All Audit Statuses</option>
            <option value="Reviewed">Reviewed</option>
            <option value="Pending Review">Pending Review</option>
          </select>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-200 text-xs">
            {error}
          </div>
        )}
      </div>

      {/* Interactive Chart & Logged Version Shifts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-brand-950 dark:text-brand-25">
              Modification % Over Time
            </h3>
            <div className="flex items-center gap-3 text-[10px] font-semibold">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-red-500" /> ≥30%</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> 10–30%</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-blue-500" /> &lt;10%</span>
            </div>
          </div>
          <div className="h-56">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 12, left: -15, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#9E77ED" strokeOpacity={0.2} />
                  <XAxis dataKey="shortDate" tick={{ fontSize: 10, fill: 'currentColor' }} />
                  <YAxis tick={{ fontSize: 10, fill: 'currentColor' }} unit="%" />
                  <Tooltip
                    cursor={{ fill: 'rgba(127, 86, 217, 0.14)' }}
                    formatter={(val) => [`${val}% Delta`, 'Modification']}
                    labelFormatter={(lbl, payload) => payload?.[0]?.payload?.name || lbl}
                    contentStyle={{
                      backgroundColor: '#1E1B4B',
                      borderColor: '#7F56D9',
                      borderWidth: '1px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                      borderRadius: '10px',
                      boxShadow: '0 10px 25px rgba(0,0,0,0.35)',
                    }}
                    labelStyle={{ color: '#E9D7FE', fontWeight: 700, marginBottom: '2px' }}
                    itemStyle={{ color: '#FFFFFF', fontWeight: 600 }}
                  />
                  <Bar
                    dataKey="delta"
                    radius={[6, 6, 0, 0]}
                    cursor="pointer"
                    onClick={(entry) => entry?.id && handleSelectComparison(entry.id)}
                  >
                    {chartData.map((entry, idx) => (
                      <Cell key={idx} fill={deltaBarHex(entry.delta)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-brand-600 dark:text-brand-300">
                No comparisons match the active filters.
              </div>
            )}
          </div>
        </div>

        <div className="p-5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-brand-950 dark:text-brand-25">
              Auditable Version Shifts ({comparisons.length})
            </h3>
            {loading && <span className="text-xs opacity-70">Syncing...</span>}
          </div>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {comparisons.map((c) => (
              <div
                key={c.id}
                onClick={() => handleSelectComparison(c.id)}
                className={`p-3 rounded-lg border cursor-pointer flex items-center justify-between gap-2 transition ${
                  activeDetail?.id === c.id
                    ? 'border-brand-500 bg-brand-100 dark:bg-brand-800'
                    : 'border-brand-200 dark:border-brand-800 hover:bg-brand-50 dark:hover:bg-brand-800/50'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-mono font-semibold truncate text-brand-950 dark:text-brand-50">
                    {c.document_name}
                  </p>
                  <p className="text-[11px] text-brand-700 dark:text-brand-300">
                    {c.client} • {c.old_version} → {c.new_version} •{' '}
                    <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${deltaBadgeClass(c.delta_percent)}`}>
                      {c.delta_percent}% Δ
                    </span>
                  </p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleStatus(c);
                  }}
                  className={`shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition ${
                    c.audit_status === 'Reviewed'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                      : 'bg-brand-200 text-brand-900 dark:bg-brand-700 dark:text-brand-50'
                  }`}
                >
                  {c.audit_status === 'Reviewed' ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <Clock className="w-3 h-3" />
                  )}
                  {c.audit_status}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Diff Viewer & Clause Summary */}
      {activeDetail && (
        <>
          <div className="rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900 overflow-hidden">
            <div className="px-5 py-3 border-b border-brand-200 dark:border-brand-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-brand-950 dark:text-brand-25 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  Version Comparison Visualizer ({activeDetail.old_version} → {activeDetail.new_version})
                </h3>
                <p className="text-[11px] font-mono text-brand-700 dark:text-brand-300 mt-0.5">
                  {activeDetail.document_name}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${deltaBadgeClass(activeDetail.delta_percent)}`}>
                  {activeDetail.delta_percent}% Delta
                </span>
                <span className="text-[11px] text-brand-700 dark:text-brand-300">
                  +{stats.added_lines || 0} / -{stats.deleted_lines || 0} / ~{stats.modified_lines || 0}
                </span>
                <div className="inline-flex rounded-lg border border-brand-300 dark:border-brand-700 overflow-hidden">
                  <button
                    onClick={() => setDiffMode('side-by-side')}
                    className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold ${
                      diffMode === 'side-by-side'
                        ? 'bg-brand-600 text-white'
                        : 'bg-brand-50 dark:bg-brand-950 text-brand-900 dark:text-brand-200'
                    }`}
                  >
                    <Columns className="w-3 h-3" /> Side-by-Side
                  </button>
                  <button
                    onClick={() => setDiffMode('unified')}
                    className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold ${
                      diffMode === 'unified'
                        ? 'bg-brand-600 text-white'
                        : 'bg-brand-50 dark:bg-brand-950 text-brand-900 dark:text-brand-200'
                    }`}
                  >
                    <AlignLeft className="w-3 h-3" /> Unified
                  </button>
                </div>
              </div>
            </div>

            {diffMode === 'side-by-side' ? (
              <div className="overflow-x-auto max-h-[440px]">
                <table className="w-full text-[11px] font-mono border-collapse">
                  <thead className="bg-brand-100 dark:bg-brand-950 text-brand-900 dark:text-brand-200 sticky top-0">
                    <tr>
                      <th className="w-10 px-2 py-2 text-right border-r border-brand-200 dark:border-brand-800">#</th>
                      <th className="w-[48%] px-3 py-2 text-left border-r border-brand-300 dark:border-brand-700">
                        Historical Version ({activeDetail.old_version})
                      </th>
                      <th className="w-10 px-2 py-2 text-right border-r border-brand-200 dark:border-brand-800">#</th>
                      <th className="w-[48%] px-3 py-2 text-left">
                        Revised Active Version ({activeDetail.new_version})
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-100 dark:divide-brand-800/60">
                    {sideBySideRows.map((row, idx) => {
                      const leftBg =
                        row.type === 'deleted'
                          ? 'bg-red-500/15 text-red-900 dark:text-red-200'
                          : row.type === 'modified'
                          ? 'bg-amber-500/15 text-amber-950 dark:text-amber-100'
                          : '';
                      const rightBg =
                        row.type === 'added'
                          ? 'bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                          : row.type === 'modified'
                          ? 'bg-emerald-500/15 text-emerald-950 dark:text-emerald-100'
                          : '';
                      return (
                        <tr key={idx}>
                          <td className={`px-2 py-1 text-right opacity-60 select-none border-r border-brand-200 dark:border-brand-800 ${leftBg}`}>
                            {row.old_line ?? ''}
                          </td>
                          <td className={`px-3 py-1 whitespace-pre-wrap break-words align-top border-r border-brand-300 dark:border-brand-700 ${leftBg}`}>
                            {row.old_text}
                          </td>
                          <td className={`px-2 py-1 text-right opacity-60 select-none border-r border-brand-200 dark:border-brand-800 ${rightBg}`}>
                            {row.new_line ?? ''}
                          </td>
                          <td className={`px-3 py-1 whitespace-pre-wrap break-words align-top ${rightBg}`}>
                            {row.new_text}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 font-mono text-xs overflow-x-auto space-y-0.5 max-h-[440px]">
                {lineDiffRows.map((line, i) => {
                  const bg =
                    line.type === 'added'
                      ? 'bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                      : line.type === 'deleted'
                      ? 'bg-red-500/15 text-red-900 dark:text-red-200'
                      : '';
                  return (
                    <div key={i} className={`flex gap-3 px-2 py-0.5 rounded ${bg}`}>
                      <span className="w-8 opacity-50 select-none text-right">{line.old_line ?? ''}</span>
                      <span className="w-8 opacity-50 select-none text-right">{line.new_line ?? ''}</span>
                      <span className="w-4 select-none font-bold">
                        {line.type === 'added' ? '+' : line.type === 'deleted' ? '-' : ' '}
                      </span>
                      <span className="whitespace-pre-wrap">{line.text}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tabular Clause Change Audit Summary */}
          <div className="rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900 overflow-hidden">
            <div className="px-5 py-3 border-b border-brand-200 dark:border-brand-800">
              <h3 className="text-sm font-bold text-brand-950 dark:text-brand-25">
                Tabular Clause Change Audit Summary ({clauseSummary.length} clauses)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-brand-100 dark:bg-brand-950 text-brand-900 dark:text-brand-200 uppercase">
                  <tr>
                    <th className="px-4 py-3 w-44">Section Name</th>
                    <th className="px-4 py-3">Historical Wording ({activeDetail.old_version})</th>
                    <th className="px-4 py-3">Revised Active Wording ({activeDetail.new_version})</th>
                    <th className="px-4 py-3 w-28">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-100 dark:divide-brand-800">
                  {clauseSummary.map((row, idx) => {
                    const actionStyle =
                      row.action === 'ADDED'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                        : row.action === 'DELETED'
                        ? 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200';
                    return (
                      <tr key={idx} className="hover:bg-brand-50 dark:hover:bg-brand-800/50">
                        <td className="px-4 py-3 font-semibold align-top">{row.section_name}</td>
                        <td className="px-4 py-3 whitespace-pre-wrap align-top text-brand-800 dark:text-brand-200">
                          {row.historical_wording}
                        </td>
                        <td className="px-4 py-3 whitespace-pre-wrap align-top text-brand-950 dark:text-brand-50">
                          {row.revised_wording}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${actionStyle}`}>
                            {row.action}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {clauseSummary.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-brand-600 dark:text-brand-300">
                        No structural clause changes detected between these versions.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Upload Changed Document Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleUploadSubmit}
            className="w-full max-w-2xl rounded-2xl border border-brand-300 dark:border-brand-700 bg-brand-25 dark:bg-brand-900 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-brand-950 dark:text-brand-25">
                Upload Changed Document &amp; Run Live Diff
              </h3>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="p-1 rounded hover:bg-brand-200 dark:hover:bg-brand-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold uppercase mb-1">Base Template</label>
                <select
                  value={uploadDocId}
                  onChange={(e) => setUploadDocId(e.target.value)}
                  className={`${selectClass} w-full font-mono`}
                >
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.file_name} ({d.current_version})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase mb-1">New Version Tag</label>
                <input
                  required
                  value={uploadVersion}
                  onChange={(e) => setUploadVersion(e.target.value)}
                  placeholder="e.g. v4"
                  className={`${selectClass} w-full`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase mb-1">
                  Compare Against Version (Optional)
                </label>
                <input
                  value={uploadBaseVersion}
                  onChange={(e) => setUploadBaseVersion(e.target.value)}
                  placeholder="Latest stored if blank"
                  className={`${selectClass} w-full`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase mb-1">Client Override</label>
                <select value={uploadClient} onChange={(e) => setUploadClient(e.target.value)} className={`${selectClass} w-full`}>
                  <option value="All">Keep Existing</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase mb-1">Task Category</label>
                <select value={uploadTask} onChange={(e) => setUploadTask(e.target.value)} className={`${selectClass} w-full`}>
                  <option value="All">Keep Existing</option>
                  {TASK_CATEGORIES.map((tc) => (
                    <option key={tc} value={tc}>
                      {tc}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase mb-1">Scenario / Status</label>
                <select value={uploadScenario} onChange={(e) => setUploadScenario(e.target.value)} className={`${selectClass} w-full`}>
                  <option value="All">Keep Existing</option>
                  {SCENARIOS.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold uppercase mb-1">Channel</label>
                  <select value={uploadChannel} onChange={(e) => setUploadChannel(e.target.value)} className={`${selectClass} w-full`}>
                    <option value="All">Keep</option>
                    <option value="FTP">FTP</option>
                    <option value="FAX">FAX</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase mb-1">LOB</label>
                  <select value={uploadLob} onChange={(e) => setUploadLob(e.target.value)} className={`${selectClass} w-full`}>
                    <option value="All">Keep</option>
                    <option value="COMMERCIAL">Commercial</option>
                    <option value="MEDICAID">Medicaid</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase mb-1">
                Upload File (.txt, .md, .csv, .json, .docx, .pdf)
              </label>
              <input
                type="file"
                accept=".txt,.md,.csv,.json,.rtf,.docx,.pdf"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-brand-600 file:text-white file:text-xs file:font-semibold hover:file:bg-brand-700"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase mb-1">
                Or Paste Revised Template Text Directly
              </label>
              <textarea
                rows={5}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={'Document: MVP ADL Pre-Service Denial Mem\nVersion: v4\nDenial Reason:\nUpdated criteria...'}
                className={`${selectClass} w-full font-mono`}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white"
              >
                {uploading ? 'Comparing...' : 'Upload & Run Diff'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Generate Audit Report Modal */}
      {reportModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-brand-300 dark:border-brand-700 bg-brand-25 dark:bg-brand-900 shadow-2xl p-6 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Generated Regulatory Audit Report</h3>
              <button
                onClick={() => setReportModal({ open: false, markdown: '', loading: false, copied: false })}
                className="p-1 rounded hover:bg-brand-200 dark:hover:bg-brand-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-50 dark:bg-brand-950 p-4">
              {reportModal.loading ? (
                <p className="text-xs">Generating compliance audit report...</p>
              ) : (
                <pre className="text-xs font-mono whitespace-pre-wrap">{reportModal.markdown}</pre>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(reportModal.markdown);
                  setReportModal((r) => ({ ...r, copied: true }));
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700"
              >
                {reportModal.copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {reportModal.copied ? 'Copied' : 'Copy Markdown'}
              </button>
              <button
                onClick={handleDownloadMarkdown}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
              >
                <Download className="w-3.5 h-3.5" /> Download .md
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
