import React, { useState } from 'react';
import { BookMarked, ChevronDown, ChevronUp } from 'lucide-react';

const EXAMPLES = [
  { code: 'FFCT', category: 'FAX Forms Content Tests', sample: 'MEDICAID_HPH_FFCT_DenialCoverSheet_Denied_FAX_JJ_v1.pdf' },
  { code: 'FFTT', category: 'Fax Form Trigger Tests', sample: 'COMMERCIAL_HPH_FFTT_DenialAutoFax_Denied_FAX_JJ_v1.pdf' },
  { code: 'FFB', category: 'Fax Form Builds', sample: 'MEDICAID_HPH_FFB_DenialTranslationFax_Denied_FAX_JJ_v3.pdf' },
  { code: 'LBE', category: 'Letter Builds/Edit', sample: 'COMMERCIAL_HPH_LBE_DenialLetter_MVP_ADL_Denied_FTP_JJ_v3.docx' },
  { code: 'LCT', category: 'Letter Content Tests', sample: 'MEDICAID_HPH_LCT_DenialAppealRights_Denied_FTP_JJ_v2.docx' },
  { code: 'LTT', category: 'Letter Trigger Tests', sample: 'COMMERCIAL_HPH_LTT_DenialFTPTrigger_Denied_FTP_JJ_v1.docx' },
  { code: 'MPB', category: 'Med Policy Builds', sample: 'COMMERCIAL_HPH_MPB_Tier3Experimental_Denied_FTP_JJ_v2.pdf' },
  { code: 'MPCT', category: 'Med Policy Content Tests', sample: 'MEDICAID_HPH_MPCT_ArticleIVSecB_Denied_FTP_JJ_v1.pdf' },
  { code: 'MPTT', category: 'Med Policy Trigger Tests', sample: 'COMMERCIAL_HPH_MPTT_AutoDenyTier3_Denied_FTP_JJ_v1.pdf' },
  { code: 'OTH', category: 'Other Items', sample: 'COMMERCIAL_HPH_OTH_FTPDeliveryConfig_All_FTP_JJ_v1.json' },
];

export default function ConventionLegend({ defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-xl border border-brand-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-left bg-brand-50/70 dark:bg-brand-950/60 hover:bg-brand-100/70 transition"
      >
        <div className="flex items-center gap-2 min-w-0">
          <BookMarked className="w-4 h-4 text-brand-600 dark:text-brand-300 shrink-0" />
          <span className="text-xs font-bold text-slate-900 dark:text-white">Naming Convention Pattern:</span>
          <code className="text-[11px] font-mono text-brand-700 dark:text-brand-200 truncate">
            {'{LOB}_{Product}_{TaskCode}_{DocumentOrRule}_{Scenario}_{Channel}_{Client}_v{Version}.{ext}'}
          </code>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 dark:text-brand-300">
          {open ? 'Hide Examples' : 'View 10 Examples'}
          {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>

      {open && (
        <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-2 border-t border-brand-100 dark:border-slate-800">
          {EXAMPLES.map((ex) => (
            <div
              key={ex.code}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1019]"
            >
              <div className="flex items-center gap-2 mb-0.5">
                <span className="px-1.5 py-0.5 rounded bg-brand-600 text-white font-mono text-[9px] font-bold">
                  {ex.code}
                </span>
                <span className="text-[11px] font-semibold text-slate-900 dark:text-white">{ex.category}</span>
              </div>
              <p className="text-[10px] font-mono text-brand-700 dark:text-brand-300 break-all">{ex.sample}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
