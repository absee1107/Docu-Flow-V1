import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Columns,
  AlignLeft,
  ChevronUp,
  ChevronDown,
  Printer,
  FileDown,
  ShieldCheck,
  Sparkles,
  FileText,
} from 'lucide-react';
import { api } from '../../api/client';

export default function DraftableCompareWorkspace({ preloadedComparison = null, actorRole = 'Admin' }) {
  const [oldFile, setOldFile] = useState(null);
  const [newFile, setNewFile] = useState(null);
  const [result, setResult] = useState(null);
  const [viewMode, setViewMode] = useState('split'); // 'split' | 'unified'
  const [engineMode, setEngineMode] = useState('tokens'); // 'tokens' (jumpable 3-pane) | 'rich' (mammoth HTML preserving tables/bold)
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [error, setError] = useState('');

  const leftPaneRef = useRef(null);
  const rightPaneRef = useRef(null);
  const unifiedPaneRef = useRef(null);
  const isSyncingRef = useRef(false);

  // Auto-load a historical comparison into the Draftable 3-pane viewer when clicked
  useEffect(() => {
    if (!preloadedComparison) return;
    setLoading(true);
    api
      .compareTextDraftable({
        old_filename: `${preloadedComparison.document_name} (${preloadedComparison.old_version})`,
        new_filename: `${preloadedComparison.document_name} (${preloadedComparison.new_version})`,
        old_text: preloadedComparison.old_content || '',
        new_text: preloadedComparison.new_content || '',
      })
      .then((res) => {
        setResult(res);
        setActiveIndex(0);
        setEngineMode('tokens');
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [preloadedComparison?.id]);

  const changes = result?.changes || [];
  const tokens = result?.tokens || [];
  const activeChangeId = changes[activeIndex]?.id;

  // Proportional synchronized scrolling with requestAnimationFrame loop prevention
  const handleScroll = (source) => {
    if (isSyncingRef.current || viewMode !== 'split') return;
    isSyncingRef.current = true;

    const src = source === 'left' ? leftPaneRef.current : rightPaneRef.current;
    const dst = source === 'left' ? rightPaneRef.current : leftPaneRef.current;
    if (src && dst) {
      const ratio = src.scrollTop / (src.scrollHeight - src.clientHeight || 1);
      dst.scrollTop = ratio * (dst.scrollHeight - dst.clientHeight);
    }

    requestAnimationFrame(() => {
      isSyncingRef.current = false;
    });
  };

  const jumpToChange = (idx) => {
    if (changes.length === 0) return;
    const bounded = (idx + changes.length) % changes.length;
    setActiveIndex(bounded);
    const cid = changes[bounded].id;
    requestAnimationFrame(() => {
      const targets = document.querySelectorAll(`[data-change-id="${cid}"]`);
      targets.forEach((el) => el.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    });
  };

  // Keyboard shortcuts: Alt + ArrowUp / Alt + ArrowDown
  useEffect(() => {
    const onKey = (e) => {
      if (e.altKey && e.key === 'ArrowDown') {
        e.preventDefault();
        jumpToChange(activeIndex + 1);
      } else if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault();
        jumpToChange(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, changes.length]);

  const handleCompareFiles = async (e) => {
    e.preventDefault();
    if (!oldFile || !newFile) {
      setError('Please select both the Original and Modified files (.docx, .txt, .md, or .pdf).');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('old_file', oldFile);
      fd.append('new_file', newFile);
      fd.append('actor_role', actorRole);
      const data = await api.compareDocxDraftable(fd);
      setResult(data);
      setActiveIndex(0);
    } catch (err) {
      setError(err.message || 'Document comparison failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleExportPdf = () => {
    if (!result) return;
    const win = window.open('', '_blank', 'width=980,height=740');
    if (!win) return;
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Redline Comparison - ${result.summary.old_filename} vs ${result.summary.new_filename}</title>
          <style>
            body { padding: 32px; font-family: system-ui, -apple-system, sans-serif; color: #111827; line-height: 1.6; }
            h2 { margin: 0 0 6px; color: #42307D; }
            .meta { font-size: 12px; color: #475569; margin-bottom: 18px; border-bottom: 2px solid #7F56D9; padding-bottom: 10px; }
            ins { background-color: #dcfce7 !important; color: #166534 !important; text-decoration: none; border-bottom: 2px solid #22c55e; padding: 1px 2px; }
            del { background-color: #fee2e2 !important; color: #991b1b !important; text-decoration: line-through; padding: 1px 2px; }
            table { border-collapse: collapse; width: 100%; margin: 12px 0; }
            td, th { border: 1px solid #cbd5e1; padding: 6px 8px; }
            @media print { * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; } }
          </style>
        </head>
        <body>
          <h2>DOCU-FLOW Document Redline Comparison</h2>
          <div class="meta">
            <strong>Original:</strong> ${result.summary.old_filename} &nbsp;&rarr;&nbsp;
            <strong>Modified:</strong> ${result.summary.new_filename} &nbsp;|&nbsp;
            <strong>Delta:</strong> ${result.summary.delta_percent}% &nbsp;|&nbsp;
            <strong>Changes:</strong> +${result.summary.additions} / -${result.summary.deletions}
          </div>
          <div class="doc-redline">${result.redline_html}</div>
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
  };

  const handleExportDocx = async () => {
    if (!result) return;
    setExportingDocx(true);
    setError('');
    try {
      const blob = await api.exportRedlineDocx({
        tokens: result.tokens,
        redline_html: result.redline_html,
        old_filename: result.summary.old_filename,
        new_filename: result.summary.new_filename,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'redline_track_changes.docx';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setExportingDocx(false);
    }
  };

  const renderTokensPane = (side) => (
    <div className="whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed">
      {tokens.map((part, idx) => {
        if (side === 'left' && part.type === 'insert') return null;
        if (side === 'right' && part.type === 'delete') return null;
        const isActive = part.id && part.id === activeChangeId;
        if (part.type === 'delete') {
          return (
            <del
              key={idx}
              data-change-id={part.id}
              className={`bg-red-100 text-red-900 dark:bg-red-500/25 dark:text-red-200 px-0.5 rounded line-through transition-all ${
                isActive ? 'ring-2 ring-brand-500 bg-red-200 dark:bg-red-500/45 font-semibold' : ''
              }`}
            >
              {part.text}
            </del>
          );
        }
        if (part.type === 'insert') {
          return (
            <ins
              key={idx}
              data-change-id={part.id}
              className={`bg-emerald-100 text-emerald-900 dark:bg-emerald-500/25 dark:text-emerald-200 no-underline border-b-2 border-emerald-500 px-0.5 rounded transition-all ${
                isActive ? 'ring-2 ring-brand-500 bg-emerald-200 dark:bg-emerald-500/45 font-semibold' : ''
              }`}
            >
              {part.text}
            </ins>
          );
        }
        return <span key={idx}>{part.text}</span>;
      })}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Local Two-File Upload Bar */}
      <form
        onSubmit={handleCompareFiles}
        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Local Confidential Word Comparison (Draftable-Style 3-Pane Engine)
            </h3>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" /> 100% Offline In-Memory (mammoth + htmldiff2 + diff-match-patch)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600 dark:text-slate-300 mb-1">
              Original Document (.docx / .txt / .md / .pdf)
            </label>
            <input
              type="file"
              accept=".docx,.txt,.md,.pdf,.rtf"
              onChange={(e) => setOldFile(e.target.files?.[0] || null)}
              className="w-full text-xs file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-brand-600 file:text-white file:text-xs file:font-semibold hover:file:bg-brand-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-600 dark:text-slate-300 mb-1">
              Modified Document (.docx / .txt / .md / .pdf)
            </label>
            <input
              type="file"
              accept=".docx,.txt,.md,.pdf,.rtf"
              onChange={(e) => setNewFile(e.target.files?.[0] || null)}
              className="w-full text-xs file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-brand-600 file:text-white file:text-xs file:font-semibold hover:file:bg-brand-700"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-xs font-bold bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white shadow transition"
          >
            <Upload className="w-4 h-4" />
            {loading ? 'Comparing In Memory...' : 'Compare Two Documents'}
          </button>
        </div>

        {error && (
          <div className="p-2.5 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-200 text-xs">
            {error}
          </div>
        )}
      </form>

      {/* Three-Pane Draftable Workspace */}
      {result && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden shadow-sm">
          {/* Action Toolbar */}
          <div className="px-4 py-2.5 bg-brand-700 text-white flex flex-wrap items-center justify-between gap-3">
            {/* View & Engine Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-black/25 p-0.5">
                <button
                  onClick={() => setViewMode('split')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                    viewMode === 'split' ? 'bg-white text-brand-900' : 'text-white/85 hover:text-white'
                  }`}
                >
                  <Columns className="w-3 h-3" /> Side-by-Side
                </button>
                <button
                  onClick={() => setViewMode('unified')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                    viewMode === 'unified' ? 'bg-white text-brand-900' : 'text-white/85 hover:text-white'
                  }`}
                >
                  <AlignLeft className="w-3 h-3" /> Unified Redline
                </button>
              </div>

              <div className="inline-flex rounded-lg bg-black/25 p-0.5">
                <button
                  onClick={() => setEngineMode('tokens')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                    engineMode === 'tokens' ? 'bg-white text-brand-900' : 'text-white/85 hover:text-white'
                  }`}
                >
                  Tracked Tokens
                </button>
                <button
                  onClick={() => setEngineMode('rich')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                    engineMode === 'rich' ? 'bg-white text-brand-900' : 'text-white/85 hover:text-white'
                  }`}
                  title="Preserves Word headings, bold/italic, lists, and tables via mammoth + htmldiff2"
                >
                  Rich Word Layout
                </button>
              </div>
            </div>

            {/* Prev / Next Change Stepper */}
            <div className="flex items-center gap-1.5 bg-black/25 rounded-lg px-2 py-1">
              <button
                onClick={() => jumpToChange(activeIndex - 1)}
                disabled={changes.length === 0}
                title="Previous Change (Alt + Up)"
                className="flex items-center gap-0.5 px-2 py-0.5 rounded hover:bg-white/15 disabled:opacity-40 text-[11px] font-semibold"
              >
                <ChevronUp className="w-3.5 h-3.5" /> Prev
              </button>
              <span className="text-[11px] font-mono px-1.5">
                {changes.length > 0 ? `${activeIndex + 1} / ${changes.length}` : '0 changes'}
              </span>
              <button
                onClick={() => jumpToChange(activeIndex + 1)}
                disabled={changes.length === 0}
                title="Next Change (Alt + Down)"
                className="flex items-center gap-0.5 px-2 py-0.5 rounded hover:bg-white/15 disabled:opacity-40 text-[11px] font-semibold"
              >
                Next <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Export Controls */}
            <div className="flex items-center gap-2">
              <button
                onClick={handleExportPdf}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-white/15 hover:bg-white/25 transition"
              >
                <Printer className="w-3.5 h-3.5" /> Export PDF
              </button>
              <button
                onClick={handleExportDocx}
                disabled={exportingDocx}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-500 hover:bg-emerald-600 text-white transition"
              >
                <FileDown className="w-3.5 h-3.5" />
                {exportingDocx ? 'Exporting...' : 'Export Word (.docx)'}
              </button>
            </div>
          </div>

          {/* 3-Pane Body */}
          <div className="grid grid-cols-1 xl:grid-cols-12">
            {/* Document Canvas (9 cols) */}
            <div className="xl:col-span-9 p-4 bg-slate-50 dark:bg-[#0D1019]">
              {viewMode === 'split' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Left: Original */}
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden flex flex-col">
                    <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex items-center gap-2 text-xs font-semibold truncate">
                      <FileText className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      <span className="truncate">Original: {result.summary.old_filename}</span>
                    </div>
                    <div
                      ref={leftPaneRef}
                      onScroll={() => handleScroll('left')}
                      className="h-[540px] overflow-y-auto p-5 pane-left-only"
                    >
                      {engineMode === 'rich' ? (
                        <div className="doc-redline text-[13px]" dangerouslySetInnerHTML={{ __html: result.redline_html }} />
                      ) : (
                        renderTokensPane('left')
                      )}
                    </div>
                  </div>

                  {/* Right: Modified */}
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden flex flex-col">
                    <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex items-center gap-2 text-xs font-semibold truncate">
                      <FileText className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="truncate">Modified: {result.summary.new_filename}</span>
                    </div>
                    <div
                      ref={rightPaneRef}
                      onScroll={() => handleScroll('right')}
                      className="h-[540px] overflow-y-auto p-5 pane-right-only"
                    >
                      {engineMode === 'rich' ? (
                        <div className="doc-redline text-[13px]" dangerouslySetInnerHTML={{ __html: result.redline_html }} />
                      ) : (
                        renderTokensPane('right')
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  ref={unifiedPaneRef}
                  className="max-w-4xl mx-auto h-[580px] overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] p-7"
                >
                  {engineMode === 'rich' ? (
                    <div className="doc-redline text-[13px]" dangerouslySetInnerHTML={{ __html: result.redline_html }} />
                  ) : (
                    renderTokensPane('unified')
                  )}
                </div>
              )}
            </div>

            {/* Right Tracked Changes Sidebar (3 cols) */}
            <aside className="xl:col-span-3 border-t xl:border-t-0 xl:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] flex flex-col max-h-[612px]">
              <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Tracked Changes ({changes.length})
                  </span>
                  <span className="text-xs font-extrabold text-brand-600 dark:text-brand-400">
                    {result.summary.delta_percent}% Δ
                  </span>
                </div>
                <div className="flex gap-2 text-[10px] font-bold">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
                    +{result.summary.additions} Additions
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200">
                    -{result.summary.deletions} Deletions
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Tip: Click any card or press <kbd className="px-1 rounded bg-slate-200 dark:bg-slate-800">Alt+↑/↓</kbd> to step.
                </p>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {changes.map((ch, idx) => {
                  const selected = idx === activeIndex;
                  const isAdd = ch.type === 'insert';
                  return (
                    <button
                      key={ch.id}
                      onClick={() => {
                        setEngineMode('tokens');
                        jumpToChange(idx);
                      }}
                      className={`w-full text-left p-2.5 rounded-lg border text-xs transition ${
                        selected
                          ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/60 ring-1 ring-brand-500'
                          : 'border-slate-200 dark:border-slate-800 hover:border-brand-400'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                            isAdd
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                              : 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200'
                          }`}
                        >
                          {isAdd ? 'Inserted' : 'Deleted'}
                        </span>
                        <span className="text-[10px] font-mono opacity-60">#{idx + 1}</span>
                      </div>
                      <p className="text-[11px] font-medium line-clamp-3 text-slate-800 dark:text-slate-200">
                        &ldquo;{ch.text}&rdquo;
                      </p>
                    </button>
                  );
                })}
                {changes.length === 0 && (
                  <p className="text-xs text-slate-500 text-center py-6">
                    Both documents are identical.
                  </p>
                )}
              </div>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
