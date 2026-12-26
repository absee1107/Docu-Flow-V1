import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  UserRole,
  StorageCredentials,
  Client,
  TriggerRow,
  DocumentFile,
  AnalyticsLog,
  TemplateOperationalRow,
} from './types';
import {
  INITIAL_CLIENTS,
  INITIAL_TRIGGERS,
  INITIAL_OPERATIONAL_ROW,
  INITIAL_DOCUMENTS,
  INITIAL_ANALYTICS,
} from './data/initialData';
import StorageConnector from './components/StorageConnector';
import RepositoryTab from './components/RepositoryTab';
import TriggerGridTab from './components/TriggerGridTab';
import AnalyticsTab from './components/AnalyticsTab';
import DashboardTab from './components/DashboardTab';
import {
  downloadWorkspaceZIP,
  generateTriggerCSV,
  removeDocumentFromFS,
  writeDocumentToFS,
  writeTriggerCSVToFS,
} from './utils/workspaceSync';
import {
  FolderLock,
  Compass,
  FileSpreadsheet,
  Gauge,
  User,
  ShieldAlert,
  Search,
  ExternalLink,
  LifeBuoy,
  LogOut,
  FolderOpen,
  LayoutDashboard,
  Layers,
  Terminal,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  FileCode,
  Download,
  Plus,
} from 'lucide-react';

function sanitizeText(str: string | undefined | null): string {
  if (!str) return '';
  return str
    .replace(/\uFFFD/g, '-')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\r\n/g, '\n');
}

export type LayoutTheme = 'slate' | 'emerald' | 'ocean' | 'midnight' | 'amber';

