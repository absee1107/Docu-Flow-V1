import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check, X, Building2 } from 'lucide-react';

export default function ClientMultiSelect({ clients = [], selected = [], onChange }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const isAll = selected.length === 0;

  useEffect(() => {
    const onDocClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const toggleAll = () => {
    onChange([]);
  };

  const toggleClient = (name) => {
    if (isAll) {
      onChange([name]);
      return;
    }
    if (selected.includes(name)) {
      onChange(selected.filter((c) => c !== name));
    } else {
      onChange([...selected, name]);
    }
  };

  const badgeLabel = isAll
    ? 'All Clients'
    : selected.length === 1
    ? `1 selected`
    : `${selected.length} selected`;

  return (
    <div ref={containerRef} className="relative">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex items-center gap-2 rounded-lg border border-brand-300 dark:border-brand-700 bg-white dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 px-3 py-2 text-xs font-semibold hover:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500"
        >
          <Building2 className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
          <span>{badgeLabel}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition ${open ? 'rotate-180' : ''}`} />
        </button>

        {!isAll &&
          selected.map((name) => (
            <span
              key={name}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-brand-100 dark:bg-brand-900/70 text-brand-800 dark:text-brand-100 text-[11px] font-semibold"
            >
              {name}
              <button
                type="button"
                onClick={() => toggleClient(name)}
                className="hover:text-red-600 dark:hover:text-red-300"
                aria-label={`Remove ${name}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
      </div>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141824] shadow-xl z-40 overflow-hidden">
          <div className="px-3 py-2 bg-brand-700 text-white text-[11px] font-bold flex items-center justify-between">
            <span>Filter Dashboard by Client</span>
            {!isAll && (
              <button
                type="button"
                onClick={toggleAll}
                className="text-[10px] underline hover:text-brand-100"
              >
                Reset
              </button>
            )}
          </div>

          <div className="p-2 max-h-64 overflow-y-auto space-y-1">
            <label
              onClick={toggleAll}
              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer hover:bg-brand-50 dark:hover:bg-brand-900/40 text-xs font-bold border-b border-slate-200 dark:border-slate-800 mb-1"
            >
              <span className="flex items-center gap-2">
                <span
                  className={`w-4 h-4 rounded border flex items-center justify-center ${
                    isAll
                      ? 'bg-brand-600 border-brand-600 text-white'
                      : 'border-slate-400 dark:border-slate-600'
                  }`}
                >
                  {isAll && <Check className="w-3 h-3" />}
                </span>
                All Clients ({clients.length})
              </span>
            </label>

            {clients.map((cl) => {
              const checked = isAll || selected.includes(cl.name);
              return (
                <button
                  key={cl.id}
                  type="button"
                  onClick={() => toggleClient(cl.name)}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left hover:bg-brand-50 dark:hover:bg-brand-900/40 text-xs"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        checked
                          ? isAll
                            ? 'bg-brand-600/50 border-brand-500 text-white'
                            : 'bg-brand-600 border-brand-600 text-white'
                          : 'border-slate-400 dark:border-slate-600'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                    <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                      {cl.name}
                    </span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 shrink-0">{cl.code}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
