import React, { useEffect, useState } from 'react';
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
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { api } from '../../api/client';

const BAR_COLORS = ['#7F56D9', '#9E77ED', '#6941C6', '#B692F6', '#53389E', '#42307D', '#D6BBFB', '#9E77ED'];

export default function ExecutiveDashboard({ onNavigate, actorRole }) {
  const [data, setData] = useState(null);
  const [selectedClient, setSelectedClient] = useState('All');
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAddClient, setShowAddClient] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientProtocol, setNewClientProtocol] = useState('FTP');

  const load = async (clientFilter = selectedClient) => {
    setLoading(true);
    setError('');
    try {
      const [dash, clList] = await Promise.all([
        api.getDashboard(clientFilter),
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
    load(selectedClient);
  }, [selectedClient]);

  const handleAddClient = async (e) => {
    e.preventDefault();
    if (!newClientName.trim()) return;
    try {
      await api.createClient({ name: newClientName.trim(), protocol: newClientProtocol }, actorRole);
      setNewClientName('');
      setShowAddClient(false);
      await load(selectedClient);
    } catch (err) {
      setError(err.message);
    }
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
        <p className="text-xs mt-2 opacity-80">
          Make sure FastAPI is running on port 8000: <code>uvicorn main:app --reload --port 8000</code>
        </p>
      </div>
    );
  }

  const k = data?.kpis || {};

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-900">
        <div>
          <h2 className="text-lg font-bold text-brand-950 dark:text-brand-25">
            Executive Compliance Dashboard
          </h2>
          <p className="text-xs text-brand-700 dark:text-brand-300">
            Live regulatory metrics across {k.total_clients} clients, {k.total_rules} trigger rules, and {k.total_templates} templates.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedClient}
            onChange={(e) => setSelectedClient(e.target.value)}
            className="rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950 text-brand-950 dark:text-brand-50 px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="All">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            onClick={() => setShowAddClient((s) => !s)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white transition"
          >
            <Plus className="w-3.5 h-3.5" /> Add Client
          </button>
        </div>
      </div>

      {showAddClient && (
        <form
          onSubmit={handleAddClient}
          className="p-4 rounded-xl border border-brand-300 dark:border-brand-700 bg-brand-100 dark:bg-brand-900 flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[11px] font-semibold uppercase mb-1 text-brand-800 dark:text-brand-300">
              Client Name
            </label>
            <input
              type="text"
              value={newClientName}
              onChange={(e) => setNewClientName(e.target.value)}
              placeholder="e.g. Novartis Compliance"
              className="w-full rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase mb-1 text-brand-800 dark:text-brand-300">
              Protocol
            </label>
            <select
              value={newClientProtocol}
              onChange={(e) => setNewClientProtocol(e.target.value)}
              className="rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-950 px-3 py-2 text-xs"
            >
              <option value="FTP">FTP</option>
              <option value="S3">S3</option>
              <option value="LOCAL">LOCAL</option>
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
          >
            Create Container
          </button>
        </form>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Templates',
            value: k.total_templates,
            sub: `${k.medicaid_templates} Medicaid • ${k.commercial_templates} Commercial`,
            icon: FileText,
            action: () => onNavigate('repository'),
          },
          {
            label: 'Linked Documents',
            value: k.linked_documents_total ?? 0,
            sub: `${k.convention_mismatches_total ?? 0} Convention Mismatch(es)`,
            icon: Layers,
            action: () => onNavigate('repository'),
          },
          {
            label: 'Compliance Rate',
            value: `${k.compliance_score}%`,
            sub: `${k.reviewed_count} Reviewed • ${k.pending_reviews} Pending`,
            icon: ShieldCheck,
            action: () => onNavigate('compare'),
          },
          {
            label: 'High-Delta Shifts',
            value: k.high_delta_alerts,
            sub: 'Modifications ≥ 30%',
            icon: AlertTriangle,
            action: () => onNavigate('compare', { delta_range: 'high' }),
          },
        ].map((card) => (
          <button
            key={card.label}
            onClick={card.action}
            className="text-left p-5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900 hover:border-brand-500 dark:hover:border-brand-500 transition group"
          >
            <div className="flex items-start justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-300">
                {card.label}
              </span>
              <card.icon className="w-5 h-5 text-brand-600 dark:text-brand-400" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-extrabold text-brand-950 dark:text-brand-25">
                {card.value}
              </span>
              <ArrowUpRight className="w-4 h-4 text-brand-400 opacity-0 group-hover:opacity-100 transition" />
            </div>
            <p className="mt-1 text-[11px] text-brand-700 dark:text-brand-300">{card.sub}</p>
          </button>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-brand-950 dark:text-brand-25">
              Templates by Scenario / Outcome
            </h3>
            <span className="text-[11px] text-brand-600 dark:text-brand-300">Click bar to filter Matrix</span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.scenario_breakdown || []} margin={{ top: 5, right: 10, left: -15, bottom: 45 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#9E77ED" strokeOpacity={0.2} />
                <XAxis
                  dataKey="scenario"
                  tick={{ fontSize: 10, fill: 'currentColor' }}
                  angle={-25}
                  textAnchor="end"
                  interval={0}
                />
                <YAxis tick={{ fontSize: 10, fill: 'currentColor' }} />
                <Tooltip
                  cursor={{ fill: 'rgba(127, 86, 217, 0.14)' }}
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

        <div className="p-5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-brand-950 dark:text-brand-25">
              Client Compliance Health Index
            </h3>
            <Building2 className="w-4 h-4 text-brand-500" />
          </div>
          <div className="space-y-3">
            {(data?.client_compliance || []).map((cl) => (
              <div
                key={cl.client}
                className="p-3.5 rounded-lg border border-brand-100 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/60"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-brand-950 dark:text-brand-50">
                    {cl.client}
                  </span>
                  <span className="font-bold text-brand-700 dark:text-brand-300">
                    {cl.health_index}% Stability
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-brand-200 dark:bg-brand-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-brand-600 dark:bg-brand-500 transition-all"
                    style={{ width: `${cl.health_index}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-brand-700 dark:text-brand-300">
                  <span>{cl.templates} templates</span>
                  <span>{cl.revisions} version shifts • Avg {cl.avg_delta}% Δ</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 10 Operational Task Categories Grid */}
      <div className="p-5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900">
        <h3 className="text-sm font-bold text-brand-950 dark:text-brand-25 mb-3">
          Operational Task Categories (10 Types)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {(data?.task_category_breakdown || []).map((t) => (
            <button
              key={t.category}
              onClick={() => onNavigate('matrix', { task_category: t.category })}
              className="text-left p-3 rounded-lg border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/60 hover:border-brand-500 transition"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-brand-200 dark:bg-brand-800 text-brand-900 dark:text-brand-100">
                  {t.code}
                </span>
                <span className="text-sm font-bold text-brand-700 dark:text-brand-300">
                  {t.count}
                </span>
              </div>
              <p className="text-xs font-medium text-brand-950 dark:text-brand-50 leading-snug">
                {t.category}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Recent Comparisons & Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900">
          <h3 className="text-sm font-bold text-brand-950 dark:text-brand-25 mb-3">
            Recent Version Shifts
          </h3>
          <div className="space-y-2">
            {(data?.recent_comparisons || []).map((c) => (
              <button
                key={c.id}
                onClick={() => onNavigate('compare', { comparisonId: c.id })}
                className="w-full text-left p-3 rounded-lg border border-brand-100 dark:border-brand-800 hover:bg-brand-50 dark:hover:bg-brand-800/60 flex items-center justify-between gap-2 transition"
              >
                <div className="min-w-0">
                  <p className="text-xs font-mono font-semibold truncate text-brand-950 dark:text-brand-50">
                    {c.document_name}
                  </p>
                  <p className="text-[11px] text-brand-700 dark:text-brand-300">
                    {c.client} • {c.old_version} → {c.new_version} • {c.delta_percent}% Δ
                  </p>
                </div>
                <span className="shrink-0 flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full bg-brand-200 dark:bg-brand-800 text-brand-900 dark:text-brand-100">
                  {c.audit_status === 'Reviewed' ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <Clock className="w-3 h-3" />
                  )}
                  {c.audit_status}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-25 dark:bg-brand-900">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-brand-950 dark:text-brand-25 flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              Live Audit Traceability
            </h3>
            <button
              onClick={() => onNavigate('audit')}
              className="text-[11px] font-semibold text-brand-600 dark:text-brand-300 hover:underline"
            >
              View All
            </button>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {(data?.recent_audit_logs || []).map((log) => (
              <div
                key={log.id}
                className="p-2.5 rounded-lg border border-brand-100 dark:border-brand-800 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-100 dark:bg-brand-800 text-brand-800 dark:text-brand-200">
                    {log.action}
                  </span>
                  <span className="text-[10px] text-brand-600 dark:text-brand-300">
                    {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 font-medium text-brand-950 dark:text-brand-50 truncate">
                  {log.target}
                </p>
                <p className="text-[11px] text-brand-700 dark:text-brand-300 truncate">
                  {log.actor} ({log.role}) — {log.details}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
