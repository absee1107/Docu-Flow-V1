import React, { useState } from 'react';
import { StorageCredentials, StorageType } from '../types';
import { KeyRound, ShieldCheck, Database, Server, CloudLightning, HardDrive, RefreshCw } from 'lucide-react';

interface StorageConnectorProps {
  clientName: string;
  credentials: StorageCredentials;
  onChangeCredentials: (creds: StorageCredentials) => void;
  onConnect: () => void;
  theme: {
    primaryBg: string;
    primaryHoverBg: string;
    primaryText: string;
    accentText: string;
    lightBg: string;
    badgeBg: string;
    badgeText: string;
    accentBorder: string;
    accentRing: string;
  };
}

export default function StorageConnector({
  clientName,
  credentials,
  onChangeCredentials,
  onConnect,
  theme,
}: StorageConnectorProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleConnect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!credentials.host || !credentials.username) {
      setError('Please provide a host address and username.');
      return;
    }
    setError('');
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      onConnect();
    }, 1200);
  };

  const handleDisconnect = () => {
    onChangeCredentials({
      ...credentials,
      isConnected: false,
    });
  };

  const handleTypeSelect = (type: StorageType) => {
    let port = '21';
    let rootPath = '/var/www/@documents';
    if (type === 's3') {
      port = '443';
      rootPath = 's3://commercial-letters-bucket';
    } else if (type === 'azure') {
      port = '443';
      rootPath = 'azure://legal-templates-blob';
    } else if (type === 'local') {
      port = 'N/A';
      rootPath = 'D:\\EnterpriseRepository';
    }

    onChangeCredentials({
      ...credentials,
      type,
      port,
      rootPath,
    });
  };

  const getIcon = (type: StorageType) => {
    switch (type) {
      case 'ftp': return <Server className="h-5 w-5" />;
      case 's3': return <CloudLightning className="h-5 w-5" />;
      case 'azure': return <Database className="h-5 w-5" />;
      case 'local': return <HardDrive className="h-5 w-5" />;
    }
  };

  if (credentials.isConnected) {
    return (
      <div id="storage-connected" className="bg-white border border-slate-200 rounded p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 shadow-sm">
        <div className="flex items-center space-x-3">
          <div className={`p-2 ${theme.lightBg} ${theme.primaryText} rounded border ${theme.accentBorder}`}>
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <h4 id="storage-status" className="text-xs font-bold text-slate-800 flex items-center space-x-2">
              <span>Isolated Storage Sector: <strong className={theme.primaryText}>{clientName}</strong></span>
              <span className={`inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-black uppercase ${theme.badgeBg} ${theme.badgeText}`}>
                {credentials.type.toUpperCase()} • SECURED
              </span>
            </h4>
            <p id="storage-details" className="text-[10px] text-slate-500 font-mono mt-0.5 leading-none">
              Addr: {credentials.host} | Port: {credentials.port} | Path: {credentials.rootPath} | User: {credentials.username}
            </p>
          </div>
        </div>
        <div className="flex items-center space-x-2 shrink-0">
          <button
            type="button"
            onClick={onConnect} // Quick refresh mock
            className="p-1 px-2.5 text-[10px] bg-slate-50 text-slate-600 hover:text-slate-800 border border-slate-300 rounded font-bold transition cursor-pointer flex items-center space-x-1"
          >
            <RefreshCw className="h-2.5 w-2.5 animate-spin-slow" />
            <span>Verify Connection</span>
          </button>
          <button
            type="button"
            onClick={handleDisconnect}
            className="p-1 px-2.5 text-[10px] bg-red-50 text-red-600 hover:bg-red-100 rounded font-bold transition cursor-pointer"
          >
            Revoke Credentials
          </button>
        </div>
      </div>
    );
  }

  return (
    <div id="storage-setup-box" className="p-4 bg-white border border-slate-200 rounded shadow-md max-w-sm mx-auto my-4 text-[13px] border-t-4 border-t-slate-800" style={{ borderTopColor: 'var(--theme-primary)' }}>
      <div className="text-center mb-3">
        <div className={`inline-flex p-2.5 ${theme.lightBg} ${theme.primaryText} rounded-full mb-1.5 border ${theme.accentBorder}`}>
          <KeyRound className="h-5 w-5" />
        </div>
        <h3 id="connector-title" className="text-sm font-bold text-slate-800 flex flex-col">
          <span>Storage Authentication Blueprint</span>
          <span className="text-[11px] font-semibold text-slate-500 mt-0.5">Secure isolated access for <strong className={theme.accentText}>{clientName}</strong></span>
        </h3>
        <p id="connector-desc" className="text-slate-500 text-[10px] mt-1 leading-tight max-w-xs mx-auto">
          Business analysts must upload administrative documents to this client's connected drive (FTP, S3, or Local). Initialize workspace below.
        </p>
      </div>

      <form onSubmit={handleConnect} className="space-y-3">
        <div>
          <label className="block text-[8px] font-black uppercase text-slate-500 tracking-wider mb-1">
            Storage Protocol Selection
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {(['ftp', 's3', 'local', 'azure'] as StorageType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleTypeSelect(t)}
                className={`py-1.5 px-1 flex flex-col items-center justify-center border rounded transition text-[10px] font-bold cursor-pointer ${
                  credentials.type === t
                    ? `${theme.primaryBg} text-white ${theme.accentBorder}`
                    : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                }`}
              >
                <div className="scale-90">{getIcon(t)}</div>
                <span className="mt-0.5 uppercase font-mono text-[8px]">{t}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Server address / host</label>
            <input
              type="text"
              placeholder="e.g. ftp.medical.org"
              value={credentials.host}
              onChange={e => onChangeCredentials({ ...credentials, host: e.target.value })}
              className={`w-full text-xs border border-slate-300 rounded px-2 py-1 ${theme.accentRing} font-mono text-slate-700`}
              required
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Port</label>
            <input
              type="text"
              placeholder="e.g. 21"
              value={credentials.port || ''}
              onChange={e => onChangeCredentials({ ...credentials, port: e.target.value })}
              className={`w-full text-xs border border-slate-300 rounded px-2 py-1 ${theme.accentRing} font-mono text-slate-700`}
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Root Storage folder Path / Bucket Name</label>
          <input
            type="text"
            placeholder="e.g. /var/www/uploads/production-v1"
            value={credentials.rootPath}
            onChange={e => onChangeCredentials({ ...credentials, rootPath: e.target.value })}
            className={`w-full text-xs border border-slate-300 rounded px-2 py-1 ${theme.accentRing} font-mono text-slate-700`}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Username (login)</label>
            <input
              type="text"
              placeholder="e.g. clara_analyst"
              value={credentials.username}
              onChange={e => onChangeCredentials({ ...credentials, username: e.target.value })}
              className={`w-full text-xs border border-slate-300 rounded px-2 py-1 ${theme.accentRing} text-slate-700`}
              required
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Password key</label>
            <input
              type="password"
              placeholder="••••••••••••••"
              value={credentials.token || ''}
              onChange={e => onChangeCredentials({ ...credentials, token: e.target.value })}
              className={`w-full text-xs border border-slate-300 rounded px-2 py-1 ${theme.accentRing} text-slate-700`}
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Secondary secure API key token (Optional)</label>
          <input
            type="text"
            placeholder="e.g. api_ak_live_8829a8f2e2"
            value={credentials.apiKey || ''}
            onChange={e => onChangeCredentials({ ...credentials, apiKey: e.target.value })}
            className={`w-full text-xs border border-slate-300 rounded px-2 py-1 ${theme.accentRing} font-mono text-slate-700`}
          />
        </div>

        {error && <div className="text-[11px] text-red-600 font-bold leading-tight">{error}</div>}

        <button
          type="submit"
          disabled={loading}
          className={`w-full ${theme.primaryBg} ${theme.primaryHoverBg} text-white font-bold text-xs py-1.5 rounded shadow transition flex items-center justify-center space-x-1 cursor-pointer disabled:bg-slate-300`}
        >
          {loading ? (
            <>
              <svg className="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              <span>Connecting and Isolating Process...</span>
            </>
          ) : (
            <span>Connect & Save Client Workspace</span>
          )}
        </button>
      </form>
    </div>
  );
}
