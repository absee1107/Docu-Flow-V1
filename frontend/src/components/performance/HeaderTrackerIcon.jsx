import React, { useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import LiveTrackerModal from './LiveTrackerModal';

export default function HeaderTrackerIcon({ user, onSynced }) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState('');

  const isAdmin = (user?.role || '').toLowerCase() === 'admin';

  const handleClick = () => {
    if (!isAdmin) {
      setToast('Admin access required to edit the live tracker workbook.');
      window.setTimeout(() => setToast(''), 3000);
      return;
    }
    setOpen(true);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleClick}
        className={`flex items-center justify-center p-2 rounded-full border transition ${
          isAdmin
            ? 'border-brand-300 dark:border-brand-700 bg-white/80 dark:bg-brand-900 text-brand-700 dark:text-brand-200 hover:bg-brand-600 hover:text-white hover:border-brand-600'
            : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
        }`}
        title={isAdmin ? 'Open Live Tracker Workbook (data/tracker.xlsx)' : 'Live Tracker (Admin Only)'}
        aria-label="Open Live Tracker Workbook"
      >
        <FileSpreadsheet className="w-4 h-4" />
      </button>

      {toast && (
        <div className="absolute right-0 top-11 z-50 w-64 p-2.5 rounded-lg bg-slate-900 text-white text-[11px] shadow-lg border border-brand-500/40">
          {toast}
        </div>
      )}

      {open && (
        <LiveTrackerModal
          open={open}
          onClose={() => setOpen(false)}
          onSynced={onSynced}
        />
      )}
    </div>
  );
}
