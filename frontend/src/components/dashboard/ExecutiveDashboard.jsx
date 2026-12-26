import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  FileText,
  ShieldCheck,
  AlertTriangle,
  Activity,
  Plus,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  Layers,
  X,
  ArrowUpDown,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  Legend,
} from 'recharts';
import { api } from '../../api/client';
import ClientMultiSelect from './ClientMultiSelect';

const BAR_COLORS = ['#7F56D9', '#9E77ED', '#6941C6', '#B692F6', '#53389E', '#42307D', '#D6BBFB', '#0EA5E9'];
const TOOLTIP_STYLE = {
  backgroundColor: '#1E1B4B',
  borderColor: '#7F56D9',
  borderWidth: '1px',
  color: '#FFFFFF',
  fontSize: '12px',
  borderRadius: '10px',
  boxShadow: '0 10px 25px rgba(0,0,0,0.35)',
};

function stabilityBarColor(pct) {
  if (pct < 50) return 'bg-red-500';
  if (pct <= 85) return 'bg-amber-500';
  return 'bg-emerald-500';
}

function readInitialClientsFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('clients');
    if (!raw || raw.toLowerCase() === 'all') return [];
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export default function ExecutiveDashboard({ onNavigate, actorRole }) {
  const [data, setData] = useState(null);
  const [selectedClients, setSelectedClients] = useState(readInitialClientsFromUrl);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAddClient, setShowAddClient] = useState(false);
  const [showAllInSingle, setShowAllInSingle] = useState(false);
  const [sortBy, setSortBy] = useState({ key: 'stability_percent', dir: 'asc' });

  const [newClientName, setNewClientName] = useState('');
  const [newClientCode, setNewClientCode] = useState('');
  const [newClientProtocol, setNewClientProtocol] = useState('FTP');
  const [newClientActive, setNewClientActive] = useState(true);

  const isAdmin = (actorRole || '').toLowerCase() === 'admin';

  // Sync selection to URL query string
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (selectedClients.length === 0) url.searchParams.delete('clients');
      else url.searchParams.set('clients', selectedClients.join(','));
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors
    }
  }, [selectedClients]);

  const load = async (sel = selectedClients) => {
    setLoading(true);
    setError('');
    try {
      const [dash, clList] = await Promise.all([
        api.getDashboard(sel),
        api.getClients(),
      ]);
      setData(dash);
      setClients(clList);
    } catch (e) {
      setError(e.message || 'Unable to reach FastAPI backend.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(selectedClients);
  }, [selectedClients]);

  const handleToggleClientCard = (clientName) => {
    setSelectedClients((prev) => {
      if (prev.length === 0) return [clientName];
      if (prev.includes(clientName)) return prev.filter((c) => c !== clientName);
      return [...prev, clientName];
    });
  };

  const handleAddClient = async (e) => {
    e.preventDefault();
    if (!newClientName.trim()) return;
    setError('');
    try {
      const suggested =
        newClientCode.trim() ||
        newClientName
          .trim()
          .replace(/[^a-zA-Z0-9]/g, '')
          .slice(0, 6)
          .toUpperCase();
      await api.createClient(
        {
          name: newClientName.trim(),
          code: suggested,
          protocol: newClientProtocol,
          active: newClientActive,
        },
        actorRole
      );
      setNewClientName('');
      setNewClientCode('');
      setShowAddClient(false);
      await load(selectedClients);
    } catch (err) {
      setError(err.message);
    }
  };

  const mode = data?.selection_mode || (selectedClients.length === 0 ? 'all' : selectedClients.length === 1 ? 'single' : 'multiple');
  const k = data?.kpis || {};
  const fullIndex = data?.client_health_index || [];
  const breakdown = data?.per_client_breakdown || [];

  const sortedBreakdown = useMemo(() => {
    const arr = [...breakdown];
    arr.sort((a, b) => {
      const va = a[sortBy.key] ?? 0;
      const vb = b[sortBy.key] ?? 0;
      return sortBy.dir === 'asc' ? va - vb : vb - va;
    });
    return arr;
  }, [breakdown, sortBy]);

  const orderedHealthIndex = useMemo(() => {
    if (mode === 'all') return fullIndex;
    const selSet = new Set(selectedClients);
    const chosen = fullIndex.filter((c) => selSet.has(c.client));
    const others = fullIndex.filter((c) => !selSet.has(c.client));
    if (mode === 'single' && !showAllInSingle) return chosen;
    return [...chosen, ...others];
  }, [fullIndex, mode, selectedClients, showAllInSingle]);

  const aggregateSelected = useMemo(() => {
    if (breakdown.length === 0) return null;
    const totalTemplates = breakdown.reduce((s, r) => s + (r.templates || 0), 0);
    const totalShifts = breakdown.reduce((s, r) => s + (r.version_shifts || 0), 0);
    const avgStability = (
      breakdown.reduce((s, r) => s + (r.stability_percent || 0), 0) / breakdown.length
    ).toFixed(1);
    return { totalTemplates, totalShifts, avgStability };
  }, [breakdown]);

  const lobPieData = useMemo(() => {
    const lob = data?.charts?.templates_by_lob || {};
    return [
      { name: 'MEDICAID', value: lob.MEDICAID || 0 },
      { name: 'COMMERCIAL', value: lob.COMMERCIAL || 0 },
    ];
  }, [data]);

  const channelData = useMemo(() => {
    const ch = data?.charts?.linked_docs_by_channel || {};
    return [
      { name: 'FTP', count: ch.FTP || 0 },
      { name: 'FAX', count: ch.FAX || 0 },
    ];
  }, [data]);

  const scopePillText =
    mode === 'single'
      ? `Viewing: ${selectedClients[0]}`
      : mode === 'multiple'
      ? `Viewing: ${selectedClients.length} Clients`
      : 'Viewing: All Clients';

  const subtitleText =
    mode === 'single'
      ? `Live regulatory metrics for ${selectedClients[0]} (${k.total_templates ?? 0} templates, ${k.total_comparisons ?? 0} version shifts).`
      : mode === 'multiple'
      ? `Live regulatory metrics across ${selectedClients.length} clients: ${selectedClients.join(', ')}.`
      : `Live regulatory metrics across ${k.total_clients ?? 0} clients, ${k.total_rules ?? 0} trigger rules, and ${k.total_templates ?? 0} templates.`;

  const toggleSort = (key) => {
    setSortBy((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }
    );
  };

  if (loading && !data) {
    return (
      <div className="p-8 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-900 text-sm text-brand-700 dark:text-brand-200">
        Loading Executive Compliance Dashboard...
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-6 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-200">
        <p className="font-bold mb-1">Backend Connection Error</p>
        <p className="text-xs">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-xl border border-brand-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Executive Compliance Dashboard
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-brand-100 dark:bg-brand-900/70 text-brand-800 dark:text-brand-100 text-[10px] font-bold">
              {scopePillText}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitleText}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ClientMultiSelect
            clients={clients}
            selected={selectedClients}
            onChange={setSelectedClients}
          />
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAddClient(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white transition"
            >
              <Plus className="w-3.5 h-3.5" /> Add Client
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Scoped KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Templates',
            value: k.total_templates ?? 0,
            sub: `${k.medicaid_templates ?? 0} Medicaid • ${k.commercial_templates ?? 0} Commercial`,
            icon: FileText,
            action: () => onNavigate('repository'),
          },
          {
            label: 'Linked Documents',
            value: k.linked_documents ?? k.linked_documents_total ?? 0,
            sub: `${k.convention_mismatches ?? k.convention_mismatches_total ?? 0} Convention Mismatch(es)`,
            icon: Layers,
            action: () => onNavigate('repository'),
          },
          {
            label: 'Compliance Rate',
            value: `${k.compliance_rate_percent ?? k.compliance_score ?? 100}%`,
            sub: `${k.reviewed_count ?? 0} Reviewed • ${k.pending_reviews ?? 0} Pending`,
            icon: ShieldCheck,
            action: () => onNavigate('compare'),
          },
          {
            label: 'High-Delta Alerts',
            value: k.high_delta_count ?? k.high_delta_alerts ?? 0,
            sub: 'Modifications ≥ 30%',
            icon: AlertTriangle,
            action: () => onNavigate('compare', { delta_range: 'high' }),
          },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.action}
            className="text-left p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] hover:border-brand-500 transition group shadow-sm"
          >
            <div className="flex items-start justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {card.label}
              </span>
              <card.icon className="w-5 h-5 text-brand-600 dark:text-brand-400" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {card.value}
              </span>
              <ArrowUpRight className="w-4 h-4 text-brand-400 opacity-0 group-hover:opacity-100 transition" />
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{card.sub}</p>
          </button>
        ))}
      </div>

      {/* MULTIPLE MODE: Per-Client Comparison Breakdown Table + Grouped Bar Charts */}
      {mode === 'multiple' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 bg-brand-700 text-white flex items-center justify-between text-xs font-bold">
              <span>Per-Client Comparison Breakdown ({sortedBreakdown.length} Selected)</span>
              <span className="text-[10px] font-medium text-brand-100">Click row to deselect</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 dark:bg-[#0B0D14] text-[10px] uppercase text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2 text-left">Client</th>
                    <th className="px-3 py-2 text-right cursor-pointer" onClick={() => toggleSort('templates')}>
                      Templates <ArrowUpDown className="w-3 h-3 inline" />
                    </th>
                    <th className="px-3 py-2 text-right">Linked Docs</th>
                    <th className="px-3 py-2 text-right">Mismatches</th>
                    <th className="px-3 py-2 text-right">Version Shifts</th>
                    <th className="px-3 py-2 text-right">Avg Delta %</th>
                    <th className="px-3 py-2 text-right cursor-pointer" onClick={() => toggleSort('stability_percent')}>
                      Stability % <ArrowUpDown className="w-3 h-3 inline" />
                    </th>
                    <th className="px-3 py-2 text-right">High-Delta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {sortedBreakdown.map((r) => (
                    <tr
                      key={r.client}
                      onClick={() => handleToggleClientCard(r.client)}
                      className="cursor-pointer hover:bg-brand-50 dark:hover:bg-brand-900/30"
                    >
                      <td className="px-3 py-2 font-bold">{r.client}</td>
                      <td className="px-3 py-2 text-right">{r.templates}</td>
                      <td className="px-3 py-2 text-right">{r.linked_documents}</td>
                      <td className="px-3 py-2 text-right text-amber-600 dark:text-amber-400 font-semibold">{r.mismatches}</td>
                      <td className="px-3 py-2 text-right">{r.version_shifts}</td>
                      <td className="px-3 py-2 text-right">{r.avg_delta_percent}%</td>
                      <td className="px-3 py-2 text-right font-bold">{r.stability_percent}%</td>
                      <td className="px-3 py-2 text-right text-red-600 dark:text-red-400 font-semibold">{r.high_delta_alerts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
              <div className="px-4 py-2.5 bg-brand-700 text-white text-xs font-bold">
                Templates vs Linked Docs vs Mismatches
              </div>
              <div className="p-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sortedBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#9E77ED" opacity={0.2} />
                    <XAxis dataKey="client" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ color: '#E9D7FE', fontWeight: 700 }} />
                    <Legend wrapperStyle={{ fontSize: '10px' }} />
                    <Bar dataKey="templates" name="Templates" fill="#7F56D9" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="linked_documents" name="Linked Docs" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="mismatches" name="Mismatches" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
              <div className="px-4 py-2.5 bg-brand-700 text-white text-xs font-bold">
                Stability % Comparison
              </div>
              <div className="p-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sortedBreakdown} layout="vertical" margin={{ left: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#9E77ED" opacity={0.2} />
                    <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 10 }} />
                    <YAxis type="category" dataKey="client" width={110} tick={{ fontSize: 10 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ color: '#E9D7FE', fontWeight: 700 }} />
                    <Bar dataKey="stability_percent" name="Stability %" fill="#10B981" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SINGLE MODE: Deep Client Detail Analytics Panel */}
      {mode === 'single' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 bg-brand-700 text-white text-xs font-bold">
              LOB Split (Medicaid vs Commercial)
            </div>
            <div className="p-4 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={lobPieData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={72} paddingAngle={3}>
                    <Cell fill="#7F56D9" />
                    <Cell fill="#0EA5E9" />
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 bg-brand-700 text-white text-xs font-bold">
              Linked Documents by Channel
            </div>
            <div className="p-4 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={channelData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#9E77ED" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="count" fill="#7F56D9" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 bg-brand-700 text-white text-xs font-bold">
              Mismatches by Scenario
            </div>
            <div className="p-4 space-y-2 max-h-56 overflow-y-auto text-xs">
              {(data?.charts?.mismatches_by_type || []).length === 0 ? (
                <p className="text-slate-500 py-8 text-center">Zero naming convention mismatches!</p>
              ) : (
                (data?.charts?.mismatches_by_type || []).map((m) => (
                  <div key={m.type} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-[#0B0D14]">
                    <span className="font-medium">{m.type}</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-bold">
                      {m.count}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Charts Row: Scenario Distribution + Selection-Aware Health Index */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 bg-brand-700 text-white flex items-center justify-between text-xs font-bold">
            <span>Templates by Scenario / Outcome</span>
            <span className="text-[10px] text-brand-100 font-normal">Click bar to filter Matrix</span>
          </div>
          <div className="p-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.scenario_breakdown || []} margin={{ top: 5, right: 10, left: -15, bottom: 45 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#9E77ED" strokeOpacity={0.2} />
                <XAxis dataKey="scenario" tick={{ fontSize: 10, fill: 'currentColor' }} angle={-25} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 10, fill: 'currentColor' }} />
                <Tooltip
                  cursor={{ fill: 'rgba(127, 86, 217, 0.14)' }}
                  contentStyle={TOOLTIP_STYLE}
                  labelStyle={{ color: '#E9D7FE', fontWeight: 700, marginBottom: '2px' }}
                  itemStyle={{ color: '#FFFFFF', fontWeight: 600 }}
                />
                <Bar
                  dataKey="count"
                  radius={[6, 6, 0, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    if (entry?.scenario) onNavigate('matrix', { scenario: entry.scenario });
                  }}
                >
                  {(data?.scenario_breakdown || []).map((_, idx) => (
                    <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 bg-brand-700 text-white flex items-center justify-between text-xs font-bold">
            <span className="flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" /> Client Compliance Health Index
            </span>
            {mode === 'single' && (
              <button
                type="button"
                onClick={() => setShowAllInSingle((s) => !s)}
                className="text-[10px] underline text-brand-100 hover:text-white"
              >
                {showAllInSingle ? 'Selected only' : 'Show all clients'}
              </button>
            )}
          </div>

          <div className="p-4 space-y-3">
            {mode === 'multiple' && aggregateSelected && (
              <div className="p-3 rounded-lg bg-brand-50 dark:bg-brand-950/50 border border-brand-300 dark:border-brand-700 flex flex-wrap items-center justify-between text-xs">
                <span className="font-bold text-brand-900 dark:text-brand-100">
                  Selected Aggregate ({selectedClients.length} clients)
                </span>
                <span className="font-semibold text-brand-700 dark:text-brand-300">
                  {aggregateSelected.totalTemplates} templates • {aggregateSelected.totalShifts} shifts • Avg {aggregateSelected.avgStability}% Stability
                </span>
              </div>
            )}

            {orderedHealthIndex.map((cl) => {
              const isSelected = mode !== 'all' && selectedClients.includes(cl.client);
              const dimmed = mode === 'multiple' && !isSelected;
              return (
                <button
                  key={cl.client}
                  type="button"
                  onClick={() => handleToggleClientCard(cl.client)}
                  className={`w-full text-left p-3.5 rounded-lg border transition ${
                    isSelected
                      ? 'border-brand-500 ring-2 ring-brand-500/30 bg-brand-50/70 dark:bg-brand-950/40'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] hover:border-brand-400'
                  } ${dimmed ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      {cl.client}
                      {isSelected && (
                        <span className="px-1.5 py-0.5 rounded bg-brand-600 text-white text-[9px] font-bold">
                          Selected
                        </span>
                      )}
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {cl.stability_percent}% Stability
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${stabilityBarColor(cl.stability_percent)}`}
                      style={{ width: `${cl.stability_percent}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{cl.templates} templates • {cl.linked_documents} linked</span>
                    <span>{cl.version_shifts} version shifts • Avg {cl.avg_delta_percent}% Δ</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 10 Operational Task Categories */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          Operational Task Categories (10 Types)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {(data?.task_category_breakdown || []).map((t) => (
            <button
              key={t.category}
              type="button"
              onClick={() => onNavigate('matrix', { task_category: t.category })}
              className="text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D14] hover:border-brand-500 transition"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-brand-100 dark:bg-brand-900 text-brand-800 dark:text-brand-200">
                  {t.code}
                </span>
                <span className="text-sm font-bold text-brand-700 dark:text-brand-300">
                  {t.count}
                </span>
              </div>
              <p className="text-xs font-medium text-slate-900 dark:text-slate-100 leading-snug">
                {t.category}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Recent Comparisons & Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            Recent Version Shifts
          </h3>
          <div className="space-y-2">
            {(data?.recent_comparisons || []).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onNavigate('compare', { comparisonId: c.id })}
                className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-center justify-between gap-2 transition"
              >
                <div className="min-w-0">
                  <p className="text-xs font-mono font-semibold truncate text-slate-900 dark:text-white">
                    {c.document_name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {c.client} • {c.old_version} → {c.new_version} • {c.delta_percent}% Δ
                  </p>
                </div>
                <span className="shrink-0 flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full bg-brand-100 dark:bg-brand-900/60 text-brand-800 dark:text-brand-200">
                  {c.audit_status === 'Reviewed' ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                  {c.audit_status}
                </span>
              </button>
            ))}
            {(data?.recent_comparisons || []).length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">No version shifts for selected client(s).</p>
            )}
          </div>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              Live Audit Traceability
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('audit')}
              className="text-[11px] font-semibold text-brand-600 dark:text-brand-300 hover:underline"
            >
              View All
            </button>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {(data?.recent_audit_logs || []).map((log) => (
              <div key={log.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-100 dark:bg-brand-900/60 text-brand-800 dark:text-brand-200">
                    {log.action}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 font-medium text-slate-900 dark:text-white truncate">{log.target}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {log.actor} ({log.role}) — {log.details}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Add Client Modal */}
      {showAddClient && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setShowAddClient(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-brand-700 text-white flex items-center justify-between">
              <span className="text-sm font-bold">Add Client Container</span>
              <button type="button" onClick={() => setShowAddClient(false)} className="p-1 rounded bg-white/15 hover:bg-white/25">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddClient} className="p-5 space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                  Client Name
                </label>
                <input
                  type="text"
                  required
                  value={newClientName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewClientName(val);
                    if (!newClientCode) {
                      // leave manual override untouched
                    }
                  }}
                  placeholder="e.g. Novartis Compliance"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Code (auto if blank)
                  </label>
                  <input
                    type="text"
                    value={newClientCode}
                    onChange={(e) => setNewClientCode(e.target.value.toUpperCase())}
                    placeholder={newClientName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'CODE'}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Protocol
                  </label>
                  <select
                    value={newClientProtocol}
                    onChange={(e) => setNewClientProtocol(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0D14] px-3 py-2 text-xs"
                  >
                    <option value="FTP">FTP</option>
                    <option value="S3">S3</option>
                    <option value="LOCAL">LOCAL</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={newClientActive}
                  onChange={(e) => setNewClientActive(e.target.checked)}
                />
                Active (visible in dashboard filter &amp; Health Index)
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddClient(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
                >
                  Create Client
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
