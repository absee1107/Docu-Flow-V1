import React, { useEffect, useState } from 'react';
import {
  Search,
  FolderOpen,
  Plus,
  Trash2,
  Eye,
  X,
  FileText,
  GitCompare,
  Link2,
  GitBranch,
} from 'lucide-react';
import { api } from '../../api/client';
import TemplateDocumentsPanel from './TemplateDocumentsPanel';
import DocumentViewer from './DocumentViewer';
import ConventionLegend from '../matrix/ConventionLegend';
import LineageGraph from '../storage/LineageGraph';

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
  'All',
];

export default function RepositoryDirectory({ initialFilters = {}, onClearInitialFilters, actorRole, onOpenCompare, onOpenComparisonId }) {
  const [search, setSearch] = useState(initialFilters.search || '');
  const [folderGroup, setFolderGroup] = useState('All');
  const [taskCategory, setTaskCategory] = useState('All');
  const [scenario, setScenario] = useState('All');
  const [channel, setChannel] = useState('All');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [linkedPanelTemplate, setLinkedPanelTemplate] = useState(null);
  const [viewLinkedDocId, setViewLinkedDocId] = useState(null);
  const [lineageTemplateId, setLineageTemplateId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [clients, setClients] = useState([]);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    file_name: '',
    lob: 'COMMERCIAL',
    task_category: 'Letter Builds/Edit',
    scenario_group: 'Denial',
    status_tag: 'Denied',
    delivery_channel: 'FTP',
    client: 'Johnson & Johnson',
    folder_group: 'Letters',
    current_version: 'v1',
    raw_content: '',
  });

  useEffect(() => {
    if (initialFilters.search) {
      setSearch(initialFilters.search);
      onClearInitialFilters?.();
    }
  }, [initialFilters]);

  const loadDocs = async () => {
    setLoading(true);
    try {
      const [docs, cls] = await Promise.all([
        api.getRepository({
          search,
          folder_group: folderGroup,
          task_category: taskCategory,
          scenario,
          channel,
        }),
        api.getClients(),
      ]);
      setItems(docs);
      setClients(cls);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadDocs, 150);
    return () => clearTimeout(t);
  }, [search, folderGroup, taskCategory, scenario, channel]);

  const handleInspect = async (id) => {
    try {
      const detail = await api.getTemplateDetail(id);
      setSelectedDoc(detail);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.createTemplate(form, actorRole);
      setShowCreate(false);
      setForm({ ...form, file_name: '', raw_content: '' });
      await loadDocs();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this template document and its version history?')) return;
    try {
      await api.deleteTemplate(id, actorRole);
      if (selectedDoc?.id === id) setSelectedDoc(null);
      await loadDocs();
    } catch (err) {
      setError(err.message);
    }
  };

  const selectClass =
    'rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950 text-brand-950 dark:text-brand-50 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500';

  return (
    <div className="space-y-5">
      <div className="p-5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-brand-600 dark:text-brand-400" />
            <div>
              <h2 className="text-lg font-bold text-brand-950 dark:text-brand-25">
                Repository Directory ({items.length})
              </h2>
              <p className="text-xs text-brand-700 dark:text-brand-300">
                Search across template file names, metadata, task categories, and stored document text.
              </p>
            </div>
          </div>
          {actorRole !== 'Viewer' && (
            <button
              onClick={() => setShowCreate((s) => !s)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white transition"
            >
              <Plus className="w-3.5 h-3.5" /> Register Template
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {['All', 'Letters', 'Templates', 'Fax Forms'].map((fg) => (
            <button
              key={fg}
              onClick={() => setFolderGroup(fg)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                folderGroup === fg
                  ? 'bg-brand-600 text-white'
                  : 'bg-brand-100 dark:bg-brand-800 text-brand-900 dark:text-brand-100 hover:bg-brand-200 dark:hover:bg-brand-700'
              }`}
            >
              {fg === 'All' ? 'All Folders' : fg}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-1 flex items-center gap-2 px-3 py-2 rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950">
            <Search className="w-4 h-4 text-brand-500 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or content..."
              className="w-full bg-transparent text-xs focus:outline-none"
            />
          </div>
          <select className={selectClass} value={taskCategory} onChange={(e) => setTaskCategory(e.target.value)}>
            <option value="All">All Task Categories</option>
            {TASK_CATEGORIES.map((tc) => (
              <option key={tc} value={tc}>
                {tc}
              </option>
            ))}
          </select>
          <select className={selectClass} value={scenario} onChange={(e) => setScenario(e.target.value)}>
            <option value="All">All Scenarios</option>
            {SCENARIOS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select className={selectClass} value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="All">All Channels</option>
            <option value="FTP">FTP</option>
            <option value="FAX">FAX</option>
          </select>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-200 text-xs">
            {error}
          </div>
        )}
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="p-5 rounded-xl border border-brand-300 dark:border-brand-700 bg-brand-100 dark:bg-brand-900 space-y-3"
        >
          <h3 className="text-sm font-bold">Register New Naming Convention Template</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              required
              placeholder="File Name (e.g. MEDICAID_HPH_LBE_Denial_Denied_FTP_JJ_v1.docx)"
              value={form.file_name}
              onChange={(e) => setForm({ ...form, file_name: e.target.value })}
              className={`${selectClass} md:col-span-2`}
            />
            <select className={selectClass} value={form.client} onChange={(e) => setForm({ ...form, client: e.target.value })}>
              {clients.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <select className={selectClass} value={form.task_category} onChange={(e) => setForm({ ...form, task_category: e.target.value })}>
              {TASK_CATEGORIES.map((tc) => (
                <option key={tc} value={tc}>
                  {tc}
                </option>
              ))}
            </select>
            <select className={selectClass} value={form.scenario_group} onChange={(e) => setForm({ ...form, scenario_group: e.target.value })}>
              {SCENARIOS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select className={selectClass} value={form.delivery_channel} onChange={(e) => setForm({ ...form, delivery_channel: e.target.value })}>
              <option value="FTP">FTP</option>
              <option value="FAX">FAX</option>
            </select>
            <select className={selectClass} value={form.lob} onChange={(e) => setForm({ ...form, lob: e.target.value })}>
              <option value="COMMERCIAL">COMMERCIAL</option>
              <option value="MEDICAID">MEDICAID</option>
            </select>
            <select className={selectClass} value={form.folder_group} onChange={(e) => setForm({ ...form, folder_group: e.target.value })}>
              <option value="Letters">Letters</option>
              <option value="Templates">Templates</option>
              <option value="Fax Forms">Fax Forms</option>
            </select>
            <input
              placeholder="Status Tag (e.g. Denied)"
              value={form.status_tag}
              onChange={(e) => setForm({ ...form, status_tag: e.target.value })}
              className={selectClass}
            />
          </div>
          <textarea
            rows={4}
            placeholder="Initial document text (use 'Section Name:\nContent' format for clause parsing)..."
            value={form.raw_content}
            onChange={(e) => setForm({ ...form, raw_content: e.target.value })}
            className={`${selectClass} w-full font-mono`}
          />
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-brand-300 dark:border-brand-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
            >
              Save Template
            </button>
          </div>
        </form>
      )}

      <ConventionLegend />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className={`${selectedDoc ? 'lg:col-span-2' : 'lg:col-span-3'} rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900 overflow-hidden`}>
          <div className="overflow-x-auto max-h-[560px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-brand-100 dark:bg-brand-950 text-brand-900 dark:text-brand-200 uppercase sticky top-0">
                <tr>
                  <th className="px-4 py-3">Template Name (Click for Linked Docs)</th>
                  <th className="px-4 py-3">Linked</th>
                  <th className="px-4 py-3">Task Category</th>
                  <th className="px-4 py-3">Scenario</th>
                  <th className="px-4 py-3">Folder</th>
                  <th className="px-4 py-3">Channel</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Ver</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-100 dark:divide-brand-800">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className={`hover:bg-brand-50 dark:hover:bg-brand-800/60 transition ${
                      selectedDoc?.id === item.id ? 'bg-brand-100/70 dark:bg-brand-800/80' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 font-mono text-[11px] font-medium">
                      <button
                        onClick={() => setLinkedPanelTemplate(item)}
                        className="text-left text-brand-700 dark:text-brand-300 underline decoration-brand-400 hover:text-brand-900 dark:hover:text-white"
                        title="Click to view & link documents"
                      >
                        {item.file_name}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <button
                        onClick={() => setLinkedPanelTemplate(item)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-100 dark:bg-brand-800 text-brand-800 dark:text-brand-100 text-[10px] font-bold hover:bg-brand-200"
                      >
                        <Link2 className="w-3 h-3" /> {item.linked_documents_count ?? 0}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{item.task_category}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full bg-brand-200 dark:bg-brand-800 text-brand-900 dark:text-brand-100 font-medium text-[10px]">
                        {item.scenario_group}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{item.folder_group}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap font-semibold">{item.delivery_channel}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{item.client}</td>
                    <td className="px-4 py-2.5 font-mono font-bold">{item.current_version}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleInspect(item.id)}
                          className="p-1.5 rounded-md bg-brand-100 dark:bg-brand-800 hover:bg-brand-200 dark:hover:bg-brand-700"
                          title="Inspect Versions"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setLineageTemplateId(item.id)}
                          className="p-1.5 rounded-md bg-brand-100 dark:bg-brand-800 hover:bg-brand-200 dark:hover:bg-brand-700"
                          title="View Full Lineage Graph"
                        >
                          <GitBranch className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onOpenCompare?.(item.id)}
                          className="p-1.5 rounded-md bg-brand-100 dark:bg-brand-800 hover:bg-brand-200 dark:hover:bg-brand-700"
                          title="Upload & Compare Version"
                        >
                          <GitCompare className="w-3.5 h-3.5" />
                        </button>
                        {actorRole === 'Admin' && (
                          <button
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 rounded-md bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300 hover:bg-red-200"
                            title="Delete Template"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && items.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-brand-600 dark:text-brand-300">
                      No templates match the current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {selectedDoc && (
          <div className="rounded-xl border border-brand-300 dark:border-brand-700 bg-brand-50 dark:bg-brand-900 p-4 space-y-3 h-fit">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-brand-700 dark:text-brand-300 text-xs font-bold mb-1">
                  <FileText className="w-4 h-4" /> Template Inspector
                </div>
                <p className="font-mono text-[11px] font-semibold break-all text-brand-950 dark:text-brand-50">
                  {selectedDoc.file_name}
                </p>
              </div>
              <button onClick={() => setSelectedDoc(null)} className="p-1 rounded hover:bg-brand-200 dark:hover:bg-brand-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="p-2 rounded bg-brand-100 dark:bg-brand-950/60">
                <span className="opacity-70 block">Scenario</span>
                <span className="font-semibold">{selectedDoc.scenario_group}</span>
              </div>
              <div className="p-2 rounded bg-brand-100 dark:bg-brand-950/60">
                <span className="opacity-70 block">LOB / Channel</span>
                <span className="font-semibold">{selectedDoc.lob} / {selectedDoc.delivery_channel}</span>
              </div>
              <div className="p-2 rounded bg-brand-100 dark:bg-brand-950/60">
                <span className="opacity-70 block">Task Type</span>
                <span className="font-semibold">{selectedDoc.task_category}</span>
              </div>
              <div className="p-2 rounded bg-brand-100 dark:bg-brand-950/60">
                <span className="opacity-70 block">Priority / Trigger</span>
                <span className="font-semibold">{selectedDoc.pa_priority} / {selectedDoc.trigger_type}</span>
              </div>
            </div>
            <div className="space-y-2">
              <h4 className="text-xs font-bold">Stored Versions ({selectedDoc.versions?.length || 0})</h4>
              {(selectedDoc.versions || []).map((v) => (
                <div key={v.id} className="rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950 p-2.5">
                  <div className="flex justify-between text-[11px] font-semibold mb-1">
                    <span>{v.version}</span>
                    <span className="opacity-70">{v.effective_date} • {v.uploaded_by}</span>
                  </div>
                  <pre className="text-[10px] font-mono whitespace-pre-wrap max-h-40 overflow-y-auto text-brand-900 dark:text-brand-100">
                    {v.raw_content}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {linkedPanelTemplate && (
        <TemplateDocumentsPanel
          template={linkedPanelTemplate}
          actorRole={actorRole}
          onClose={() => setLinkedPanelTemplate(null)}
          onViewDocument={(docId) => setViewLinkedDocId(docId)}
          onChanged={loadDocs}
        />
      )}

      {viewLinkedDocId && (
        <DocumentViewer
          documentId={viewLinkedDocId}
          actorRole={actorRole}
          onClose={() => setViewLinkedDocId(null)}
          onOpenCompare={onOpenComparisonId}
        />
      )}

      {lineageTemplateId && (
        <LineageGraph
          templateId={lineageTemplateId}
          onClose={() => setLineageTemplateId(null)}
        />
      )}
    </div>
  );
}
