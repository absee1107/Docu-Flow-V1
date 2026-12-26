import React from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';

export default function ThemeToggle({ themeMode, onChange }) {
  const options = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div
      className="inline-flex items-center p-0.5 rounded-full border border-brand-300 dark:border-brand-700 bg-white/80 dark:bg-brand-900"
      role="group"
      aria-label="Theme selector"
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = themeMode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            title={`Use ${opt.label} theme`}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
              active
                ? 'bg-brand-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-brand-200 hover:text-brand-700 dark:hover:text-white'
            }`}
          >
            <Icon className="w-3 h-3" />
            <span className="hidden sm:inline">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
