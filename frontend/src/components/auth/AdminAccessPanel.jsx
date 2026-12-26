import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, Clock, Ban, Trash2, RefreshCw } from 'lucide-react';
import { api } from '../../api/client';

export default function AdminAccessPanel({ currentUser }) {
  const [users, setUsers] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.adminListUsers();
      setUsers(res.users || []);
      setCatalog(res.permission_catalog || []);
    } catch (e) {
      setError(e.message || 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateUser = async (userId, payload, note) => {
    setError('');
    setMessage('');
    try {
      await api.adminAuthorizeUser(userId, payload);
      setMessage(note);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  const togglePerm = (u, permKey) => {
    const has = u.permissions.includes(permKey);
    const next = has ? u.permissions.filter((p) => p !== permKey) : [...u.permissions, permKey];
    updateUser(u.id, { permissions: next }, `Updated permissions for ${u.full_name}.`);
  };

  const removeUser = async (u) => {
    if (!window.confirm(`Delete user "${u.full_name}" (${u.email})?`)) return;
    try {
      await api.adminDeleteUser(u.id);
      setMessage(`Removed ${u.full_name}.`);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Access Control &amp; User Authorization
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Approve pending registrations, assign roles, and toggle exact module permissions per user.
            </p>
          </div>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {message && (
        <div className="p-3 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 text-xs font-medium">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-900 dark:text-red-200 text-xs font-medium">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141824] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-brand-700 text-white uppercase">
              <tr>
                <th className="px-4 py-3">User / ID</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Assigned Role</th>
                <th className="px-4 py-3">Authorized Modules</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {users.map((u) => {
                const isSelf = u.id === currentUser?.id;
                const badge =
                  u.status === 'active'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                    : u.status === 'pending'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                    : 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200';
                return (
                  <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 align-top">
                      <p className="font-bold text-slate-900 dark:text-white">{u.full_name}</p>
                      <p className="text-[11px] font-mono text-brand-700 dark:text-brand-300">{u.user_code} • {u.email}</p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        {u.department} • Requested: {u.requested_role}
                      </p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${badge}`}>
                        {u.status === 'active' ? <CheckCircle2 className="w-3 h-3" /> : u.status === 'pending' ? <Clock className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
                        {u.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <select
                        value={u.role}
                        disabled={isSelf}
                        onChange={(e) =>
                          updateUser(u.id, { role: e.target.value }, `Assigned ${e.target.value} role to ${u.full_name}.`)
                        }
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        <option value="Viewer">Viewer</option>
                        <option value="Editor">Editor</option>
                        <option value="Admin">Admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="flex flex-wrap gap-1.5">
                        {catalog.map((perm) => {
                          const enabled = u.permissions.includes(perm.key);
                          return (
                            <button
                              key={perm.key}
                              type="button"
                              disabled={isSelf && perm.key === 'dashboard'}
                              onClick={() => togglePerm(u, perm.key)}
                              className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition ${
                                enabled
                                  ? 'bg-brand-600 border-brand-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-brand-400'
                              }`}
                            >
                              {enabled ? '✓ ' : ''}{perm.label}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {u.status !== 'active' && (
                          <button
                            onClick={() =>
                              updateUser(
                                u.id,
                                { status: 'active', role: u.requested_role || u.role },
                                `Approved & authorized ${u.full_name}.`
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            Approve
                          </button>
                        )}
                        {u.status === 'active' && !isSelf && (
                          <button
                            onClick={() =>
                              updateUser(u.id, { status: 'suspended' }, `Suspended ${u.full_name}.`)
                            }
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white"
                          >
                            Suspend
                          </button>
                        )}
                        {!isSelf && (
                          <button
                            onClick={() => removeUser(u)}
                            className="p-1.5 rounded-lg bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300 hover:bg-red-200"
                            title="Delete User"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
