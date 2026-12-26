import React from 'react';
import { CheckCircle2, Clock, AlertTriangle, TrendingUp } from 'lucide-react';

function getInitials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join('');
}

export default function UserMetricCard({ metric, selected, onSelect }) {
  const errColor =
    metric.error_rate_percent >= 25
      ? 'text-red-600 dark:text-red-400'
      : metric.error_rate_percent >= 10
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-emerald-600 dark:text-emerald-400';

  const hours = (metric.total_work_minutes / 60).toFixed(1);

  return (
    <button
      type="button"
      onClick={() => onSelect(selected ? null : metric.user_id)}
      className={`text-left w-full rounded-xl border transition shadow-sm overflow-hidden bg-white dark:bg-[#141824] ${
        selected
          ? 'border-brand-600 ring-2 ring-brand-500/40'
          : 'border-slate-200 dark:border-slate-800 hover:border-brand-400'
      }`}
    >
      <div className="px-4 py-3 bg-brand-700 text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-white/20 font-bold text-xs flex items-center justify-center shrink-0">
            {getInitials(metric.user_name)}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold truncate">{metric.user_name}</div>
            <div className="text-[10px] uppercase tracking-wide text-brand-100">{metric.role}</div>
          </div>
        </div>
        {selected && (
          <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold">Filtered</span>
        )}
      </div>

      <div className="p-4 space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D14] border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              <CheckCircle2 className="w-3 h-3 text-emerald-500" /> Completed
            </div>
            <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
              {metric.tickets_completed}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D14] border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              <Clock className="w-3 h-3 text-brand-500" /> Hours
            </div>
            <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
              {hours}h
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D14] border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              <AlertTriangle className="w-3 h-3 text-amber-500" /> Error Rate
            </div>
            <div className={`text-xl font-extrabold mt-0.5 ${errColor}`}>
              {metric.error_rate_percent}%
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D14] border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              <TrendingUp className="w-3 h-3 text-sky-500" /> On-Time
            </div>
            <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
              {metric.on_time_completion_percent}%
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-2 border-t border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
          <span>
            Open: <strong className="text-slate-900 dark:text-white">{metric.tickets_open}</strong> ·
            In Prog: <strong className="text-slate-900 dark:text-white">{metric.tickets_in_progress}</strong> ·
            Blocked: <strong className="text-red-600 dark:text-red-400">{metric.tickets_blocked}</strong>
          </span>
          <span>
            Errors: <strong className="text-slate-900 dark:text-white">{metric.errors_total}</strong> ({metric.errors_open} open)
          </span>
        </div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400">
          Avg cycle time: <strong className="text-slate-800 dark:text-slate-200">{metric.avg_work_minutes_per_ticket} min/ticket</strong>
        </div>
      </div>
    </button>
  );
}
