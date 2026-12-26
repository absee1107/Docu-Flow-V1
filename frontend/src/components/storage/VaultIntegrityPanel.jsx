import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Download,
  RefreshCw,
  HardDrive,
  Cloud,
  Snowflake,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { api } from '../../api/client';

export default function VaultIntegrityPanel({ documentId, actorRole }) {
  const [health, setHealth] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const isAdmin = (actorRole || '').toLowerCase() === 'admin';

  useEffect(() => {
    api.getVaultHealth().then(setHealth).catch(() => {});
  }, []);

  const handleVerify = async () => {
    if (!documentId) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.verifyIntegrity(documentId);
      setReport(res);
    } catch (e) {
      setError(e.message || 'Integrity verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleMoveTier = async (versionId, tier = 'Cool') => {
    setBusyId(versionId);
    setError('');
    try {
      await api.setVersionTier(versionId, tier);
      await handleVerify();
    } catch (e) {
      setError(e.message || 'Failed to move tier.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (v) => {
    try {
      await api.downloadVersion(v.version_id, `version_${v.version}.txt`);
    } catch (e) {
      setError(e.message || 'Download failed.');
    }
  };

  const isAzure = health?.backend === 'azure';

  return (
    <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1019] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-white">
            Vault Integrity &amp; Hash Chain
          </h4>
          {health && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                isAzure
                  ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}
            >
              {isAzure ? <Cloud className="w-3 h-3" /> : <HardDrive className="w-3 h-3" />}
              {health.label || (isAzure ? 'Azure Blob' : 'Local Vault')}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleVerify}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Verifying...' : 'Verify Chain'}
        </button>
      </div>

      {error && (
        <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {report && (
        <>
          <div
            className={`p-2.5 rounded-lg border text-xs flex items-center gap-2 font-semibold ${
              report.all_ok
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
            }`}
          >
            {report.all_ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            {report.all_ok
              ? `All ${report.versions_checked} version(s) verified — storage bytes & hash chain intact.`
              : `Integrity mismatch detected across ${report.versions_checked} version(s)!`}
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-[11px]">
              <thead className="bg-brand-700 text-white">
                <tr>
                  <th className="px-3 py-2 text-left">Version</th>
                  <th className="px-3 py-2 text-left">Tier</th>
                  <th className="px-3 py-2 text-center">Storage</th>
                  <th className="px-3 py-2 text-center">Chain</th>
                  <th className="px-3 py-2 text-left">SHA-256 Prefix</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {report.checks.map((c) => (
                  <tr key={c.version_id} className="bg-white dark:bg-[#141824]">
                    <td className="px-3 py-2 font-mono font-bold">{c.version}</td>
                    <td className="px-3 py-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        {c.tier}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-center">
                      {c.storage_ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 inline" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-red-500 inline" />
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {c.chain_ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 inline" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-red-500 inline" />
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-300">
                      {c.content_hash ? c.content_hash.slice(0, 16) + '…' : '—'}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => handleDownload(c)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px] font-semibold"
                      >
                        <Download className="w-3 h-3" /> Download
                      </button>
                      <button
                        type="button"
                        disabled={!isAdmin || busyId === c.version_id || c.tier === 'Cool'}
                        onClick={() => handleMoveTier(c.version_id, 'Cool')}
                        title={isAdmin ? 'Move blob to Cool tier' : 'Admin access required'}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-brand-600 hover:bg-brand-700 text-white text-[10px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Snowflake className="w-3 h-3" /> Move to Cool
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
