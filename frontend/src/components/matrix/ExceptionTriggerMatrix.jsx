import React, { useEffect, useState } from 'react';
import {
  Filter,
  RefreshCw,
  FileText,
  Download,
  Plus,
  Trash2,
  ShieldCheck,
  Search,
  GitCompare,
  FileSpreadsheet,
  BookOpen,
} from 'lucide-react';
import { api } from '../../api/client';
import TriggerGridSheet1Tab from './TriggerGridSheet1Tab';
import LetterCatalogSheet2Tab from './LetterCatalogSheet2Tab';
import ConventionLegend from './ConventionLegend';
import TemplateDocumentsPanel from '../repository/TemplateDocumentsPanel';
import DocumentViewer from '../repository/DocumentViewer';

const EMPTY_FILTERS = {
  scenario: 'All',
  client: 'All',
  task_category: 'All',
  channel: 'All',
  pa_priority: 'All',
  trigger_type: 'All',
  lob: 'All',
  search: '',
};

const SCENARIO_LIST = [
  'Denial',
  'Approval',
  'Split Decision',
  'IRE Review',
  'VT Acknowledgement',
  'Pending / Additional Info',
  'Dismissal',
  'Withdrawal',
];

export default function ExceptionTriggerMatrix({
  initialFilters = {},
  onClearInitialFilters,
  actorRole,
  onOpenCompare,
}) {
  const [matrixSubTab, setMatrixSubTab] = useState('summary'); // 'summary' | 'sheet1' | 'sheet2'
  const [counts, setCounts] = useState({ sheet1: 40, sheet2: 167 });
  const [linkedPanelTemplate, setLinkedPanelTemplate] = useState(null);
  const [viewLinkedDocId, setViewLinkedDocId] = useState(null);
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS, ...initialFilters });

  const refreshCounts = () => {
    api.getSheet1({}).then((r) => setCounts((c) => ({ ...c, sheet1: r.total_all }))).catch(() => {});
    api.getSheet2({}).then((r) => setCounts((c) => ({ ...c, sheet2: r.total_all }))).catch(() => {});
  };

  useEffect(() => {
    refreshCounts();
  }, []);
  const [selectedTemplate, setSelectedTemplate] = useState('All');
  const [data, setData] = useState({
    rules: [],
    matching_templates: [],
    available_filters: {
      scenarios: [],
      clients: [],
      task_categories: [],
      channels: [],
      pa_priorities: [],
      trigger_types: [],
      lobs: [],
      template_names: [],
    },
    all_options: {
      scenarios: SCENARIO_LIST,
      clients: [],
      task_categories: [],
      channels: ['FTP', 'FAX'],
      pa_priorities: ['Any', 'Normal', 'Urgent'],
      trigger_types: ['Automated', 'Manual Only'],
      lobs: ['MEDICAID', 'COMMERCIAL'],
    },
    summary: {
      total_rules: 0,
      total_matching_templates: 0,
      ftp_count: 0,
      fax_count: 0,
      medicaid_count: 0,
      commercial_count: 0,
      manual_rule_count: 0,
    },
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showAddRule, setShowAddRule] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    rule_name: '',
    scenario_group: 'Denial',
    status_condition: 'Denied',
    pa_priority: 'Any',
    trigger_type: 'Automated',
    translation_note: 'Commercial / Standard',
    role_requirement: 'Standard',
    delivery_channels: 'FTP,FAX',
    outputs: 'DENIAL FTP,DENIAL FAX',
    notes: '',
  });

  useEffect(() => {
    if (Object.keys(initialFilters).length > 0) {
      setFilters((prev) => ({ ...prev, ...initialFilters }));
      if (initialFilters.task_category || initialFilters.scenario) {
        setMatrixSubTab('summary');
      }
      onClearInitialFilters?.();
    }
  }, [initialFilters]);

  const fetchMatrix = async (activeFilters) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getMatrix(activeFilters);
      setData(res);
      setSelectedTemplate('All');
    } catch (e) {
      setError(e.message || 'Failed to load Exception Trigger Matrix.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => fetchMatrix(filters), 120);
    return () => clearTimeout(t);
  }, [filters]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS);
    setSelectedTemplate('All');
  };

  const handleAddRule = async (e) => {
    e.preventDefault();
    try {
      await api.createMatrixRule(ruleForm, actorRole);
      setShowAddRule(false);
      setRuleForm({
        ...ruleForm,
        rule_name: '',
        notes: '',
      });
      await fetchMatrix(filters);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteRule = async (id) => {
    if (!window.confirm('Delete this trigger rule from the matrix?')) return;
    try {
      await api.deleteMatrixRule(id, actorRole);
      await fetchMatrix(filters);
    } catch (err) {
      setError(err.message);
    }
  };

  const visibleTemplates =
    selectedTemplate === 'All'
      ? data.matching_templates
      : data.matching_templates.filter((t) => t.file_name === selectedTemplate);

  // Helper: ensure current selected value stays visible even when options narrow
  const mergeCurrent = (options, current) => {
    if (!current || current === 'All') return options;
    return options.includes(current) ? options : [current, ...options];
  };

  const clientOptions = mergeCurrent(data.available_filters.clients, filters.client);
  const taskOptions = mergeCurrent(data.available_filters.task_categories, filters.task_category);
  const channelOptions = mergeCurrent(data.available_filters.channels, filters.channel);
  const lobOptions = mergeCurrent(data.available_filters.lobs, filters.lob);
  const priorityOptions = mergeCurrent(data.available_filters.pa_priorities, filters.pa_priority);
  const triggerOptions = mergeCurrent(data.available_filters.trigger_types, filters.trigger_type);

  const selectClass =
    'w-full rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950 text-brand-950 dark:text-brand-50 px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500';

  const s = data.summary;

  return (
    <div className="space-y-5">
      {/* Separate Data Sub-Tabs: Sheet1 vs Sheet2 vs Summary Rules */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-100/70 dark:bg-brand-900">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setMatrixSubTab('summary')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
              matrixSubTab === 'summary'
                ? 'bg-brand-600 text-white shadow'
                : 'bg-brand-25 dark:bg-brand-950 text-brand-900 dark:text-brand-200 hover:bg-brand-200 dark:hover:bg-brand-800'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            Summary Rules &amp; Templates (100)
          </button>
          <button
            onClick={() => setMatrixSubTab('sheet1')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
              matrixSubTab === 'sheet1'
                ? 'bg-brand-600 text-white shadow'
                : 'bg-brand-25 dark:bg-brand-950 text-brand-900 dark:text-brand-200 hover:bg-brand-200 dark:hover:bg-brand-800'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Trigger Grid Matrix ({counts.sheet1})
          </button>
          <button
            onClick={() => setMatrixSubTab('sheet2')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
              matrixSubTab === 'sheet2'
                ? 'bg-brand-600 text-white shadow'
                : 'bg-brand-25 dark:bg-brand-950 text-brand-900 dark:text-brand-200 hover:bg-brand-200 dark:hover:bg-brand-800'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Medicare &amp; Medicaid Letters ({counts.sheet2})
          </button>
        </div>
        <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-800 dark:text-brand-200">
          {actorRole === 'Admin' ? 'Admin Edit & Upload Enabled' : `Mode: ${actorRole} (Read-Only)`}
        </span>
      </div>

      {matrixSubTab === 'sheet1' && (
        <TriggerGridSheet1Tab actorRole={actorRole} onDataChanged={refreshCounts} />
      )}

      {matrixSubTab === 'sheet2' && (
        <LetterCatalogSheet2Tab actorRole={actorRole} onDataChanged={refreshCounts} />
      )}

      {matrixSubTab === 'summary' && (
        <div className="space-y-6">
          <ConventionLegend />
          {/* Cascading Multi-Filter Panel */}
      <div className="p-5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter className="w-5 h-5 text-brand-600 dark:text-brand-400" />
            <div>
              <h2 className="text-lg font-bold text-brand-950 dark:text-brand-25">
                Exception Trigger Matrix (Dynamic Cascading Filters)
              </h2>
              <p className="text-xs text-brand-700 dark:text-brand-300">
                Selecting a scenario (e.g., <strong>Denial</strong>) dynamically locks trigger rules, dependent dropdowns, and naming conventions to matching templates only.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={api.getMatrixExportUrl(filters)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700 bg-brand-100 dark:bg-brand-800 text-brand-900 dark:text-brand-50 hover:bg-brand-200 dark:hover:bg-brand-700 transition"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </a>
            {actorRole !== 'Viewer' && (
              <button
                onClick={() => setShowAddRule((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-brand-700 hover:bg-brand-800 text-white transition"
              >
                <Plus className="w-3.5 h-3.5" /> Add Rule
              </button>
            )}
            <button
              onClick={resetFilters}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white transition"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reset Filters
            </button>
          </div>
        </div>

        {/* Filter Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-800 dark:text-brand-300 mb-1">
              Scenario / Outcome
            </label>
            <select
              className={selectClass}
              value={filters.scenario}
              onChange={(e) => updateFilter('scenario', e.target.value)}
            >
              <option value="All">All Scenarios</option>
              {SCENARIO_LIST.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-800 dark:text-brand-300 mb-1">
              Client
            </label>
            <select
              className={selectClass}
              value={filters.client}
              onChange={(e) => updateFilter('client', e.target.value)}
            >
              <option value="All">All Clients ({data.available_filters.clients.length})</option>
              {clientOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-800 dark:text-brand-300 mb-1">
              Delivery Channel
            </label>
            <select
              className={selectClass}
              value={filters.channel}
              onChange={(e) => updateFilter('channel', e.target.value)}
            >
              <option value="All">All Channels</option>
              {channelOptions.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-800 dark:text-brand-300 mb-1">
              Translation / LOB
            </label>
            <select
              className={selectClass}
              value={filters.lob}
              onChange={(e) => updateFilter('lob', e.target.value)}
            >
              <option value="All">All LOBs</option>
              {lobOptions.map((l) => (
                <option key={l} value={l}>
                  {l === 'MEDICAID' ? 'Medicaid Only (Translation)' : 'Commercial'}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-800 dark:text-brand-300 mb-1">
              PA Priority
            </label>
            <select
              className={selectClass}
              value={filters.pa_priority}
              onChange={(e) => updateFilter('pa_priority', e.target.value)}
            >
              <option value="All">All Priorities</option>
              {priorityOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-800 dark:text-brand-300 mb-1">
              Trigger Type
            </label>
            <select
              className={selectClass}
              value={filters.trigger_type}
              onChange={(e) => updateFilter('trigger_type', e.target.value)}
            >
              <option value="All">All Trigger Types</option>
              {triggerOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-800 dark:text-brand-300 mb-1">
              Task Category
            </label>
            <select
              className={selectClass}
              value={filters.task_category}
              onChange={(e) => updateFilter('task_category', e.target.value)}
            >
              <option value="All">All Tasks ({data.available_filters.task_categories.length})</option>
              {taskOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-800 dark:text-brand-300 mb-1">
              Keyword Filter
            </label>
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950">
              <Search className="w-3.5 h-3.5 text-brand-400 shrink-0" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => updateFilter('search', e.target.value)}
                placeholder="Rule or convention..."
                className="w-full bg-transparent text-xs focus:outline-none"
              />
            </div>
          </div>

          {/* Strict Dynamic Naming Convention Dropdown */}
          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-800 dark:text-brand-300 mb-1">
              Naming Convention / Template Dropdown{' '}
              <span className="ml-1 px-2 py-0.5 rounded-full bg-brand-200 dark:bg-brand-800 text-brand-900 dark:text-brand-100 text-[10px] font-bold">
                {filters.scenario === 'All'
                  ? `All Scenarios • ${data.matching_templates.length} templates`
                  : `${filters.scenario} Only • ${data.matching_templates.length} matching`}
              </span>
            </label>
            <select
              className={`${selectClass} font-mono`}
              value={selectedTemplate}
              onChange={(e) => setSelectedTemplate(e.target.value)}
            >
              <option value="All">
                {filters.scenario === 'All'
                  ? `All Matching Templates (${data.matching_templates.length})`
                  : `All ${filters.scenario} Templates Only (${data.matching_templates.length})`}
              </option>
              {data.available_filters.template_names.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Summary Counts Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-1">
          {[
            { label: 'Active Rules', value: s.total_rules },
            { label: 'Templates', value: s.total_matching_templates },
            { label: 'FTP Output', value: s.ftp_count },
            { label: 'FAX Output', value: s.fax_count },
            { label: 'Medicaid', value: s.medicaid_count },
            { label: 'Manual Rules', value: s.manual_rule_count },
          ].map((item) => (
            <div
              key={item.label}
              className="px-3 py-2 rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950/70 flex items-center justify-between"
            >
              <span className="text-[10px] font-semibold uppercase text-brand-700 dark:text-brand-300">
                {item.label}
              </span>
              <span className="text-sm font-extrabold text-brand-950 dark:text-brand-25">
                {item.value}
              </span>
            </div>
          ))}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-200 text-xs">
            {error}
          </div>
        )}
      </div>

      {/* Add Trigger Rule Form */}
      {showAddRule && (
        <form
          onSubmit={handleAddRule}
          className="p-5 rounded-xl border border-brand-300 dark:border-brand-700 bg-brand-100 dark:bg-brand-900 space-y-3"
        >
          <h3 className="text-sm font-bold">Add Custom Exception Trigger Rule</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              required
              placeholder="Rule Name (e.g. EXPEDITED DENIAL LETTERS)"
              value={ruleForm.rule_name}
              onChange={(e) => setRuleForm({ ...ruleForm, rule_name: e.target.value })}
              className={selectClass}
            />
            <select
              className={selectClass}
              value={ruleForm.scenario_group}
              onChange={(e) => setRuleForm({ ...ruleForm, scenario_group: e.target.value })}
            >
              {SCENARIO_LIST.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Status Condition (e.g. Denied)"
              value={ruleForm.status_condition}
              onChange={(e) => setRuleForm({ ...ruleForm, status_condition: e.target.value })}
              className={selectClass}
            />
            <select
              className={selectClass}
              value={ruleForm.pa_priority}
              onChange={(e) => setRuleForm({ ...ruleForm, pa_priority: e.target.value })}
            >
              <option value="Any">Any</option>
              <option value="Normal">Normal</option>
              <option value="Urgent">Urgent</option>
            </select>
            <select
              className={selectClass}
              value={ruleForm.trigger_type}
              onChange={(e) => setRuleForm({ ...ruleForm, trigger_type: e.target.value })}
            >
              <option value="Automated">Automated</option>
              <option value="Manual Only">Manual Only</option>
            </select>
            <input
              placeholder="Delivery Channels (e.g. FTP,FAX)"
              value={ruleForm.delivery_channels}
              onChange={(e) => setRuleForm({ ...ruleForm, delivery_channels: e.target.value })}
              className={selectClass}
            />
            <input
              required
              placeholder="Outputs (e.g. DENIAL FTP,DENIAL FAX)"
              value={ruleForm.outputs}
              onChange={(e) => setRuleForm({ ...ruleForm, outputs: e.target.value })}
              className={selectClass}
            />
            <input
              placeholder="Translation / Role Note"
              value={ruleForm.translation_note}
              onChange={(e) => setRuleForm({ ...ruleForm, translation_note: e.target.value })}
              className={selectClass}
            />
            <input
              placeholder="Operational Notes"
              value={ruleForm.notes}
              onChange={(e) => setRuleForm({ ...ruleForm, notes: e.target.value })}
              className={selectClass}
            />
          </div>
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setShowAddRule(false)}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
            >
              Save Rule
            </button>
          </div>
        </form>
      )}

      {/* Active Trigger Rules Table */}
      <div className="rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900 overflow-hidden">
        <div className="px-5 py-3 border-b border-brand-200 dark:border-brand-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <h3 className="font-semibold text-sm text-brand-950 dark:text-brand-25">
              Active Trigger Rules ({data.rules.length})
            </h3>
          </div>
          {loading && (
            <span className="text-xs text-brand-600 dark:text-brand-300">Updating...</span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-brand-100 dark:bg-brand-950 text-brand-900 dark:text-brand-200 uppercase">
              <tr>
                <th className="px-4 py-3">Rule Name</th>
                <th className="px-4 py-3">Scenario</th>
                <th className="px-4 py-3">Status Condition</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Trigger Type</th>
                <th className="px-4 py-3">Outputs</th>
                <th className="px-4 py-3">Notes / Translation</th>
                {actorRole === 'Admin' && <th className="px-4 py-3 text-right">Del</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-100 dark:divide-brand-800">
              {data.rules.map((rule) => (
                <tr key={rule.id} className="hover:bg-brand-50 dark:hover:bg-brand-800/60 transition">
                  <td className="px-4 py-3 font-semibold text-brand-950 dark:text-brand-50">
                    {rule.rule_name}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-full bg-brand-200 dark:bg-brand-800 text-brand-900 dark:text-brand-100 font-medium text-[10px]">
                      {rule.scenario_group}
                    </span>
                  </td>
                  <td className="px-4 py-3">{rule.status_condition}</td>
                  <td className="px-4 py-3">{rule.pa_priority}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        rule.trigger_type === 'Manual Only'
                          ? 'bg-amber-200/80 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200'
                          : 'bg-brand-100 dark:bg-brand-800 text-brand-800 dark:text-brand-200'
                      }`}
                    >
                      {rule.trigger_type}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-brand-700 dark:text-brand-300">
                    {rule.outputs}
                  </td>
                  <td className="px-4 py-3 text-brand-800 dark:text-brand-200">
                    {rule.notes || rule.translation_note}
                    {rule.role_requirement && rule.role_requirement !== 'Standard' && (
                      <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-200 text-[10px] font-semibold">
                        {rule.role_requirement}
                      </span>
                    )}
                  </td>
                  {actorRole === 'Admin' && (
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleDeleteRule(rule.id)}
                        className="p-1 rounded text-red-600 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50"
                        title="Delete Rule"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {!loading && data.rules.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-brand-600 dark:text-brand-300">
                    No trigger rules match the active filter combination.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Matching Naming Convention Templates Table */}
      <div className="rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900 overflow-hidden">
        <div className="px-5 py-3 border-b border-brand-200 dark:border-brand-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <h3 className="font-semibold text-sm text-brand-950 dark:text-brand-25">
              Filtered Naming Convention Templates ({visibleTemplates.length})
            </h3>
          </div>
          {filters.scenario !== 'All' && (
            <span className="text-[11px] font-semibold text-brand-700 dark:text-brand-300">
              Strictly scoped to: {filters.scenario}
            </span>
          )}
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left text-xs">
            <thead className="bg-brand-100 dark:bg-brand-950 text-brand-900 dark:text-brand-200 uppercase sticky top-0">
              <tr>
                <th className="px-4 py-3">File Name / Convention</th>
                <th className="px-4 py-3">Task Category</th>
                <th className="px-4 py-3">Scenario</th>
                <th className="px-4 py-3">LOB</th>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Linked</th>
                <th className="px-4 py-3 text-right">Compare</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-100 dark:divide-brand-800">
              {visibleTemplates.map((tpl) => (
                <tr key={tpl.id} className="hover:bg-brand-50 dark:hover:bg-brand-800/60 transition">
                  <td className="px-4 py-2.5 font-mono text-[11px] font-medium">
                    <button
                      onClick={() => setLinkedPanelTemplate(tpl)}
                      className="text-left text-brand-700 dark:text-brand-300 underline decoration-brand-400 hover:text-brand-900 dark:hover:text-white"
                      title="Click to view & link documents"
                    >
                      {tpl.file_name}
                    </button>
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{tpl.task_category}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-full bg-brand-200 dark:bg-brand-800 text-brand-900 dark:text-brand-100 text-[10px] font-medium">
                      {tpl.scenario_group}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{tpl.lob}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap font-semibold">{tpl.delivery_channel}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{tpl.client}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap font-bold text-brand-700 dark:text-brand-300">
                    {tpl.linked_documents_count ?? 0}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      onClick={() => onOpenCompare?.(tpl.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-brand-100 dark:bg-brand-800 hover:bg-brand-200 dark:hover:bg-brand-700 text-[10px] font-semibold"
                    >
                      <GitCompare className="w-3 h-3" /> Diff
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && visibleTemplates.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-brand-600 dark:text-brand-300">
                    No templates match all selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
        </div>
      )}

      {linkedPanelTemplate && (
        <TemplateDocumentsPanel
          template={linkedPanelTemplate}
          actorRole={actorRole}
          onClose={() => setLinkedPanelTemplate(null)}
          onViewDocument={(docId) => setViewLinkedDocId(docId)}
          onChanged={() => fetchMatrix(filters)}
        />
      )}

      {viewLinkedDocId && (
        <DocumentViewer
          documentId={viewLinkedDocId}
          actorRole={actorRole}
          onClose={() => setViewLinkedDocId(null)}
        />
      )}
    </div>
  );
}
