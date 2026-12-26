const API_BASE = import.meta.env.VITE_API_BASE || '/api';

export function getAuthToken() {
  return localStorage.getItem('docuflow_token') || '';
}

export function setAuthToken(token) {
  if (token) localStorage.setItem('docuflow_token', token);
  else localStorage.removeItem('docuflow_token');
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const headers = { ...(options.headers || {}) };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      detail = errJson.detail || JSON.stringify(errJson);
    } catch {
      const text = await res.text();
      if (text) detail = text;
    }
    throw new Error(detail);
  }
  return res.json();
}

function buildQuery(params = {}) {
  const entries = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== null && v !== '' && v !== 'All'
  );
  const qs = new URLSearchParams(entries).toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  baseUrl: API_BASE,

  health: () => request('/health'),

  // Auth & Role Profiles
  getRoles: () => request('/auth/roles'),
  getMe: (role) => request(`/auth/me${buildQuery({ role })}`),

  // Dashboard (supports single, multiple array, or 'All')
  getDashboard: (clients = 'All') => {
    const param = Array.isArray(clients)
      ? clients.length === 0
        ? undefined
        : clients.join(',')
      : clients && clients !== 'All'
      ? clients
      : undefined;
    return request(`/dashboard${buildQuery({ clients: param })}`);
  },

  // Clients
  getClients: (includeInactive = false) =>
    request(`/clients${includeInactive ? '?include_inactive=true' : ''}`),
  createClient: (payload, actor_role = 'Admin') =>
    request(`/clients${buildQuery({ actor_role })}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateClient: (id, payload) =>
    request(`/clients/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  // Exception Trigger Matrix
  getMatrix: (params = {}) => request(`/matrix${buildQuery(params)}`),
  createMatrixRule: (payload, actor_role = 'Admin') =>
    request(`/matrix/rules${buildQuery({ actor_role })}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateMatrixRule: (id, payload, actor_role = 'Admin') =>
    request(`/matrix/rules/${id}${buildQuery({ actor_role })}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteMatrixRule: (id, actor_role = 'Admin') =>
    request(`/matrix/rules/${id}${buildQuery({ actor_role })}`, {
      method: 'DELETE',
    }),
  getMatrixExportUrl: (params = {}) => `${API_BASE}/matrix/export${buildQuery(params)}`,

  // Tasks (10 operational categories)
  getTasks: () => request('/tasks'),

  // Repository Directory
  getRepository: (params = {}) => request(`/repository${buildQuery(params)}`),
  getTemplateDetail: (id) => request(`/repository/${id}`),
  createTemplate: (payload, actor_role = 'Admin') =>
    request(`/repository${buildQuery({ actor_role })}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteTemplate: (id, actor_role = 'Admin') =>
    request(`/repository/${id}${buildQuery({ actor_role })}`, {
      method: 'DELETE',
    }),

  // Wording Analysis & Compare
  listComparisons: (params = {}) => request(`/compare${buildQuery(params)}`),
  getComparisonDetail: (id) => request(`/compare/${id}`),
  updateComparisonStatus: (id, audit_status, actor_role = 'Admin') =>
    request(`/compare/${id}/status${buildQuery({ actor_role })}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audit_status }),
    }),
  uploadChangedDocument: (formData) =>
    request('/compare/upload', {
      method: 'POST',
      body: formData,
    }),
  compareDirect: (payload, actor_role = 'Admin') =>
    request(`/compare/direct${buildQuery({ actor_role })}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getAuditReport: (id, actor_role = 'Admin') =>
    request(`/compare/${id}/report${buildQuery({ actor_role })}`),
  getAuditPdfUrl: (id, actor_role = 'Admin') =>
    `${API_BASE}/compare/${id}/export-pdf${buildQuery({ actor_role })}`,

  // Global Search
  globalSearch: (q) => request(`/search${buildQuery({ q })}`),

  // Audit Logs
  getAuditLogs: (params = {}) => request(`/audit-logs${buildQuery(params)}`),
  exportAuditLogsCsvUrl: `${API_BASE}/audit-logs/export`,
  exportAuditLogsJsonUrl: `${API_BASE}/audit-logs/export-json`,

  // Real Excel Workbook Tabs (Sheet1 & Sheet2 Separate)
  getSheet1: (params = {}) => request(`/excel/sheet1${buildQuery(params)}`),
  createSheet1Row: (payload, actor_role = 'Admin') =>
    request(`/excel/sheet1${buildQuery({ actor_role })}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateSheet1Row: (id, payload, actor_role = 'Admin') =>
    request(`/excel/sheet1/${id}${buildQuery({ actor_role })}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteSheet1Row: (id, actor_role = 'Admin') =>
    request(`/excel/sheet1/${id}${buildQuery({ actor_role })}`, {
      method: 'DELETE',
    }),
  uploadSheet1: (formData) =>
    request('/excel/sheet1/upload', {
      method: 'POST',
      body: formData,
    }),
  getSheet1ExportUrl: (params = {}, format = 'xlsx', actor_role = 'Admin') =>
    `${API_BASE}/excel/sheet1/export${buildQuery({ ...params, format, actor_role })}`,

  getSheet2: (params = {}) => request(`/excel/sheet2${buildQuery(params)}`),
  createSheet2Row: (payload, actor_role = 'Admin') =>
    request(`/excel/sheet2${buildQuery({ actor_role })}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateSheet2Row: (id, payload, actor_role = 'Admin') =>
    request(`/excel/sheet2/${id}${buildQuery({ actor_role })}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteSheet2Row: (id, actor_role = 'Admin') =>
    request(`/excel/sheet2/${id}${buildQuery({ actor_role })}`, {
      method: 'DELETE',
    }),
  uploadSheet2: (formData) =>
    request('/excel/sheet2/upload', {
      method: 'POST',
      body: formData,
    }),
  getSheet2ExportUrl: (params = {}, format = 'xlsx', actor_role = 'Admin') =>
    `${API_BASE}/excel/sheet2/export${buildQuery({ ...params, format, actor_role })}`,

  uploadCombinedWorkbook: (formData) =>
    request('/excel/workbook/upload', {
      method: 'POST',
      body: formData,
    }),
  getCombinedWorkbookExportUrl: (actor_role = 'Admin') =>
    `${API_BASE}/excel/workbook/export${buildQuery({ actor_role })}`,

  // Modern Auth & Admin Access Control (RBAC)
  login: (identifier, password) =>
    request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    }),
  register: (payload) =>
    request('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  getSession: () => request('/auth/session'),
  getPermissions: () => request('/auth/permissions'),
  adminListUsers: () => request('/admin/users'),
  adminAuthorizeUser: (userId, payload) =>
    request(`/admin/users/${userId}/authorize`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  adminDeleteUser: (userId) =>
    request(`/admin/users/${userId}`, {
      method: 'DELETE',
    }),

  // Draftable-Style Local Word Comparison
  compareDocxDraftable: (formData) =>
    request('/compare/docx', {
      method: 'POST',
      body: formData,
    }),
  compareTextDraftable: (payload) =>
    request('/compare/docx-from-text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  exportRedlineDocx: async (payload) => {
    const token = getAuthToken();
    const res = await fetch(`${API_BASE}/compare/export-docx`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to export Word redline (.docx)');
    return res.blob();
  },

  // Linked Documents & Naming Convention Validation
  listTemplateDocuments: (templateId) => request(`/templates/${templateId}/documents`),
  linkDocument: (templateId, payload) =>
    request(`/templates/${templateId}/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  unlinkDocument: (templateId, documentId) =>
    request(`/templates/${templateId}/documents/${documentId}`, {
      method: 'DELETE',
    }),
  listDocuments: (params = {}) => request(`/documents${buildQuery(params)}`),
  getDocument: (id) => request(`/documents/${id}`),
  viewDocument: (id) => request(`/documents/${id}/view`),
  getRawDocumentUrl: (id) => `${API_BASE}/documents/${id}/view?format=raw`,
  validateConvention: (templateId, fileName) =>
    request('/conventions/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ template_id: templateId, file_name: fileName }),
    }),

  // Person-Wise Monthly Performance Dashboard
  getPerformanceUsers: () => request('/performance/users'),
  getPerformanceMonthly: (params = {}) => request(`/performance/monthly${buildQuery(params)}`),
  getPerformanceTrend: (params = {}) => request(`/performance/trend${buildQuery(params)}`),
  getPerformanceTickets: (params = {}) => request(`/performance/tickets${buildQuery(params)}`),
  getPerformanceErrors: (params = {}) => request(`/performance/errors${buildQuery(params)}`),
  createPerformanceError: (payload) =>
    request('/performance/errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  resolvePerformanceError: (id, resolvedById) =>
    request(`/performance/errors/${id}/resolve${buildQuery({ resolved_by_id: resolvedById })}`, {
      method: 'PATCH',
    }),
  syncTracker: (payload) =>
    request('/performance/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getSyncLogs: () => request('/performance/sync-logs'),
  getSchedulerStatus: () => request('/performance/scheduler/status'),
  getTicketTimeline: (ticketNumber) =>
    request(`/tickets/${encodeURIComponent(ticketNumber)}/timeline`),

  // Admin-Only Live Tracker File (data/tracker.xlsx)
  getTrackerFileMeta: () => request('/performance/tracker/file'),
  getTrackerSheet: (sheet) => request(`/performance/tracker/sheets/${encodeURIComponent(sheet)}`),
  addTrackerRow: (sheet, payload) =>
    request(`/performance/tracker/sheets/${encodeURIComponent(sheet)}/rows`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateTrackerRow: (sheet, rowId, patch) =>
    request(`/performance/tracker/sheets/${encodeURIComponent(sheet)}/rows/${rowId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patch }),
    }),
  deleteTrackerRow: (sheet, rowId) =>
    request(`/performance/tracker/sheets/${encodeURIComponent(sheet)}/rows/${rowId}`, {
      method: 'DELETE',
    }),
  syncTrackerFile: () =>
    request('/performance/tracker/sync', {
      method: 'POST',
    }),

  // Unified Storage Vault, Integrity & Tiering
  getVaultHealth: () => request('/vault/health'),
  verifyIntegrity: (documentId) => request(`/vault/documents/${documentId}/verify-integrity`),
  getVersionDownloadUrl: (versionId) => `${API_BASE}/vault/versions/${versionId}/download`,
  downloadVersion: async (versionId, fallbackName = `version_${versionId}`) => {
    const token = getAuthToken();
    const res = await fetch(`${API_BASE}/vault/versions/${versionId}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`);
    const disp = res.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="([^"]+)"/);
    const filename = match ? match[1] : fallbackName;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },
  getVersionStorageMeta: (versionId) => request(`/vault/versions/${versionId}/metadata`),
  setVersionTier: (versionId, tier) =>
    request(`/vault/versions/${versionId}/tier${buildQuery({ tier })}`, {
      method: 'POST',
    }),

  // Full Lineage Graph & Unified Registry
  getTemplateLineage: (templateId) => request(`/lineage/template/${templateId}`),
  getDocumentLineage: (linkedDocumentId) => request(`/lineage/document/${linkedDocumentId}`),
  getRegistry: (params = {}) => request(`/lineage/registry${buildQuery(params)}`),

  // Storage Lifecycle, Retention & Two-Person Purge Approval
  getRetentionPolicies: () => request('/lifecycle/policies'),
  updateRetentionPolicy: (id, payload) =>
    request(`/lifecycle/policies/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  runLifecycle: () => request('/lifecycle/run', { method: 'POST' }),
  getStorageUsage: () => request('/lifecycle/storage-usage'),
  requestPurge: (documentVersionId, reason) =>
    request('/lifecycle/purge/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document_version_id: documentVersionId, reason }),
    }),
  listPendingPurges: () => request('/lifecycle/purge/pending'),
  approvePurge: (id) => request(`/lifecycle/purge/${id}/approve`, { method: 'POST' }),
  rejectPurge: (id) => request(`/lifecycle/purge/${id}/reject`, { method: 'POST' }),
};
