import React, { useEffect, useRef, useState } from 'react';
import { Search, FileText, GitCompare, ShieldAlert, X } from 'lucide-react';
import { api } from '../../api/client';

export default function GlobalSearch({ onNavigate }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.globalSearch(trimmed);
        setResults(res);
        setOpen(true);
      } catch {
        setResults(null);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const total =
    (results?.templates?.length || 0) +
    (results?.rules?.length || 0) +
    (results?.comparisons?.length || 0);

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-900 focus-within:ring-2 focus-within:ring-brand-500">
        <Search className="w-4 h-4 text-brand-500 dark:text-brand-300 shrink-0" />
        <input
          type="text"
          value={query}
          onFocus={() => results && setOpen(true)}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search templates, rules, metadata, content..."
          className="w-full bg-transparent text-xs text-brand-950 dark:text-brand-50 placeholder-brand-400 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResults(null);
              setOpen(false);
            }}
            className="text-brand-400 hover:text-brand-700 dark:hover:text-brand-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 mt-2 rounded-xl border border-brand-200 dark:border-brand-700 bg-brand-25 dark:bg-brand-900 shadow-2xl max-h-96 overflow-y-auto z-50">
          {loading ? (
            <div className="p-4 text-xs text-brand-600 dark:text-brand-300">Searching...</div>
          ) : total === 0 ? (
            <div className="p-4 text-xs text-brand-600 dark:text-brand-300">
              No matching records found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="divide-y divide-brand-100 dark:divide-brand-800">
              {results.rules.length > 0 && (
                <div className="p-2">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-300 flex items-center gap-1.5">
                    <ShieldAlert className="w-3 h-3" /> Trigger Rules ({results.rules.length})
                  </div>
                  {results.rules.slice(0, 5).map((r) => (
                    <button
                      key={r.id}
                      onClick={() => {
                        onNavigate('matrix', { scenario: r.scenario_group });
                        setOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-brand-100 dark:hover:bg-brand-800 transition"
                    >
                      <p className="text-xs font-semibold text-brand-950 dark:text-brand-50">
                        {r.rule_name}
                      </p>
                      <p className="text-[11px] text-brand-700 dark:text-brand-300">
                        {r.scenario_group} • {r.status_condition} • {r.outputs}
                      </p>
                    </button>
                  ))}
                </div>
              )}

              {results.templates.length > 0 && (
                <div className="p-2">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-300 flex items-center gap-1.5">
                    <FileText className="w-3 h-3" /> Templates ({results.templates.length})
                  </div>
                  {results.templates.slice(0, 6).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        onNavigate('repository', { search: t.file_name });
                        setOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-brand-100 dark:hover:bg-brand-800 transition"
                    >
                      <p className="text-xs font-mono font-medium text-brand-950 dark:text-brand-50 truncate">
                        {t.file_name}
                      </p>
                      <p className="text-[11px] text-brand-700 dark:text-brand-300">
                        {t.task_category} • {t.scenario_group} • {t.client}
                      </p>
                    </button>
                  ))}
                </div>
              )}

              {results.comparisons.length > 0 && (
                <div className="p-2">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-300 flex items-center gap-1.5">
                    <GitCompare className="w-3 h-3" /> Version Comparisons ({results.comparisons.length})
                  </div>
                  {results.comparisons.slice(0, 5).map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        onNavigate('compare', { comparisonId: c.id });
                        setOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-brand-100 dark:hover:bg-brand-800 transition"
                    >
                      <p className="text-xs font-mono font-medium text-brand-950 dark:text-brand-50 truncate">
                        {c.document_name}
                      </p>
                      <p className="text-[11px] text-brand-700 dark:text-brand-300">
                        {c.old_version} → {c.new_version} • {c.delta_percent}% Delta • {c.audit_status}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