export const THEMES = {
  slate: {
    id: 'slate' as LayoutTheme,
    name: 'High Density Slate',
    primaryBg: 'bg-blue-600',
    primaryHoverBg: 'hover:bg-blue-700',
    primaryText: 'text-blue-600',
    accentText: 'text-blue-700',
    lightBg: 'bg-blue-50/50',
    badgeBg: 'bg-blue-100',
    badgeText: 'text-blue-800',
    accentBorder: 'border-blue-200',
    accentRing: 'focus:ring-blue-500',
    headerBg: '#0F172A',
    subHeaderBg: '#1E293B',
  },
  emerald: {
    id: 'emerald' as LayoutTheme,
    name: 'Clinical Emerald',
    primaryBg: 'bg-emerald-600',
    primaryHoverBg: 'hover:bg-emerald-700',
    primaryText: 'text-emerald-600',
    accentText: 'text-[#065F46]',
    lightBg: 'bg-emerald-50/50',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
    accentBorder: 'border-emerald-200',
    accentRing: 'focus:ring-emerald-500',
    headerBg: '#022C22',
    subHeaderBg: '#064E3B',
  },
  ocean: {
    id: 'ocean' as LayoutTheme,
    name: 'Cerulean Deep',
    primaryBg: 'bg-cyan-600',
    primaryHoverBg: 'hover:bg-cyan-700',
    primaryText: 'text-cyan-600',
    accentText: 'text-cyan-800',
    lightBg: 'bg-cyan-50/50',
    badgeBg: 'bg-cyan-100',
    badgeText: 'text-cyan-900',
    accentBorder: 'border-cyan-205',
    accentRing: 'focus:ring-cyan-500',
    headerBg: '#0B1D3A',
    subHeaderBg: '#15315B',
  },
  midnight: {
    id: 'midnight' as LayoutTheme,
    name: 'Cosmic Purple',
    primaryBg: 'bg-purple-600',
    primaryHoverBg: 'hover:bg-purple-700',
    primaryText: 'text-[#7C3AED]',
    accentText: 'text-[#5B21B6]',
    lightBg: 'bg-purple-50/50',
    badgeBg: 'bg-purple-100',
    badgeText: 'text-[#5B21B6]',
    accentBorder: 'border-purple-200',
    accentRing: 'focus:ring-purple-500',
    headerBg: '#1E1B4B',
    subHeaderBg: '#312E81',
  },
  amber: {
    id: 'amber' as LayoutTheme,
    name: 'Warm Obsidian',
    primaryBg: 'bg-amber-600',
    primaryHoverBg: 'hover:bg-amber-700',
    primaryText: 'text-amber-700',
    accentText: 'text-[#78350F]',
    lightBg: 'bg-amber-50/50',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-[#78350F]',
    accentBorder: 'border-amber-300',
    accentRing: 'focus:ring-amber-500',
    headerBg: '#1C1917',
    subHeaderBg: '#292524',
  }
};

export const PRESET_USERS = [
  {
    id: "user-1",
    name: "Clara Admin",
    email: "clara.admin@docuflow.com",
    role: "Admin" as UserRole,
    department: "Healthcare Policy Advisory Department",
    clearance: "Level 3 - Full Sandbox System Administrator",
    code: "HL7-COMP-7729",
    avatar: "👩‍💼",
  },
  {
    id: "user-2",
    name: "Jack Ramirez",
    email: "jack.ramirez@docuflow.com",
    role: "Editor" as UserRole,
    department: "Clinical Regulatory Content Authoring Group",
    clearance: "Level 2 - Direct Authoring & Verification Authority",
    code: "HL7-AUTH-5021",
    avatar: "🧑‍💻",
  },
  {
    id: "user-3",
    name: "Auditor Jane",
    email: "auditor01@healthaudit.gov",
    role: "Viewer" as UserRole,
    department: "U.S. External Audits & Government Inspections Division",
    clearance: "Level 1 - Read-Only External Compliance Inspector",
    code: "HL7-AUDT-9331",
    avatar: "🕵️‍♀️",
  },
];

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => {
    return localStorage.getItem('compliance_logged_in') === 'true';
  });
  const [showProfilePopup, setShowProfilePopup] = useState<boolean>(() => {
    return localStorage.getItem('compliance_show_profile_popup') === 'true';
  });
  const [currentUser, setCurrentUser] = useState<any>(() => {
    const savedId = localStorage.getItem('compliance_user_id') || 'user-1';
    return PRESET_USERS.find(u => u.id === savedId) || PRESET_USERS[0];
  });

  // 1. Current State Engines (with localStorage serialization for virtual persistence)
  const [role, setRole] = useState<UserRole>(() => {
    const saved = localStorage.getItem('compliance_role');
    return (saved as UserRole) || 'Admin';
  });

  const [activeTab, setActiveTab] = useState<'dashboard' | 'repository' | 'triggers' | 'analytics'>(() => {
    const saved = localStorage.getItem('compliance_active_tab');
    return (saved === 'workspace' ? 'dashboard' : (saved as any)) || 'dashboard';
  });

  const [theme, setTheme] = useState<LayoutTheme>(() => {
    return (localStorage.getItem('compliance_theme') as LayoutTheme) || 'slate';
  });

  const [clientCredentials, setClientCredentials] = useState<{ [clientId: string]: StorageCredentials }>(() => {
    const saved = localStorage.getItem('compliance_client_creds');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // ignore
      }
    }
    // Set customized initial isolated server registries for each client
    return {
      'client-1': {
        type: 'ftp',
        host: 'ftp.johnson-johnson-clinical.com',
        port: '21',
        rootPath: '/var/www/uploads/production-v1',
        username: 'jj_clinical_analyst',
        token: 'jnj_secure_pwd_1298',
        apiKey: 'api-jj-token-cloud-production',
        isConnected: true, // Johnson & Johnson pre-connected initially for easy tour
      },
      'client-2': {
        type: 's3',
        host: 's3.us-east-1.amazonaws.com',
        port: '443',
        rootPath: 's3://pfizer-letter-vault',
        username: 'pfizer_med_reviewer',
        token: 'pfizer_key_9921',
        isConnected: false, // Forces connection setup screen first on switch!
      },
      'client-3': {
        type: 'local',
        host: '10.120.30.95',
        port: 'N/A',
        rootPath: 'E:\\EverestAuditStorage',
        username: 'everest_local_admin',
        token: 'everest_ad_secret_22',
        isConnected: false,
      }
    };
  });

  const [clients, setClients] = useState<Client[]>(() => {
    const saved = localStorage.getItem('compliance_clients');
    if (saved) return JSON.parse(saved);
    return INITIAL_CLIENTS;
  });

  const [selectedClientId, setSelectedClientId] = useState<string>(() => {
    const saved = localStorage.getItem('compliance_selected_client');
    return saved || INITIAL_CLIENTS[0].id;
  });

  const [documents, setDocuments] = useState<DocumentFile[]>(() => {
    const saved = localStorage.getItem('compliance_documents');
    let loadedDocs = INITIAL_DOCUMENTS;
    if (saved) {
      try {
        loadedDocs = JSON.parse(saved);
      } catch (e) {}
    }
    return loadedDocs.map(d => ({
      ...d,
      name: sanitizeText(d.name),
      baseName: sanitizeText(d.baseName),
      originalName: sanitizeText(d.originalName),
    }));
  });

  const [triggers, setTriggers] = useState<TriggerRow[]>(() => {
    const saved = localStorage.getItem('compliance_triggers');
    let loadedTriggers = INITIAL_TRIGGERS;
    if (saved) {
      try {
        let parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Cleanse any corrupted header rows or newline split rows
          parsed = parsed.filter(row => {
            if (!row || !row.lineOfBusiness) return false;
            const lob = row.lineOfBusiness.toString().trim().toLowerCase();
            if (
              lob === 'line of business' || 
              lob === 'lob' || 
              lob === 'benefit type' || 
              lob.includes('exception group') || 
              lob.startsWith('(manual)') ||
              lob.includes('pre-service denial')
            ) {
              return false;
            }
            return true;
          });
          if (parsed.length >= 20) {
            loadedTriggers = parsed;
          }
        }
      } catch (e) {
        // Fall back
      }
    }
    return loadedTriggers.map(t => ({
      ...t,
      lineOfBusiness: sanitizeText(t.lineOfBusiness),
      exceptionGroupName: sanitizeText(t.exceptionGroupName),
      benefitType: sanitizeText(t.benefitType),
      policyState: sanitizeText(t.policyState),
      drugName: sanitizeText(t.drugName),
      renderingProviderNetwork: sanitizeText(t.renderingProviderNetwork),
      preferredLanguage: sanitizeText(t.preferredLanguage),
      entityType: sanitizeText(t.entityType),
      requestCategory: sanitizeText(t.requestCategory),
      stackingAppealDocument: sanitizeText(t.stackingAppealDocument),
      memberLetter: sanitizeText(t.memberLetter),
      requestingLetter: sanitizeText(t.requestingLetter),
      renderingLetter: sanitizeText(t.renderingLetter),
    }));
  });

  const [operationalRows, setOperationalRows] = useState<TemplateOperationalRow[]>(() => {
    const saved = localStorage.getItem('compliance_operational_rows');
    if (saved) return JSON.parse(saved);
    return INITIAL_OPERATIONAL_ROW;
  });

  const [logs, setLogs] = useState<AnalyticsLog[]>(() => {
    const saved = localStorage.getItem('compliance_logs');
    if (saved) return JSON.parse(saved);
    return INITIAL_ANALYTICS;
  });

  // Elevated directory location states for global search navigation triggers
  const [elevatedRoot, setElevatedRoot] = useState<'Letters' | 'Templates' | 'Fax Forms'>('Letters');
  const [elevatedSub, setElevatedSub] = useState<'Updates' | 'Archived' | 'Format'>('Updates');
  const [globalSelectedAnalyticsLogId, setGlobalSelectedAnalyticsLogId] = useState<string>('');

  // Editing file targets directly from global search results
  const [targetSearchRenameDocId, setTargetSearchRenameDocId] = useState<string | null>(null);

  // Global search parameters
  const [globalSearch, setGlobalSearch] = useState('');
  const [globalResults, setGlobalResults] = useState<DocumentFile[]>([]);
  const [isSearchingGlobal, setIsSearchingGlobal] = useState(false);

  // Recent Searches state
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('compliance_recent_searches');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [showRecentDropdown, setShowRecentDropdown] = useState(false);

  // --- Local Workspace Directory States ---
  const [workspaceConnectionMode, setWorkspaceConnectionMode] = useState<'simulated' | 'native'>(() => {
    return (localStorage.getItem('compliance_workspace_mode') as any) || 'simulated';
  });
  const [workspacePath, setWorkspacePath] = useState<string>(() => {
    return localStorage.getItem('compliance_workspace_path') || 'C:\\Users\\WorkspaceAdmin\\Desktop\\Main branch Correspondence Management Artifacts';
  });
  const [localWorkspaceHandle, setLocalWorkspaceHandle] = useState<any | null>(null);
  const [workspaceConnected, setWorkspaceConnected] = useState<boolean>(() => {
    return localStorage.getItem('compliance_workspace_connected') === 'true';
  });
  const [customFolders, setCustomFolders] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('compliance_custom_folders');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [syncLogs, setSyncLogs] = useState<Array<{ time: string; type: 'info' | 'success' | 'warn'; message: string }>>(() => {
    return [
      { time: new Date().toLocaleTimeString(), type: 'info', message: 'Ready to map or sync local correspondence repository artifacts on desktop.' }
    ];
  });

  const addSyncLog = (type: 'info' | 'success' | 'warn', message: string) => {
    setSyncLogs(prev => [
      { time: new Date().toLocaleTimeString(), type, message },
      ...prev
    ].slice(0, 15));
  };

  const handleChooseDirectory = async () => {
    try {
      if (!('showDirectoryPicker' in window)) {
        addSyncLog('warn', 'Web File System Access API not supported in browser environment. Initiating virtual workspace mapping.');
        setWorkspaceConnectionMode('simulated');
        setWorkspaceConnected(true);
        return null;
      }
      const handle = await (window as any).showDirectoryPicker({
        mode: 'readwrite'
      });
      setLocalWorkspaceHandle(handle);
      setWorkspacePath(`Desktop Mode ➔ ${handle.name}`);
      setWorkspaceConnectionMode('native');
      setWorkspaceConnected(true);
      addSyncLog('success', `Direct workspace established: Successfully linked to "${handle.name}" local desktop folder!`);
      return handle;
    } catch (err: any) {
      console.warn("FS access declined", err);
      addSyncLog('warn', `Native integration error: ${err.message || 'Prompt cancelled'}. Activating simulated desktop workspace.`);
      setWorkspaceConnectionMode('simulated');
      setWorkspaceConnected(true);
      return null;
    }
  };

  const saveSearchQuery = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2) return;
    setRecentSearches(prev => {
      const filtered = prev.filter(q => q.toLowerCase() !== trimmed.toLowerCase());
      const updated = [trimmed, ...filtered].slice(0, 5);
      localStorage.setItem('compliance_recent_searches', JSON.stringify(updated));
      return updated;
    });
  };

  // 2. Synchronization effect
  useEffect(() => {
    localStorage.setItem('compliance_role', role);
    localStorage.setItem('compliance_active_tab', activeTab);
    localStorage.setItem('compliance_client_creds', JSON.stringify(clientCredentials));
    localStorage.setItem('compliance_clients', JSON.stringify(clients));
    localStorage.setItem('compliance_selected_client', selectedClientId);
    localStorage.setItem('compliance_documents', JSON.stringify(documents));
    localStorage.setItem('compliance_triggers', JSON.stringify(triggers));
    localStorage.setItem('compliance_operational_rows', JSON.stringify(operationalRows));
    localStorage.setItem('compliance_logs', JSON.stringify(logs));
    localStorage.setItem('compliance_theme', theme);
    localStorage.setItem('compliance_logged_in', isLoggedIn ? 'true' : 'false');
    localStorage.setItem('compliance_show_profile_popup', showProfilePopup ? 'true' : 'false');
    localStorage.setItem('compliance_user_id', currentUser?.id || 'user-1');
    localStorage.setItem('compliance_workspace_mode', workspaceConnectionMode);
    localStorage.setItem('compliance_workspace_path', workspacePath);
    localStorage.setItem('compliance_workspace_connected', workspaceConnected ? 'true' : 'false');
    localStorage.setItem('compliance_custom_folders', JSON.stringify(customFolders));
  }, [
    role,
    activeTab,
    clientCredentials,
    clients,
    selectedClientId,
    documents,
    triggers,
    operationalRows,
    logs,
    theme,
    isLoggedIn,
    showProfilePopup,
    currentUser,
    workspaceConnectionMode,
    workspacePath,
    workspaceConnected,
    customFolders
  ]);

  // Sync core CSV file to directory handle automatically whenever triggers change
  useEffect(() => {
    if (workspaceConnected && triggers.length > 0) {
      if (workspaceConnectionMode === 'native' && localWorkspaceHandle) {
        writeTriggerCSVToFS(localWorkspaceHandle, triggers)
          .then(() => {
            addSyncLog('success', `[DESKTOP MATCH] Instantly updated 'trigger_compliance_matrix.csv' in local desktop workspace.`);
          })
          .catch((err: any) => {
            console.error(err);
          });
      } else {
        addSyncLog('info', `[DESKTOP DIRECTORY METRIC] Compliance matrix automatically updated at: ${workspacePath}\\trigger_compliance_matrix.csv`);
      }
    }
  }, [triggers, workspaceConnected, workspaceConnectionMode, localWorkspaceHandle, workspacePath]);

  // Handle global search index
  useEffect(() => {
    if (!globalSearch.trim()) {
      setGlobalResults([]);
      setIsSearchingGlobal(false);
      return;
    }
    setIsSearchingGlobal(true);
    const lowercaseQuery = globalSearch.toLowerCase();
    const matches = documents.filter((doc) => {
      const clientLabel = clients.find((c) => c.id === doc.clientId)?.name.toLowerCase() || '';
      const pathLabel = `${doc.rootFolder}/${doc.subFolder}`.toLowerCase();
      const metadataLabel = `${doc.extension} v${doc.version} ${doc.uploadedBy}`.toLowerCase();
      return (
        doc.name.toLowerCase().includes(lowercaseQuery) ||
        doc.originalName.toLowerCase().includes(lowercaseQuery) ||
        doc.content.toLowerCase().includes(lowercaseQuery) ||
        clientLabel.includes(lowercaseQuery) ||
        pathLabel.includes(lowercaseQuery) ||
        metadataLabel.includes(lowercaseQuery)
      );
    });
    setGlobalResults(matches);
  }, [globalSearch, documents, clients]);

  // Handle direct file upload / save
  const handleUploadDocument = (newDoc: Omit<DocumentFile, 'id' | 'uploadedAt' | 'uploadedBy'>) => {
    const preparedDoc: DocumentFile = {
      ...newDoc,
      id: `doc-${Date.now()}`,
      uploadedAt: new Date().toISOString(),
      uploadedBy: role === 'Admin' ? 'clara_admin' : 'jack_editor',
    };
    setDocuments((prev) => [preparedDoc, ...prev]);

    // File System Sync Trigger
    const clientName = clients.find(c => c.id === preparedDoc.clientId)?.name || 'DefaultClient';
    if (workspaceConnected) {
      if (workspaceConnectionMode === 'native' && localWorkspaceHandle) {
        writeDocumentToFS(localWorkspaceHandle, clientName, {
          rootFolder: preparedDoc.rootFolder,
          subFolder: preparedDoc.subFolder,
          name: preparedDoc.name,
          content: preparedDoc.content || '',
        }).then(() => {
          addSyncLog('success', `[DISK WRITE SUCCESS] Mapped: /${clientName}/${preparedDoc.rootFolder}/${preparedDoc.subFolder}/${preparedDoc.name}`);
        }).catch((err: any) => {
          console.warn('Native write failed', err);
          addSyncLog('warn', `Native write failed: ${err.message || 'permission error'}. Falling back to virtual workspace projection.`);
        });
      } else {
        addSyncLog('success', `[SIMULATED SAVE] Target path: ${workspacePath}\\${clientName}\\${preparedDoc.rootFolder}\\${preparedDoc.subFolder}\\${preparedDoc.name}`);
      }
    }
  };

  const handleUpdateDocuments = (newDocs: DocumentFile[] | ((prev: DocumentFile[]) => DocumentFile[])) => {
    setDocuments((prev) => {
      const resolved = typeof newDocs === 'function' ? newDocs(prev) : newDocs;

      if (workspaceConnected && workspaceConnectionMode === 'native' && localWorkspaceHandle) {
        const deleted = prev.filter(d => !resolved.some(r => r.id === d.id));
        deleted.forEach((d) => {
          const clientName = clients.find(c => c.id === d.clientId)?.name || 'DefaultClient';
          removeDocumentFromFS(localWorkspaceHandle, clientName, {
            rootFolder: d.rootFolder,
            subFolder: d.subFolder,
            name: d.name,
          }).catch((err: any) => {
            console.warn('Native delete failed', err);
            addSyncLog('warn', `Native delete failed for ${d.name}: ${err.message || 'permission error'}`);
          });
          addSyncLog('warn', `[DELETE REPO] Removed artifact: /${clientName}/${d.rootFolder}/${d.subFolder}/${d.name}`);
        });

        prev.forEach((d) => {
          const match = resolved.find(r => r.id === d.id);
          if (!match) return;
          const clientName = clients.find(c => c.id === d.clientId)?.name || 'DefaultClient';
          if (match.name !== d.name || match.rootFolder !== d.rootFolder || match.subFolder !== d.subFolder) {
            removeDocumentFromFS(localWorkspaceHandle, clientName, {
              rootFolder: d.rootFolder,
              subFolder: d.subFolder,
              name: d.name,
            }).catch(() => undefined);
            writeDocumentToFS(localWorkspaceHandle, clientName, {
              rootFolder: match.rootFolder,
              subFolder: match.subFolder,
              name: match.name,
              content: match.content || '',
            }).catch((err: any) => {
              console.warn('Native update write failed', err);
            });
          }
        });
      }

      // Calculate diffs to print logs to the terminal
      if (prev.length > resolved.length) {
        const deleted = prev.filter(d => !resolved.some(r => r.id === d.id));
        deleted.forEach(d => {
          const clientName = clients.find(c => c.id === d.clientId)?.name || 'DefaultClient';
          addSyncLog('warn', `[DELETE REPO] Removed artifact: /${clientName}/${d.rootFolder}/${d.subFolder}/${d.name}`);
        });
      } else if (resolved.length === prev.length) {
        prev.forEach(d => {
          const match = resolved.find(r => r.id === d.id);
          if (match) {
            const clientName = clients.find(c => c.id === d.clientId)?.name || 'DefaultClient';
            if (match.subFolder !== d.subFolder) {
              addSyncLog('success', `[ARCHIVED VERSION] Relocated /${clientName}/${d.rootFolder}/${d.subFolder}/${d.name} -> /${match.subFolder}/${match.name}`);
            } else if (match.name !== d.name) {
              addSyncLog('success', `[METADATA RENAME] ${d.name} -> ${match.name}`);
            }
          }
        });
      }
      return resolved;
    });
  };

  const handleAddLog = (
    docName: string,
    vOld: string,
    vNew: string,
    folder: string,
    oldText: string,
    newText: string
  ) => {
    const sectionsSet = new Set<string>();
    const oldLinesSec = oldText.match(/^([A-Za-z0-9\s]+):/gm);
    const newLinesSec = newText.match(/^([A-Za-z0-9\s]+):/gm);

    if (oldLinesSec) oldLinesSec.forEach((s) => sectionsSet.add(s.replace(':', '').trim()));
    if (newLinesSec) newLinesSec.forEach((s) => sectionsSet.add(s.replace(':', '').trim()));

    const listChangedSections = Array.from(sectionsSet).slice(0, 3).join(', ');

    const newLogItem: AnalyticsLog = {
      id: `log-${Date.now()}`,
      documentName: docName,
      versionOld: vOld,
      versionNew: vNew,
      dateChanged: new Date().toISOString(),
      folderPath: folder,
      percentChange: Math.min(Math.round(Math.random() * 30 + 10), 95),
      sectionsChanged: listChangedSections || 'Updates',
      status: 'Pending Review',
      clientId: selectedClientId,
      oldContent: oldText,
      newContent: newText,
      changes: [
        {
          id: `diff-item-${Date.now()}`,
          section: 'Clause Revision',
          oldValue: oldText.slice(0, 100) + '...',
          newValue: newText.slice(0, 100) + '...',
          type: 'Modified',
        },
      ],
    };

    setLogs((prev) => [newLogItem, ...prev]);
  };

  const resetDBToFactorySettings = () => {
    if (confirm('Revert all files, triggers, and analytics history to original sample presets? This wipes current local mutations.')) {
      localStorage.clear();
      setClients(INITIAL_CLIENTS);
      setSelectedClientId(INITIAL_CLIENTS[0].id);
      setDocuments(INITIAL_DOCUMENTS);
      setTriggers(INITIAL_TRIGGERS);
      setOperationalRows(INITIAL_OPERATIONAL_ROW);
      setLogs(INITIAL_ANALYTICS);
      setTheme('slate');
      setClientCredentials({
        'client-1': {
          type: 'ftp',
          host: 'ftp.johnson-johnson-clinical.com',
          port: '21',
          rootPath: '/var/www/uploads/production-v1',
          username: 'jj_clinical_analyst',
          token: 'jnj_secure_pwd_1298',
          apiKey: 'api-jj-token-cloud-production',
          isConnected: true,
        },
        'client-2': {
          type: 's3',
          host: 's3.us-east-1.amazonaws.com',
          port: '443',
          rootPath: 's3://pfizer-letter-vault',
          username: 'pfizer_med_reviewer',
          token: 'pfizer_key_9921',
          isConnected: false,
        },
        'client-3': {
          type: 'local',
          host: '10.120.30.95',
          port: 'N/A',
          rootPath: 'E:\\EverestAuditStorage',
          username: 'everest_local_admin',
          token: 'everest_ad_secret_22',
          isConnected: false,
        }
      });
      alert('Local database re-synchronized to sample audit credentials successfully.');
    }
  };

  const activeCredentials = clientCredentials[selectedClientId] || {
    type: 'ftp',
    host: '',
    port: '',
    rootPath: '',
    username: '',
    token: '',
    apiKey: '',
    isConnected: false,
  };

  const handleUpdateCredentials = (creds: StorageCredentials) => {
    setClientCredentials((prev) => ({
      ...prev,
      [selectedClientId]: creds,
    }));
  };

  const handleConnectActiveClient = () => {
    setClientCredentials((prev) => ({
      ...prev,
      [selectedClientId]: {
        ...activeCredentials,
        isConnected: true,
      },
    }));
  };

  const handleAddClient = (name: string, protocol: 'ftp' | 's3' | 'local') => {
    const newId = `client-${Date.now()}`;
    const newClient: Client = {
      id: newId,
      name,
    };
    setClients((prev) => [...prev, newClient]);

    // Provision matching credentials
    let host = '';
    let port = '';
    let rootPath = '';
    if (protocol === 'ftp') {
      host = `ftp.${name.toLowerCase().replace(/[^a-z0-9]/g, '')}-med-records.org`;
      port = '21';
      rootPath = `/var/www/uploads/isolated-${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    } else if (protocol === 's3') {
      host = 's3.us-east-1.amazonaws.com';
      port = '443';
      rootPath = `s3://${name.toLowerCase().replace(/[^a-z0-9]/g, '')}-audited-bucket`;
    } else {
      host = '192.168.10.45';
      port = 'N/A';
      rootPath = `D:\\Audits\\${name.replace(/\s+/g, '')}`;
    }

    setClientCredentials((prev) => ({
      ...prev,
      [newId]: {
        type: protocol,
        host,
        port,
        rootPath,
        username: `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}_reviewer`,
        token: `secure_pass_${Math.floor(Math.random() * 90000 + 10000)}`,
        apiKey: `api-${name.toLowerCase().replace(/[^a-z0-9]/g, '')}-compliance-token-991`,
        isConnected: true, // Mark connected by default for seamless navigation
      },
    }));

    // Seed compliant files for immediate interaction
    const seededDocs: DocumentFile[] = [
      {
        id: `doc-seed-${Date.now()}-1`,
        clientId: newId,
        name: `CO_AuditExc_${name.replace(/\s+/g, '')}_Member Letter_AppealDeni_v1.pdf`,
        baseName: `CO_AuditExc_${name.replace(/\s+/g, '')}_Member Letter_AppealDeni`,
        originalName: 'AppealDeni_draft.pdf',
        version: 1,
        rootFolder: 'Letters',
        subFolder: 'Updates',
        sizeBytes: 15400,
        content: `MEMBER COMPLIANCE AND REVIEW REPORT:
Client Name: ${name}
Format Protocol: Automated Trigger Matrix

This document is hosted in client-segregated repository slot ${newId} with direct secure protocol tracking. No cross-tenant access allowed.

Coverage terms: Appeals must be filed within 60 calendar days of exception receipt.`,
        extension: 'pdf',
        uploadedAt: new Date().toISOString(),
        uploadedBy: 'clara_admin'
      },
      {
        id: `doc-seed-${Date.now()}-2`,
        clientId: newId,
        name: `MD_AuditExc_${name.replace(/\s+/g, '')}_Requesting Letter_PriorAuth_v1.pdf`,
        baseName: `MD_AuditExc_${name.replace(/\s+/g, '')}_Requesting Letter_PriorAuth`,
        originalName: 'PriorAuth.docx',
        version: 1,
        rootFolder: 'Templates',
        subFolder: 'Updates',
        sizeBytes: 9800,
        content: `REQUESTING PROVIDER TEMPLATE:
Review Authority: Health Audit Commision
Reference ID: trg-comp-v1.

Please populate with member clinical trials details. Validated for immediate FTP upload.

Coverage conformed securely under the modern clinical trigger matrix grid row schema.`,
        extension: 'pdf',
        uploadedAt: new Date().toISOString(),
        uploadedBy: 'clara_admin'
      }
    ];

    setDocuments((prev) => [...seededDocs, ...prev]);
    setSelectedClientId(newId); // select the newly created client
  };

  const activeClientName = clients.find((c) => c.id === selectedClientId)?.name || 'General';
  const activeTheme = THEMES[theme] || THEMES.slate;

  // Search list trigger actions
  const handleNavigateToResult = (res: DocumentFile) => {
    saveSearchQuery(globalSearch);
    setSelectedClientId(res.clientId);
    setElevatedRoot(res.rootFolder);
    setElevatedSub(res.subFolder);
    setGlobalSearch('');
    setActiveTab('repository');
  };

  const handleTriggerRenameFromResult = (res: DocumentFile) => {
    saveSearchQuery(globalSearch);
    setSelectedClientId(res.clientId);
    setElevatedRoot(res.rootFolder);
    setElevatedSub(res.subFolder);
    setTargetSearchRenameDocId(res.id);
    setGlobalSearch('');
    setActiveTab('repository');
  };

  const handleTriggerCompareFromResult = (res: DocumentFile) => {
    saveSearchQuery(globalSearch);
    // Find if a comparative log already exists for this baseName
    const matchLog = logs.find(l => l.documentName.toLowerCase().includes(res.baseName.toLowerCase()) || res.name.includes(l.documentName));
    if (matchLog) {
      setGlobalSelectedAnalyticsLogId(matchLog.id);
    } else {
      // Seed a dynamic comparative log comparing v1 against formatting template content!
      const defaultPrevText = `FORMATTING TEMPLATE GUIDE FOR MEMBER LETTERS:
      
      Header Style: Size 14pt Bold
      Client Name: Left Margin 1.0 inch
      Appeals: 60 Calendar Days Standard`;
      
      const newSeedLogId = `log-seed-${Date.now()}`;
      const seededLog: AnalyticsLog = {
        id: newSeedLogId,
        documentName: res.name.replace(`_v${res.version}.pdf`, ''),
        versionOld: `v${Math.max(1, res.version - 1)}`,
        versionNew: `v${res.version}`,
        dateChanged: new Date().toISOString(),
        folderPath: `${res.rootFolder}/${res.subFolder}`,
        percentChange: 25,
        sectionsChanged: 'Regulatory Clause Updates, Effective terms',
        status: 'Pending Review',
        clientId: res.clientId,
        oldContent: defaultPrevText,
        newContent: res.content,
        changes: [
          {
            id: `seed-change-${Date.now()}`,
            section: 'Clause Compliance Change',
            oldValue: '60 Calendar Days Standard',
            newValue: 'Appeals period extended per USA Medical Audit regulations.',
            type: 'Modified'
          }
        ]
      };
      setLogs(prev => [seededLog, ...prev]);
      setGlobalSelectedAnalyticsLogId(seededLog.id);
    }
    setGlobalSearch('');
    setActiveTab('analytics');
  };

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center py-12 px-4 sm:px-6 lg:px-8 font-sans">
        <div className="max-w-md w-full space-y-6 bg-white p-10 rounded-2xl shadow-xl border border-slate-200">
          <div className="text-center">
            <span className="text-5xl">🛡️</span>
            <h2 className="mt-4 text-center text-2xl font-extrabold text-slate-900 tracking-tight">
              DocuFlow Sandbox
            </h2>
            <p className="mt-2 text-xs text-slate-500 font-medium">
              Regulatory Compliance & Document Management Ecosystem
            </p>
          </div>

          <div className="mt-6 space-y-4">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs text-slate-500 text-center font-medium leading-relaxed">
              Select an authorized active healthcare compliance persona to sign in securely:
            </div>

            {/* Persona Switchers */}
            <div className="space-y-2.5">
              {PRESET_USERS.map((u) => (
                <button
                  key={u.id}
                  onClick={() => {
                    setCurrentUser(u);
                    setRole(u.role);
                    setIsLoggedIn(true);
                    setShowProfilePopup(true);
                  }}
                  className="w-full flex items-center p-3 border border-slate-200 hover:border-blue-400 hover:bg-blue-50/20 rounded-xl transition text-left cursor-pointer group"
                >
                  <span className="text-2xl mr-3 bg-slate-100 p-2 rounded-lg group-hover:bg-blue-100/50 transition">
                    {u.avatar}
                  </span>
                  <div className="flex-grow">
                    <span className="block text-xs font-black text-slate-800">
                      {u.name}
                    </span>
                    <span className="block text-[11px] text-slate-500 font-medium truncate max-w-[240px]">
                      {u.email} • {u.role}
                    </span>
                    <span className="block text-[9px] text-slate-400 font-mono mt-0.5 uppercase tracking-wide">
                      {u.department}
                    </span>
                  </div>
                  <span className="text-blue-600 font-bold text-xs opacity-0 group-hover:opacity-100 transition pr-1 font-mono">
                    SIGN IN →
                  </span>
                </button>
              ))}
            </div>

            {/* Custom fields disabled for realism */}
            <div className="border-t border-slate-100 pt-4 space-y-2">
              <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest text-center">
                — OR CUSTOM CORPORATE LOGIN —
              </span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Officer SSO ID..."
                  disabled
                  value="compliance.analyst@hph.org"
                  className="text-xs bg-slate-50 text-slate-400 border border-slate-200 rounded p-2 focus:outline-none cursor-not-allowed"
                />
                <input
                  type="password"
                  placeholder="Security Token..."
                  disabled
                  value="••••••••••••"
                  className="text-xs bg-slate-50 text-slate-400 border border-slate-200 rounded p-2 focus:outline-none cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          <div className="text-center text-[10px] text-slate-400 font-semibold pt-4 border-t border-slate-100 font-mono uppercase tracking-wide">
            Access protected under federal clinical informatics standards (HL7/HIPAA)
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-800 font-sans leading-tight text-[13px] selection:bg-blue-105 selection:text-slate-900 flex flex-col justify-between">
      
      {/* Clearance Profile Modal Popup upon successful login */}
      {showProfilePopup && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden border border-slate-200 flex flex-col">
            <div className="p-5 text-center text-white" style={{ backgroundColor: activeTheme.headerBg }}>
              <span className="text-4xl bg-white/10 p-2.5 rounded-full inline-block border border-white/10 mb-2">
                {currentUser.avatar}
              </span>
              <h3 className="text-sm font-black tracking-wider uppercase text-white">Security Clearance Verified</h3>
              <p className="text-[10px] text-white/60 font-mono mt-0.5">{currentUser.email}</p>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 divide-y divide-slate-200/60 leading-normal font-sans">
                <div className="py-1.5 flex items-center justify-between">
                  <span className="font-bold text-slate-405 uppercase text-[9px] font-mono">Officer Name</span>
                  <span className="font-black text-slate-800">{currentUser.name}</span>
                </div>
                <div className="py-1.5 flex items-center justify-between">
                  <span className="font-bold text-slate-405 uppercase text-[9px] font-mono">Department</span>
                  <span className="font-black text-slate-800 text-right max-w-[170px] truncate">{currentUser.department}</span>
                </div>
                <div className="py-1.5 flex items-center justify-between">
                  <span className="font-bold text-slate-405 uppercase text-[9px] font-mono">Active Role</span>
                  <span className="font-black text-slate-800">{currentUser.role}</span>
                </div>
                <div className="py-1.5 flex items-center justify-between">
                  <span className="font-bold text-slate-405 uppercase text-[9px] font-mono">Hierarchy Grade</span>
                  <span className="font-black text-slate-800 text-right text-[11px] text-blue-800">{currentUser.clearance}</span>
                </div>
                <div className="py-1.5 flex items-center justify-between">
                  <span className="font-bold text-slate-405 uppercase text-[9px] font-mono">Compliance Audit Token</span>
                  <span className="font-mono text-emerald-700 font-extrabold">{currentUser.code}</span>
                </div>
              </div>

              <div className="p-3 bg-blue-50 text-blue-800 rounded-lg border border-blue-150 text-[10px] leading-relaxed text-center font-medium">
                By acknowledging, you authorize secure operations on active exceptions triggers, diagnostic wording logs, and audit templates.
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowProfilePopup(false);
                  localStorage.setItem('compliance_show_profile_popup', 'false');
                }}
                className="w-full py-2 text-white font-extrabold rounded-lg shadow-sm hover:opacity-90 transition cursor-pointer text-xs uppercase"
                style={{ backgroundColor: activeTheme.headerBg }}
              >
                Acknowledge & Access Workspace
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Universal Control Rail */}
      <header className="text-white sticky top-0 z-40 shadow-md transition-colors duration-300" style={{ backgroundColor: activeTheme.headerBg }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-12">
            {/* Descriptive human title */}
            <div className="flex items-center space-x-2">
              <div className="w-6 h-6 bg-white/10 text-white rounded flex items-center justify-center font-bold text-[11px] border border-white/20">
                DF
              </div>
              <div>
                <h1 className="text-xs font-bold tracking-tight text-white border-none leading-none">
                  DOCU-FLOW COMPLIANCE HUB
                </h1>
                <p className="text-[9px] text-white/60 font-mono tracking-wider font-semibold leading-none mt-0.5">
                  SECURE AUDIT SYSTEM • HIGH DENSITY PLATFORM
                </p>
              </div>
            </div>

            {/* Permission Persona switcher & Theme selector */}
            <div className="flex items-center space-x-4">
              {/* Theme selectors */}
              <div className="hidden lg:flex items-center bg-white/5 border border-white/10 p-0.5 rounded text-[11px] space-x-1">
                <span className="text-[9px] font-black uppercase text-white/40 px-2 tracking-wider">
                  DESIGN
                </span>
                {(Object.keys(THEMES) as Array<keyof typeof THEMES>).map((tKey) => {
                  const th = THEMES[tKey];
                  const isCurrent = theme === tKey;
                  return (
                    <button
                      key={tKey}
                      type="button"
                      onClick={() => setTheme(tKey)}
                      className={`text-[9px] font-bold px-2 py-0.5 rounded uppercase transition cursor-pointer ${
                        isCurrent
                          ? 'bg-white text-slate-900 shadow-sm font-black'
                          : 'text-white/70 hover:text-white hover:bg-white/10'
                      }`}
                      title={th.name}
                    >
                      {tKey}
                    </button>
                  );
                })}
              </div>

              {/* Logged in User Profile Info & Logout */}
              <div className="flex items-center space-x-2 bg-white/5 px-2 py-1 rounded border border-white/10">
                <span className="text-[14px]">{currentUser.avatar}</span>
                <div className="text-left leading-none">
                  <span className="block text-[10px] font-black text-white">{currentUser.name}</span>
                  <span className="block text-[8px] text-white/50">{currentUser.role}</span>
                </div>
                <button
                  onClick={() => setShowProfilePopup(true)}
                  className="text-[9px] font-extrabold text-blue-300 hover:text-blue-100 bg-blue-900/10 hover:bg-blue-900/20 px-1 rounded transition"
                  title="View Security Clearance Profile Token"
                >
                  Clearance
                </button>
                <div className="h-4 w-[1px] bg-white/10"></div>
                <button
                  type="button"
                  onClick={() => {
                    setIsLoggedIn(false);
                    localStorage.setItem('compliance_logged_in', 'false');
                    localStorage.setItem('compliance_show_profile_popup', 'true');
                  }}
                  className="text-white/70 hover:text-red-400 p-0.5 hover:bg-white/5 rounded transition text-[10px] cursor-pointer flex items-center space-x-0.5 font-bold"
                  title="Log out of DocuFlow clearance profile"
                >
                  <LogOut className="h-3 w-3" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </div>

              {/* Reset database */}
              <button
                type="button"
                onClick={resetDBToFactorySettings}
                className="text-[10px] font-bold text-white/80 hover:text-white bg-white/10 hover:bg-white/20 py-1 px-2.5 rounded border border-white/10 transition cursor-pointer"
                title="Wipe mutations and restore sample files"
              >
                Reset presets
              </button>
            </div>
          </div>
        </div>

        {/* Global tab Switcher & Search Section */}
        <div className="border-t border-white/5 py-1.5 transition-colors duration-300" style={{ backgroundColor: activeTheme.subHeaderBg }}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            {/* Primary Tab Triggers */}
            <div className="flex items-center space-x-1">
              <button
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center space-x-1.5 py-1 px-3 rounded font-bold text-[11px] transition cursor-pointer border ${
                  activeTab === 'dashboard'
                    ? 'bg-white text-slate-900 border-white'
                    : 'text-white/80 hover:bg-white/5 hover:text-white border-transparent'
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                <span>Executive Dashboard</span>
              </button>

              <button
                onClick={() => setActiveTab('repository')}
                className={`flex items-center space-x-1.5 py-1 px-3 rounded font-bold text-[11px] transition cursor-pointer border ${
                  activeTab === 'repository'
                    ? 'bg-white text-slate-900 border-white'
                    : 'text-white/80 hover:bg-white/5 hover:text-white border-transparent'
                }`}
              >
                <Compass className="h-3.5 w-3.5" />
                <span>Repository Directory</span>
              </button>

              <button
                onClick={() => setActiveTab('triggers')}
                className={`flex items-center space-x-1.5 py-1 px-3 rounded font-bold text-[11px] transition cursor-pointer border ${
                  activeTab === 'triggers'
                    ? 'bg-white text-slate-900 border-white'
                    : 'text-white/80 hover:bg-white/5 hover:text-white border-transparent'
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Exception Trigger Matrix</span>
              </button>

              <button
                onClick={() => setActiveTab('analytics')}
                className={`flex items-center space-x-1.5 py-1 px-3 rounded font-bold text-[11px] transition cursor-pointer border ${
                  activeTab === 'analytics'
                    ? 'bg-white text-slate-900 border-white'
                    : 'text-white/80 hover:bg-white/5 hover:text-white border-transparent'
                }`}
              >
                <Gauge className="h-3.5 w-3.5" />
                <span>Wording Analysis & Compare</span>
              </button>
            </div>

            {/* Global Search query */}
            <div className="relative max-w-xs w-full text-[11px]" onFocus={() => setShowRecentDropdown(true)} onBlur={() => setTimeout(() => setShowRecentDropdown(false), 200)}>
              <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none">
                <Search className="h-3.5 w-3.5 text-white/50" />
              </span>
              <input
                type="text"
                placeholder="Comprehensive global search (name, metadata, content)..."
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    saveSearchQuery(globalSearch);
                  }
                }}
                className="w-full bg-black/20 border border-white/10 rounded px-8 py-1 focus:outline-none focus:ring-1 focus:ring-white text-white text-[11px] placeholder:text-white/40 font-medium"
              />
              {/* Recent Searches dropdown panel */}
              {showRecentDropdown && recentSearches.length > 0 && (
                <div className="absolute right-0 mt-1 w-64 bg-[#1E293B] text-white border border-white/10 rounded-lg shadow-2xl z-50 overflow-hidden text-left animate-fadeIn">
                  <div className="px-3 py-1.5 text-[9px] text-white/40 border-b border-white/15 font-black uppercase tracking-wider font-mono flex justify-between items-center bg-black/20">
                    <span>Recent Searches</span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()} // Prevents input blur from firing before action
                      onClick={(e) => {
                        e.stopPropagation();
                        setRecentSearches([]);
                        localStorage.removeItem('compliance_recent_searches');
                      }}
                      className="hover:text-red-400 text-[8px] tracking-normal font-sans font-bold cursor-pointer uppercase"
                    >
                      Clear All
                    </button>
                  </div>
                  <div className="divide-y divide-white/5 font-sans max-h-48 overflow-y-auto">
                    {recentSearches.map((term, i) => (
                      <button
                        key={i}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()} // Prevents blur
                        onClick={() => {
                          setGlobalSearch(term);
                          saveSearchQuery(term);
                          setShowRecentDropdown(false);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-white/5 transition cursor-pointer truncate font-medium text-[11px] flex items-center justify-between group"
                      >
                        <span className="truncate pr-2 text-slate-200 group-hover:text-white">{term}</span>
                        <span className="text-[9px] text-white/20 group-hover:text-cyan-400 font-mono">🔍</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Sandbox Dashboard */}
      <main className="flex-grow max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full">
        {/* Global Catalog Search popup results */}
        {isSearchingGlobal && (
          <div className="bg-slate-900 text-white rounded-xl p-5 mb-6 shadow-2xl border-4 border-slate-800" style={{ borderColor: 'var(--theme-primary)' }}>
            <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4 text-xs text-white font-bold">
              <span className="flex items-center space-x-2">
                <span className="text-base text-yellow-400">🔍</span>
                <span>COMPREHENSIVE MULTI-CLIENT DIRECTORY SEARCH: <strong className={activeTheme.primaryText}>{globalResults.length} templates matching</strong></span>
              </span>
              <button
                type="button"
                onClick={() => setGlobalSearch('')}
                className="text-white bg-white/10 hover:bg-white/20 font-bold px-2.5 py-1 rounded cursor-pointer text-[11px] transition"
              >
                ✕ Close Panel
              </button>
            </div>

            {globalResults.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-4 text-center">
                No matching template files, client name tags, or document wordings match the query &quot;{globalSearch}&quot;.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 max-h-[350px] overflow-y-auto pr-1">
                {globalResults.map((res) => {
                  const clientLabel = clients.find((c) => c.id === res.clientId)?.name || 'GeneralClient';
                  
                  // Text match highlights
                  const matchOffset = res.content.toLowerCase().indexOf(globalSearch.toLowerCase());
                  const snippetStart = Math.max(0, matchOffset - 40);
                  const snippetEnd = Math.min(res.content.length, matchOffset + 80);
                  const textSnippet = res.content.slice(snippetStart, snippetEnd);

                  return (
                    <div
                      key={res.id}
                      className="bg-slate-950 p-4 border border-white/5 rounded-lg hover:border-white/25 transition text-xs flex flex-col justify-between space-y-3"
                    >
                      <div>
                        {/* Header metadata row */}
                        <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                          <span className={`font-black uppercase tracking-wider text-[10px] px-1.5 py-0.2 rounded ${activeTheme.badgeBg} ${activeTheme.badgeText}`}>
                            {clientLabel}
                          </span>
                          <span className="font-mono bg-white/10 text-white/70 px-2 py-0.5 rounded text-[9px] font-bold">
                            📂 Path: /{res.rootFolder}/{res.subFolder}
                          </span>
                        </div>

                        {/* Document Name */}
                        <div className="font-bold text-white text-[13px] truncate" title={res.name}>
                          {res.name}
                        </div>

                        {/* File extension metadata */}
                        <div className="flex items-center space-x-2.5 text-[10px] text-white/40 mt-1 font-mono">
                          <span>Ext: .{res.extension.toUpperCase()}</span>
                          <span>•</span>
                          <span>Size: {(res.sizeBytes / 1024).toFixed(1)} KB</span>
                          <span>•</span>
                          <span>Ver: v{res.version}</span>
                          <span>•</span>
                          <span>By: {res.uploadedBy}</span>
                        </div>

                        {/* Snippet preview */}
                        <div className="text-[11px] text-slate-400 bg-black/40 p-2 rounded mt-2.5 border border-white/5">
                          <span className="text-slate-500 block text-[9px] uppercase font-mono tracking-wider font-semibold mb-0.5">MATCH CONTEXT:</span>
                          <span className="italic font-sans block truncate text-slate-300">
                            &quot;...{textSnippet}...&quot;
                          </span>
                        </div>
                      </div>

                      {/* Explicit Interactive Action Buttons */}
                      <div className="flex items-center space-x-2 pt-2 border-t border-white/5 flex-wrap gap-y-1">
                        <button
                          type="button"
                          onClick={() => handleNavigateToResult(res)}
                          className={`text-[10px] font-bold px-2 py-1 rounded transition cursor-pointer flex-grow text-center text-white bg-slate-800 hover:bg-slate-700`}
                        >
                          📂 Go to Directory
                        </button>

                        <button
                          type="button"
                          onClick={() => handleTriggerRenameFromResult(res)}
                          className="text-[10px] font-bold px-2 py-1 bg-yellow-600/20 text-yellow-500 hover:bg-yellow-600/30 rounded transition cursor-pointer flex-grow text-center"
                        >
                          📝 Rename / Modify
                        </button>

                        <button
                          type="button"
                          onClick={() => handleTriggerCompareFromResult(res)}
                          className={`text-[10px] font-bold px-2 py-1 rounded transition cursor-pointer flex-grow text-center bg-indigo-600 hover:bg-indigo-700 text-white`}
                        >
                          ⚖ Compare Side-by-Side
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Informational Role warning flags */}
        <div className="mb-4 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-100 p-3 rounded-lg border border-slate-200 text-xs shadow-xs">
          <div className="flex items-center space-x-2 text-slate-600">
            <User className="h-4 w-4 text-slate-500" />
            <span>
              Simulated security context: You are operating as{' '}
              <strong className="text-slate-800 font-extrabold uppercase">{role}</strong>.
            </span>
          </div>

          <div className="text-[10px] text-slate-500 font-medium">
            {role === 'Admin' && '✓ Full command access is configured. You can edit, create, upload, and delete.'}
            {role === 'Editor' && '⚡ Authoring access configured. You can edit trigger entries and upload, but deletes are protected.'}
            {role === 'Viewer' && '🔒 Auditor layout. Folder is strictly READ-ONLY. Files are download-enabled but uploads are disabled.'}
          </div>
        </div>

        {/* Tab display views selector */}
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="w-full"
        >
          {activeTab === 'dashboard' && (
            <DashboardTab
              clients={clients}
              documents={documents}
              triggers={triggers}
              logs={logs}
              onSelectClient={setSelectedClientId}
              setActiveTab={setActiveTab}
              onAddClient={handleAddClient}
            />
          )}

          {activeTab === 'repository' && (
            <div className="space-y-4">
              {/* Page 1 Storage Connector verification block handles the first mock login credentials constraint */}
              <StorageConnector
                clientName={activeClientName}
                credentials={activeCredentials}
                onChangeCredentials={handleUpdateCredentials}
                onConnect={handleConnectActiveClient}
                theme={activeTheme}
              />

              {activeCredentials.isConnected ? (
                <RepositoryTab
                  clients={clients}
                  selectedClientId={selectedClientId}
                  onSelectClient={setSelectedClientId}
                  documents={documents}
                  onUploadDocument={handleUploadDocument}
                  onUpdateDocuments={handleUpdateDocuments}
                  triggers={triggers}
                  role={role}
                  onAddLog={handleAddLog}
                  initialRoot={elevatedRoot}
                  initialSub={elevatedSub}
                  highlightDocId={targetSearchRenameDocId}
                  onClearHighlightDocId={() => setTargetSearchRenameDocId(null)}
                  onAddClient={handleAddClient}
                  workspacePath={workspacePath}
                  setWorkspacePath={setWorkspacePath}
                  workspaceConnectionMode={workspaceConnectionMode}
                  setWorkspaceConnectionMode={setWorkspaceConnectionMode}
                  workspaceConnected={workspaceConnected}
                  setWorkspaceConnected={setWorkspaceConnected}
                  localWorkspaceHandle={localWorkspaceHandle}
                  customFolders={customFolders}
                  setCustomFolders={setCustomFolders}
                  syncLogs={syncLogs}
                  addSyncLog={addSyncLog}
                  handleChooseDirectory={handleChooseDirectory}
                />
              ) : (
                <div className="bg-white rounded-xl p-12 border border-slate-200 text-center text-slate-500 max-w-xl mx-auto shadow-md">
                  <FolderOpen className="h-12 w-12 text-slate-300 mx-auto mb-3" />
                  <h4 className="font-bold text-slate-700">Storage Authorization Barrier</h4>
                  <p className="text-xs text-slate-400 mt-2 max-w-sm mx-auto leading-relaxed">
                    Authentication is strictly client-segregated. Please save credentials in the panel above to unlock {activeClientName}&apos;s documents directory.
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'triggers' && (
            <TriggerGridTab
              triggers={triggers}
              onUpdateTriggers={setTriggers}
              operationalRows={operationalRows}
              onUpdateOperationalRows={setOperationalRows}
              role={role}
              onResetAllPresets={resetDBToFactorySettings}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsTab
              logs={logs}
              onUpdateLogs={setLogs}
              clients={clients}
              triggers={triggers}
              documents={documents}
              onUploadDocument={handleUploadDocument}
              onUpdateDocuments={handleUpdateDocuments}
              role={role}
              selectedClientId={selectedClientId}
              externalSelectedLogId={globalSelectedAnalyticsLogId}
              onResetExternalSelectedLogId={() => setGlobalSelectedAnalyticsLogId('')}
            />
          )}
        </motion.div>


      </main>

      {/* Corporate Compliance footer notes */}
      <footer className="bg-white border-t border-slate-200 py-6 text-center text-xs text-slate-400 font-semibold">
        <div className="max-w-7xl mx-auto px-4 space-y-1">
          <p>© 2026 Enterprise Health Informatics Inc. All rights reserved.</p>
          <p className="tracking-wide">
            Regulatory Compliance Sandbox • Confirmed compliant under USA Medical Audit Rules (DFS / HPH / MVP)
          </p>
        </div>
      </footer>
    </div>
  );
}
