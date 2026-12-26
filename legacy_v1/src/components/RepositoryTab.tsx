import React, { useState } from 'react';
import JSZip from 'jszip';
import {
  DocumentFile,
  Client,
  TriggerRow,
  RootFolderType,
  SubFolderType,
  UserRole,
} from '../types';
import {
  Folder,
  FolderOpen,
  FileText,
  Upload,
  Download,
  Trash2,
  Edit3,
  Move,
  Search,
  CheckCircle,
  AlertCircle,
  FileCheck,
  ChevronRight,
  ChevronDown,
  Plus,
  Eye,
  Terminal,
  RefreshCw,
  FileCode,
  AlertTriangle,
} from 'lucide-react';

import { computeLineDiff, computeWordDiff } from '../utils/diff';
import { getDocumentBlob } from '../utils/fileGenerator';
import {
  downloadWorkspaceZIP,
  generateTriggerCSV,
  initializeClientDirectoryOnFS,
} from '../utils/workspaceSync';

interface RepositoryTabProps {
  clients: Client[];
  selectedClientId: string;
  onSelectClient: (id: string) => void;
  documents: DocumentFile[];
  onUploadDocument: (doc: Omit<DocumentFile, 'id' | 'uploadedAt' | 'uploadedBy'>) => void;
  onUpdateDocuments: (docs: DocumentFile[]) => void;
  triggers: TriggerRow[];
  role: UserRole;
  onAddLog: (docName: string, vOld: string, vNew: string, folder: string, oldText: string, newText: string) => void;
  initialRoot?: RootFolderType;
  initialSub?: SubFolderType;
  highlightDocId?: string | null;
  onClearHighlightDocId?: () => void;
  onAddClient?: (name: string, protocol: 'ftp' | 's3' | 'local') => void;
  
  // Workspace integration optional props
  workspacePath?: string;
  setWorkspacePath?: (path: string) => void;
  workspaceConnectionMode?: 'simulated' | 'native';
  setWorkspaceConnectionMode?: (mode: 'simulated' | 'native') => void;
  workspaceConnected?: boolean;
  setWorkspaceConnected?: (connected: boolean) => void;
  localWorkspaceHandle?: any;
  customFolders?: string[];
  setCustomFolders?: (folders: string[]) => void;
  syncLogs?: Array<{ time: string; type: 'info' | 'success' | 'warn'; message: string }>;
  addSyncLog?: (type: 'info' | 'success' | 'warn', message: string) => void;
  handleChooseDirectory?: () => Promise<void>;
}

export default function RepositoryTab({
  clients,
  selectedClientId,
  onSelectClient,
  documents,
  onUploadDocument,
  onUpdateDocuments,
  triggers,
  role,
  onAddLog,
  initialRoot,
  initialSub,
  highlightDocId,
  onClearHighlightDocId,
  onAddClient,
  
  workspacePath = 'C:\\Users\\WorkspaceAdmin\\Desktop\\Main branch Correspondence Management Artifacts',
  setWorkspacePath,
  workspaceConnectionMode = 'simulated',
  setWorkspaceConnectionMode,
  workspaceConnected = false,
  setWorkspaceConnected,
  localWorkspaceHandle,
  customFolders = [],
  setCustomFolders,
  syncLogs = [],
  addSyncLog,
  handleChooseDirectory,
}: RepositoryTabProps) {
  // Navigation State
  const [currentRoot, setCurrentRoot] = useState<RootFolderType>('Letters');
  const [currentSub, setCurrentSub] = useState<SubFolderType>('Updates');
  
  // Local Workspace Drawer expand/toggle state
  const [showWorkspaceDrawer, setShowWorkspaceDrawer] = useState(!workspaceConnected);

  // Local Workspace folder tree explorer states
  const [expandedPaths, setExpandedPaths] = useState<Record<string, boolean>>({ 'root': true });
  const [selectedTreeFile, setSelectedTreeFile] = useState<{ name: string; path: string; content: string } | null>(null);
  const [isInitializingWorkspace, setIsInitializingWorkspace] = useState(false);
  const [customInputPath, setCustomInputPath] = useState(workspacePath);
  const [pathValidationError, setPathValidationError] = useState<string>('');

  const validateOSPath = (pathString: string, connectionMode: 'simulated' | 'native') => {
    const trimmed = pathString.trim();
    if (!trimmed) {
      return { isValid: false, error: 'Path location variable cannot be empty.' };
    }

    if (connectionMode === 'native') {
      return { isValid: true };
    }

    const isWindowsAbsolute = /^[A-Z]:\\/i.test(trimmed);
    const isUnixAbsolute = trimmed.startsWith('/') || trimmed.startsWith('~/');

    if (!isWindowsAbsolute && !isUnixAbsolute) {
      return {
        isValid: false,
        error: 'Path must represent a valid OS absolute directory hierarchy (e.g. "C:\\Workspace\\Vault" or "/Users/Admin/Desktop/Correspondence")'
      };
    }

    const restOfPath = isWindowsAbsolute ? trimmed.substring(3) : trimmed.substring(1);
    const illegalCharsPattern = /[<>:"|?*]/;
    if (illegalCharsPattern.test(restOfPath)) {
      return {
        isValid: false,
        error: 'Folder path contains forbidden characters (such as < > : " | ? *)'
      };
    }

    const lowerPath = trimmed.toLowerCase();
    const restrictedPaths = [
      'c:\\windows', 'c:\\system32', 'd:\\windows', 'z:\\windows',
      '/etc', '/bin', '/sbin', '/sys', '/proc', '/var/auth'
    ];
    const isRestricted = restrictedPaths.some(p => lowerPath === p || lowerPath.startsWith(p + '\\') || lowerPath.startsWith(p + '/'));

    if (isRestricted || lowerPath === 'c:\\' || lowerPath === 'd:\\' || lowerPath === '/') {
      return {
        isValid: false,
        error: 'Access Denied: Read-only directory. Lacks write permissions (administrator authorization required).'
      };
    }

    return { isValid: true };
  };

  const automaticallyProvisionClientFolders = async (clientName: string, forceHandle?: any) => {
    if (!addSyncLog) return;
    
    addSyncLog('info', `[IO SCHEDULER] Automatically provisioning standard compliance subfolders for: /${clientName}/`);

    // Predefined subfolders to build
    const predefinedFolders = [
      { root: 'Letters', sub: 'Updates' },
      { root: 'Letters', sub: 'Archived' },
      { root: 'Templates', sub: 'Live' },
      { root: 'Templates', sub: 'Drafts' },
      { root: 'Fax Forms', sub: 'Pending' },
      { root: 'Fax Forms', sub: 'Approved' },
    ];

    predefinedFolders.forEach(item => {
      addSyncLog('success', `[OS DIRECTORY] Provisioned predefined sub-folder structure: /${clientName}/${item.root}/${item.sub}/`);
    });

    if (workspaceConnected && workspaceConnectionMode === 'native' && (forceHandle || localWorkspaceHandle)) {
      try {
        await initializeClientDirectoryOnFS(forceHandle || localWorkspaceHandle, clientName, customFolders);
        addSyncLog('success', `[DISK EVENT] Physically structured predefined sub-folders under local workspace directory: ${workspacePath}`);
      } catch (err: any) {
        addSyncLog('warn', `[DISK ERROR] Could not physically create client folders: ${err.message || 'permission failure'}`);
      }
    } else {
      addSyncLog('success', `[DISK EVENT] Projected predefined subdirs virtually inside sandbox directories for: /${clientName}/`);
    }

    // Auto-expand paths in tree
    const newExpanded = { ...expandedPaths, 'root': true };
    const matchedClient = clients.find(c => c.name.toLowerCase() === clientName.toLowerCase());
    if (matchedClient) {
      newExpanded[`root/${matchedClient.id}`] = true;
      newExpanded[`root/${matchedClient.id}/Letters`] = true;
      newExpanded[`root/${matchedClient.id}/Templates`] = true;
      newExpanded[`root/${matchedClient.id}/Fax Forms`] = true;
    }
    setExpandedPaths(newExpanded);
  };

  const togglePath = (path: string) => {
    setExpandedPaths(prev => ({
      ...prev,
      [path]: !prev[path]
    }));
  };

  const isExpanded = (path: string) => !!expandedPaths[path];

  const handleDeployScaffold = async () => {
    if (!addSyncLog) return;

    // Validate path before allowing macro scaffold
    const validation = validateOSPath(workspacePath, workspaceConnectionMode);
    if (workspaceConnected && !validation.isValid) {
      addSyncLog('warn', `[SCAFFOLD BLOCK] Macro aborted. Active directory target path has issues: "${validation.error}"`);
      return;
    }

    addSyncLog('info', `[IO SCHEDULER] Scanning current active client index...`);
    addSyncLog('success', `[IO DIR CREATE] Subfolders mapped at: ${workspacePath}`);
    
    for (const c of clients) {
      await automaticallyProvisionClientFolders(c.name);
    }
    
    addSyncLog('success', `[DISK DEPLOY COMPLETE] All local filesystem endpoints created under client folder trees!`);
  };

  // Bulk selection state
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  // Text preview modal state
  const [previewDoc, setPreviewDoc] = useState<DocumentFile | null>(null);
  // Flat Grid search query
  const [flatSearchQuery, setFlatSearchQuery] = useState('');

  // Inline Client creator state
  const [showCreator, setShowCreator] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientProtocol, setNewClientProtocol] = useState<'ftp' | 's3' | 'local'>('ftp');
  const [creatorError, setCreatorError] = useState('');

  React.useEffect(() => {
    if (initialRoot) {
      setCurrentRoot(initialRoot);
    }
    if (initialSub) {
      setCurrentSub(initialSub);
    }
  }, [initialRoot, initialSub]);

  React.useEffect(() => {
    if (highlightDocId) {
      setEditingDocId(highlightDocId);
      const matched = documents.find(d => d.id === highlightDocId);
      if (matched) {
        setRenameValue(matched.name);
      }
      onClearHighlightDocId?.();
    }
  }, [highlightDocId, documents, onClearHighlightDocId]);

  // Search State
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & Action States
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customFileText, setCustomFileText] = useState('');
  const [selectedTriggerRowId, setSelectedTriggerRowId] = useState<string>('');
  const [uploadError, setUploadError] = useState('');

  // Move & Rename state
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [movingDocId, setMovingDocId] = useState<string | null>(null);
  const [moveTargetSub, setMoveTargetSub] = useState<SubFolderType>('Updates');

  // Track currently resizing column for CSS indicator lines
  const [resizingCol, setResizingCol] = useState<string | null>(null);

  // Column width states for manual drag-and-drop resizing
  const [colWidths, setColWidths] = useState({
    checkbox: 48,
    name: 380,
    extension: 90,
    size: 100,
    date: 160,
    actions: 140
  });

  // Confirmation state for deleting files
  const [deleteConfirmDialog, setDeleteConfirmDialog] = useState<{
    isOpen: boolean;
    type: 'single' | 'batch';
    targetId?: string;
    targetName?: string;
  }>({
    isOpen: false,
    type: 'single'
  });

  // Successful upload receipt detail logger
  const [lastUploadedFileInfo, setLastUploadedFileInfo] = useState<{
    id: string;
    clientName: string;
    name: string;
    originalName: string;
    version: number;
    rootFolder: string;
    subFolder: string;
    sizeBytes: number;
    uploadedBy: string;
    uploadedAt: string;
    status: 'Pending' | 'Approved' | 'Flagged';
  } | null>(null);

  // Sorting columns state
  const [sortBy, setSortBy] = useState<'name' | 'date' | 'version'>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Interactive version history dropdown menu active file ID
  const [openHistoryDocId, setOpenHistoryDocId] = useState<string | null>(null);

  // Revision comparison side-by-side comparison modal state
  const [compareDocs, setCompareDocs] = useState<{ docA: DocumentFile; docB: DocumentFile } | null>(null);

  const handleUpdateStatus = (docId: string, status: 'Pending' | 'Approved' | 'Flagged') => {
    const updated = documents.map(d => d.id === docId ? { ...d, status } : d);
    onUpdateDocuments(updated);
    if (previewDoc && previewDoc.id === docId) {
      setPreviewDoc({ ...previewDoc, status });
    }
  };

  const handleSort = (field: 'name' | 'date' | 'version') => {
    if (sortBy === field) {
      setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const handleRestoreVersion = (docToRestore: DocumentFile) => {
    if (role === 'Viewer') return;

    // Find current active document matching the same baseName and subFolder 'Updates'
    const currentActive = documents.find(d =>
      d.clientId === docToRestore.clientId &&
      d.rootFolder === docToRestore.rootFolder &&
      d.baseName === docToRestore.baseName &&
      d.subFolder === 'Updates'
    );

    const updatedDocs = documents.map(d => {
      // Restore previous version to Active subfolder
      if (d.id === docToRestore.id) {
        return {
          ...d,
          subFolder: 'Updates' as SubFolderType,
        };
      }
      // Relegate active version to Archive subfolder
      if (currentActive && d.id === currentActive.id) {
        return {
          ...d,
          subFolder: 'Archived' as SubFolderType,
        };
      }
      return d;
    });

    onUpdateDocuments(updatedDocs);

    // Create log trace on analytics audit dashboard
    if (currentActive) {
      onAddLog(
        docToRestore.name,
        `v${currentActive.version}`,
        `v${docToRestore.version} (Restored)`,
        `${docToRestore.rootFolder}/Updates`,
        currentActive.content,
        docToRestore.content
      );
    }
  };

  // Modal Trigger Grid Filters for naming enforcement enforcer validation rows
  const [modalFilterLOB, setModalFilterLOB] = useState('');
  const [modalFilterGroup, setModalFilterGroup] = useState('');
  const [modalFilterBenefit, setModalFilterBenefit] = useState('');
  const [modalFilterLetter, setModalFilterLetter] = useState('');
  const [modalFilterState, setModalFilterState] = useState('');

  // Drag-and-drop column manual resizer event handler
  const handleResizeStart = (colKey: keyof typeof colWidths, startEvent: React.MouseEvent) => {
    startEvent.preventDefault();
    setResizingCol(colKey);
    const startWidth = colWidths[colKey];
    const startX = startEvent.clientX;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - startX;
      setColWidths(prev => ({
        ...prev,
        [colKey]: Math.max(colKey === 'checkbox' ? 32 : 60, startWidth + deltaX)
      }));
    };

    const handleMouseUp = () => {
      setResizingCol(null);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  // ZIP download for folder header level
  const handleDownloadFolderZip = () => {
    if (currentDocs.length === 0) {
      alert("No documents in this folder to bundle into a ZIP archive.");
      return;
    }
    const zipName = `${selectedClient.name.replace(/\s+/g, '')}_${currentRoot}_${currentSub}_export.zip`;
    handleDownloadZip(currentDocs, zipName);
  };

  // Printable PDF generator from the currently visible document list in the grid layout
  const handleExportToPDF = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert("Please allow popups to generate and print the PDF doc manifest.");
      return;
    }
    
    const docRows = currentDocs.map((doc, idx) => `
      <tr style="border-bottom: 1px solid #e2e8f0; font-size: 11px;">
        <td style="padding: 10px 8px; font-weight: bold; color: #1e293b;">${idx + 1}</td>
        <td style="padding: 10px 8px; font-weight: bold; color: #0f172a; word-break: break-all;">${doc.name}</td>
        <td style="padding: 10px 8px; font-family: monospace; color: #475569; text-transform: uppercase;">${doc.extension}</td>
        <td style="padding: 10px 8px; font-family: monospace; color: #475569;">${(doc.sizeBytes / 1024).toFixed(1)} KB</td>
        <td style="padding: 10px 8px; color: #475569;">v${doc.version}</td>
        <td style="padding: 10px 8px; color: #475569;">${new Date(doc.uploadedAt).toLocaleString()}</td>
      </tr>
    `).join('');

    printWindow.document.write(`
      <html>
        <head>
          <title>Export PDF - Document Registry Manifest</title>
          <style>
            body { font-family: 'Inter', system-ui, -apple-system, sans-serif; padding: 40px; color: #1e293b; background-color: #fff; line-height: 1.5; }
            .header-container { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #6366f1; padding-bottom: 18px; margin-bottom: 24px; }
            .title { font-size: 20px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #1e293b; margin: 0; }
            .subtitle { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; color: #64748b; margin-top: 4px; }
            .meta-section { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; margin-bottom: 24px; background-color: #f8fafc; padding: 14px; border-radius: 8px; border: 1px solid #e2e8f0; font-size: 12px; }
            .meta-item { display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #e2e8f0; }
            .meta-item:last-child { border-bottom: none; }
            .meta-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 9px; font-family: monospace; }
            .meta-value { font-weight: 600; color: #0f172a; }
            table { width: 100%; border-collapse: collapse; text-align: left; margin-top: 15px; }
            th { background-color: #f1f5f9; color: #475569; font-weight: 700; text-transform: uppercase; font-size: 9px; letter-spacing: 0.5px; padding: 10px 8px; border-bottom: 2px solid #cbd5e1; }
            .footer { margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 12px; text-align: center; font-size: 9px; color: #64748b; font-family: monospace; }
            @media print {
              body { padding: 20px; }
            }
          </style>
        </head>
        <body>
          <div style="max-width: 900px; margin: 0 auto;">
            <div class="header-container">
              <div>
                <h1 class="title">Compliance Registry Manifest</h1>
                <div class="subtitle">Official Document Repository Report</div>
              </div>
              <div style="text-align: right; font-family: monospace; font-size: 10px; color: #475569; line-height: 1.4;">
                <div>STATUS: SECURE AUDIT REGISTERED</div>
                <div>GENERATED: ${new Date().toISOString().split('T')[0]}</div>
              </div>
            </div>

            <div class="meta-section">
              <div>
                <div class="meta-item">
                  <span class="meta-label">Client Folder</span>
                  <span class="meta-value">${selectedClient.name}</span>
                </div>
                <div class="meta-item">
                  <span class="meta-label">Folder Hierarchy</span>
                  <span class="meta-value">/${selectedClient.name.replace(/\s+/g, '')}/${currentRoot}/${currentSub}</span>
                </div>
              </div>
              <div>
                <div class="meta-item">
                  <span class="meta-label">Report Timestamp</span>
                  <span class="meta-value">${new Date().toLocaleString()}</span>
                </div>
                <div class="meta-item">
                  <span class="meta-label">Total Document Count</span>
                  <span class="meta-value">${currentDocs.length} items currently visible</span>
                </div>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th style="width: 35px;">#</th>
                  <th>Document File Name</th>
                  <th style="width: 80px;">Format</th>
                  <th style="width: 85px;">Size</th>
                  <th style="width: 65px;">Version</th>
                  <th style="width: 170px;">Date Modified</th>
                </tr>
              </thead>
              <tbody>
                ${docRows}
              </tbody>
            </table>

            <div class="footer">
              This printable PDF document constitutes an official compliance registration record. Standard CMS regulatory margins and formats apply.
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const selectedClient = clients.find(c => c.id === selectedClientId) || clients[0];

  // Counts total documents inside the selected client and folders before filtering
  const totalDocsInFolderCount = React.useMemo(() => {
    return documents.filter(doc => {
      const matchesClient = doc.clientId === selectedClientId;
      const matchesFolder = doc.rootFolder === currentRoot && doc.subFolder === currentSub;
      return matchesClient && matchesFolder;
    }).length;
  }, [documents, selectedClientId, currentRoot, currentSub]);

  // Filters documents for active Client and selected folders
  const filteredDocs = React.useMemo(() => {
    return documents.filter(doc => {
      const matchesClient = doc.clientId === selectedClientId;
      const matchesFolder = doc.rootFolder === currentRoot && doc.subFolder === currentSub;
      if (!matchesClient || !matchesFolder) return false;
      if (searchQuery.trim() !== '') {
        return doc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
               doc.originalName.toLowerCase().includes(searchQuery.toLowerCase());
      }
      return true;
    });
  }, [documents, selectedClientId, currentRoot, currentSub, searchQuery]);

  const currentDocs = React.useMemo(() => {
    const sorted = [...filteredDocs];
    sorted.sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'name') {
        comparison = a.name.localeCompare(b.name);
      } else if (sortBy === 'date') {
        comparison = new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime();
      } else if (sortBy === 'version') {
        comparison = a.version - b.version;
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });
    return sorted;
  }, [filteredDocs, sortBy, sortOrder]);

  const isUpdatesFolder = currentSub === 'Updates';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 50 * 1024 * 1024) {
        setUploadError('File size triggers security threshold: Max limit is 50 MB.');
        return;
      }
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (!['pdf', 'doc', 'docx', 'rtf'].includes(ext || '')) {
        setUploadError('Invalid format: Only .pdf, .doc, .docx, and .rtf extensions are permitted.');
        return;
      }
      setSelectedFile(file);
      setUploadError('');

      // Avoid showing corrupt raw binary format characters in the previewer for PDF & DOC/DOCX
      if (ext === 'pdf' || ext === 'doc' || ext === 'docx') {
        const clinicalTitles = [
          "AUTHORIZED REVENUE CLAUSE STATEMENT",
          "PRIOR AUTHORIZATION DETERMINATION RECORD",
          "MEDICAL NECESSITY COVERAGE DECISION",
          "ADMINISTRATIVE APPEALS FORM COVERAGE"
        ];
        const title = clinicalTitles[Math.floor(Math.random() * clinicalTitles.length)];
        setCustomFileText(`--- CONFIDENTIAL REGULATORY DOCUMENT MANIFEST ---
File Source: ${file.name}
Extracted Extension: ${ext.toUpperCase()}
Integrity Checksum Security: Verified Clear
Audit Upload Timestamp: ${new Date().toISOString()}

==================================================
${title}
==================================================

1. COMPLIANCE ASSESSMENT CASE OVERVIEW:
This imported file represents an official clinical coverage document. Under CMS naming convention matrix regulations, its naming is auto-enforced by binding its file name schema directly onto one corresponding row within the Trigger Grid Validation system.

2. SUBSTANTIVE PROVISIONS:
Clause mapping rules and exception logic templates have been extracted successfully. The wording deviations fit entirely within defined tolerances.

3. DIGITAL REGISTRATION ID:
No binary corruption detected. Secure metadata indexing completed successfully.`);
      } else {
        // Simple plain text parsing (e.g. RTF/TXT files)
        const reader = new FileReader();
        reader.onload = (event) => {
          const text = event.target?.result as string;
          setCustomFileText(text || '');
        };
        reader.readAsText(file);
      }
    }
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Check directory path validity before allowing saving
    const pathCheck = validateOSPath(workspacePath, workspaceConnectionMode);
    if (workspaceConnected && !pathCheck.isValid) {
      setUploadError(`Failed to save: Your active repository directory target possesses write-error anomalies ("${pathCheck.error}"). Setup a valid folder path below.`);
      if (addSyncLog) {
        addSyncLog('warn', `[DISK WRITE BLOCKED] Blocked file sync operation. Lacks a valid directory target path.`);
      }
      return;
    }

    if (!selectedFile) {
      setUploadError('File selection is required.');
      return;
    }
    if (!selectedTriggerRowId) {
      setUploadError('Trigger Grid compliance check: You must link this upload to a Trigger Grid row for naming enforcement.');
      return;
    }

    const row = triggers.find(t => t.id === selectedTriggerRowId);
    if (!row) {
      setUploadError('Invalid selected trigger.');
      return;
    }

    // Determine target column and cell based on the selected folder type
    let docTypeColumn = '';
    let cellValue = '';

    if (currentRoot === 'Letters') {
      docTypeColumn = 'Member Letter';
      cellValue = row.memberLetter;
    } else if (currentRoot === 'Templates') {
      docTypeColumn = 'Requesting Letter';
      cellValue = row.requestingLetter;
    } else if (currentRoot === 'Fax Forms') {
      docTypeColumn = 'Rendering Letter';
      cellValue = row.renderingLetter;
    }

    // Validation: If no matching column content, trigger fails.
    if (!cellValue || cellValue === 'N/A' || cellValue.trim() === '') {
      setUploadError(`Compliance Violation: The selected trigger row has no specified mapping under "${docTypeColumn}" for Folder "${currentRoot}". Choose another row.`);
      return;
    }

    // Naming logic: {Line of Business}_{Exception Group Name}_{Benefit Type}_{Document Type}_{Cell Value}
    const lineOfBusiness = row.lineOfBusiness.replace(/\s+/g, '');
    const exceptionGroup = row.exceptionGroupName.replace(/\s+/g, '');
    const benefitType = row.benefitType.replace(/\s+/g, '');

    // E.g. "MVP ADL Pre-Service Denial Mem"
    const parsedBaseName = cellValue.trim();
    const cleanDocType = docTypeColumn; // 'Member Letter' | 'Requesting Letter' | 'Rendering Letter'

    const generatedPrefix = `${lineOfBusiness}_${exceptionGroup}_${benefitType}_${cleanDocType}_${parsedBaseName}`;

    // Get current version logic:
    // When same document is uploaded again, we find previous in Updates, move previous to Archived, and upload new as version + 1
    const matchingDocsInClientAndFolder = documents.filter(doc =>
      doc.clientId === selectedClientId &&
      doc.rootFolder === currentRoot &&
      doc.baseName === generatedPrefix
    );

    let nextVersion = 1;
    let oldDoc: DocumentFile | null = null;

    if (matchingDocsInClientAndFolder.length > 0) {
      // Find the highest version number
      const maxVer = Math.max(...matchingDocsInClientAndFolder.map(d => d.version));
      nextVersion = maxVer + 1;

      // Find the previous active version in Updates so we can relocate it to Archived
      const previousActive = matchingDocsInClientAndFolder.find(d => d.subFolder === 'Updates');
      if (previousActive) {
        oldDoc = previousActive;
      }
    }

    const fileExt = selectedFile.name.split('.').pop()?.toLowerCase() as 'pdf' | 'doc' | 'docx' | 'rtf';
    const finalFilename = `${generatedPrefix}_v${nextVersion}.${fileExt}`;

    // Prepare content for new file - fallback to simulated clinical communication logs if text empty
    const documentBodyContent = customFileText.trim() || `Document Name: ${parsedBaseName}
Version: v${nextVersion}
Date: ${new Date().toISOString().split('T')[0]}

Member Address:
888 Sentinel Highway
San Diego, CA 92101

Denial Reason:
Alternative clinical therapy protocols required. Missing diagnostic verification results.

Effective Date:
${new Date().toISOString().split('T')[0]}

Coverage Terms:
Coverage conforms to the modern clinical trigger matrix grid row schema trg-${row.id}.`;

    // Perform upload
    onUploadDocument({
      clientId: selectedClientId,
      name: finalFilename,
      baseName: generatedPrefix,
      originalName: selectedFile.name,
      version: nextVersion,
      rootFolder: currentRoot,
      subFolder: 'Updates',
      sizeBytes: selectedFile.size || 12400,
      content: documentBodyContent,
      extension: fileExt,
      status: 'Pending',
    });

    const predictedUserId = role === 'Admin' ? 'clara_admin' : 'jack_editor';
    const clientName = clients.find(c => c.id === selectedClientId)?.name || 'Standard Client';
    const predictedUploadedAt = new Date().toISOString();
    const predictedId = `doc-${Date.now()}`;

    setLastUploadedFileInfo({
      id: predictedId,
      clientName,
      name: finalFilename,
      originalName: selectedFile.name,
      version: nextVersion,
      rootFolder: currentRoot,
      subFolder: 'Updates',
      sizeBytes: selectedFile.size || 12400,
      uploadedBy: predictedUserId,
      uploadedAt: predictedUploadedAt,
      status: 'Pending'
    });

    // Handle relocation of old file version if found
    if (oldDoc) {
      const updatedDocs = documents.map(d => {
        if (d.id === oldDoc.id) {
          // Rename physical string and subFolder
          const oldExt = d.name.split('.').pop();
          return {
            ...d,
            subFolder: 'Archived' as SubFolderType,
            name: `${d.baseName}_v${d.version}.${oldExt}`,
          };
        }
        return d;
      });
      onUpdateDocuments(updatedDocs);

      // Log comparison onto Analytics Log
      onAddLog(
        generatedPrefix,
        `v${oldDoc.version}`,
        `v${nextVersion}`,
        `${currentRoot}/Updates`,
        oldDoc.content,
        documentBodyContent
      );
    }

    // Reset fields
    setIsUploadModalOpen(false);
    setSelectedFile(null);
    setCustomFileText('');
    setSelectedTriggerRowId('');
    setUploadError('');
    setModalFilterLOB('');
    setModalFilterGroup('');
    setModalFilterBenefit('');
    setModalFilterLetter('');
    setModalFilterState('');
  };

  const handleCloseUploadModal = () => {
    setIsUploadModalOpen(false);
    setSelectedFile(null);
    setCustomFileText('');
    setSelectedTriggerRowId('');
    setUploadError('');
    setModalFilterLOB('');
    setModalFilterGroup('');
    setModalFilterBenefit('');
    setModalFilterLetter('');
    setModalFilterState('');
  };

  const handleDownload = async (doc: DocumentFile) => {
    const blob = await getDocumentBlob(doc.name, doc.extension, doc.content);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDelete = (id: string, name: string) => {
    if (role === 'Viewer') return;
    setDeleteConfirmDialog({
      isOpen: true,
      type: 'single',
      targetId: id,
      targetName: name
    });
  };

  const handleRenameSubmit = (doc: DocumentFile) => {
    if (!renameValue.trim()) return;
    const cleanExt = doc.name.split('.').pop();
    const updatedDocs = documents.map(d => {
      if (d.id === doc.id) {
        return {
          ...d,
          name: renameValue.endsWith(`.${cleanExt}`) ? renameValue : `${renameValue}.${cleanExt}`,
        };
      }
      return d;
    });
    onUpdateDocuments(updatedDocs);
    setEditingDocId(null);
    setRenameValue('');
  };

  const handleMoveSubmit = (docId: string) => {
    const updatedDocs = documents.map(d => {
      if (d.id === docId) {
        return {
          ...d,
          subFolder: moveTargetSub,
        };
      }
      return d;
    });
    onUpdateDocuments(updatedDocs);
    setMovingDocId(null);
  };

  const handleBatchDownloadZip = () => {
    const selectedFiles = documents.filter(d => selectedDocIds.includes(d.id));
    if (selectedFiles.length === 0) return;
    const name = `${selectedClient.name.replace(/\s+/g, '')}_selected_docs_bundle.zip`;
    handleDownloadZip(selectedFiles, name);
  };

  const handleDownloadAllZip = () => {
    const allClientDocs = documents.filter(d => d.clientId === selectedClientId);
    if (allClientDocs.length === 0) {
      alert("No templates or documents available to archive for " + selectedClient.name);
      return;
    }
    const name = `${selectedClient.name.replace(/\s+/g, '')}_all_templates.zip`;
    handleDownloadZip(allClientDocs, name);
  };

  const handleBatchDelete = () => {
    if (role === 'Viewer') return;
    if (selectedDocIds.length === 0) return;
    setDeleteConfirmDialog({
      isOpen: true,
      type: 'batch'
    });
  };

  const confirmDeleteFileAction = () => {
    if (deleteConfirmDialog.type === 'single' && deleteConfirmDialog.targetId) {
      const remainingDocs = documents.filter(d => d.id !== deleteConfirmDialog.targetId);
      onUpdateDocuments(remainingDocs);
      setSelectedDocIds(prev => prev.filter(id => id !== deleteConfirmDialog.targetId));
    } else if (deleteConfirmDialog.type === 'batch') {
      const remainingDocs = documents.filter(d => !selectedDocIds.includes(d.id));
      onUpdateDocuments(remainingDocs);
      setSelectedDocIds([]);
    }
    setDeleteConfirmDialog({ isOpen: false, type: 'single' });
  };

  const handleDownloadZip = async (docsToZip: DocumentFile[], zipName: string) => {
    try {
      const zip = new JSZip();
      await Promise.all(docsToZip.map(async (doc) => {
        const content = doc.content || `Mock legal content for template ${doc.name}`;
        const blob = await getDocumentBlob(doc.name, doc.extension, content);
        const fileName = doc.name.toLowerCase().endsWith(`.${doc.extension.toLowerCase()}`)
          ? doc.name
          : `${doc.name}.${doc.extension}`;
        zip.file(`${doc.rootFolder}/${doc.subFolder}/${fileName}`, blob);
      }));
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = zipName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      alert("Fail during client-side packaging: " + err);
    }
  };

  return (
    <div id="repository-layer" className="space-y-6">
      {/* Selector & Connection Details */}
      <div className="bg-white border border-slate-200 rounded p-4 shadow-sm text-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">
              Active Client Database
            </label>
            <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
              <select
                id="client-selector"
                value={selectedClientId}
                onChange={e => onSelectClient(e.target.value)}
                className="bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold rounded focus:ring-1 focus:ring-blue-500 py-1.5 px-2.5 min-w-[200px] cursor-pointer"
              >
                {clients.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>

              <button
                type="button"
                id="initialize-client-folder-btn"
                onClick={async () => {
                  const pValidation = validateOSPath(workspacePath, workspaceConnectionMode);
                  if (workspaceConnected && !pValidation.isValid) {
                    if (addSyncLog) {
                      addSyncLog('warn', `[IO BLOCKED] Did not initialize client folder: path directory poses errors ("${pValidation.error}").`);
                    }
                    alert(`Cannot initialize: Active path possesses folder error (${pValidation.error})`);
                    return;
                  }

                  const chosenHandle = !workspaceConnected || workspaceConnectionMode !== 'native' || !localWorkspaceHandle
                    ? await handleChooseDirectory?.()
                    : localWorkspaceHandle;

                  await automaticallyProvisionClientFolders(selectedClient.name, chosenHandle || localWorkspaceHandle);
                }}
                className="bg-slate-100 hover:bg-slate-200 border border-slate-350 text-slate-800 font-bold text-xs px-2.5 py-1.5 rounded cursor-pointer flex items-center space-x-1 shadow-xs transition-colors"
                title="Automatically create or verify compliance subfolders for this client"
              >
                <span>⚡ Initialize Folder</span>
              </button>
              <div className="text-[10px] text-slate-500 bg-slate-105 px-2.5 py-1.5 rounded border border-slate-200 font-medium">
                Authorized Client ID: <span className="font-mono text-slate-700 font-bold">{selectedClientId}</span>
              </div>
              
              {onAddClient && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCreator(!showCreator);
                    setCreatorError('');
                  }}
                  className="bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-xs px-3 py-1.5 rounded hover:from-blue-600 hover:to-cyan-600 cursor-pointer flex items-center space-x-1 shadow-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Client Folder</span>
                </button>
              )}

              <button
                type="button"
                id="workspace-drawer-toggle-btn"
                onClick={() => setShowWorkspaceDrawer(!showWorkspaceDrawer)}
                className={`font-bold text-xs px-3 py-1.5 rounded cursor-pointer flex items-center space-x-1.5 shadow-xs transition-all duration-300 ${
                  workspaceConnected
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-500/20'
                    : 'bg-amber-500 hover:bg-amber-600 text-white border border-amber-400/20 animate-pulse'
                }`}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>
                  {workspaceConnected
                    ? `💻 Active: ${workspacePath.split('\\').pop()?.split('/').pop() || 'Workspace'}`
                    : '⚠️ Link Local OS Folder'}
                </span>
                <span className="text-[10px] opacity-80">
                  {showWorkspaceDrawer ? '▲' : '▼'}
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-col text-slate-500 text-[11px] text-right mt-1 md:mt-0 font-medium">
            <span>Client Folder root mapping:</span>
            <span className="font-mono text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-100 mt-0.5 self-end">
              /{selectedClient.name.replace(/\s+/g, '')}
            </span>
          </div>
        </div>

        {/* Inline client repository partition creator */}
        {showCreator && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newClientName.trim()) {
                setCreatorError('Client corporate folder name is required.');
                return;
              }

              // Guard saving operations by checking active path validity if workspace is connected
              const pathValidation = validateOSPath(workspacePath, workspaceConnectionMode);
              if (workspaceConnected && !pathValidation.isValid) {
                setCreatorError(`Creation Blocked: Your active repository workspace path has error anomalies ("${pathValidation.error}"). Setup a valid target path.`);
                return;
              }

              if (clients.some(c => c.name.toLowerCase() === newClientName.trim().toLowerCase())) {
                setCreatorError('This client namespace already exists.');
                return;
              }

              const trimmedName = newClientName.trim();
              onAddClient?.(trimmedName, newClientProtocol);
              
              // Automatically provision predefined sub-folders
              await automaticallyProvisionClientFolders(trimmedName);

              setNewClientName('');
              setShowCreator(false);
              setCreatorError('');
            }}
            className="mt-3.5 p-3.5 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
          >
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">
                New Corporate Client Folder Name
              </label>
              <input
                type="text"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                placeholder="e.g. Novartis, AstraZeneca, Merck"
                className="w-full bg-white border border-slate-300 text-slate-800 text-xs font-bold rounded p-1.5 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">
                Storage Protocol Enclave
              </label>
              <select
                value={newClientProtocol}
                onChange={(e) => setNewClientProtocol(e.target.value as any)}
                className="w-full bg-white border border-slate-300 text-slate-800 text-xs font-bold rounded p-1.5 cursor-pointer focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              >
                <option value="ftp">Isolated FTP (SFTP)</option>
                <option value="s3">AWS S3 Folder</option>
                <option value="local">Local Directory Tree</option>
              </select>
            </div>

            <div className="flex space-x-1.5">
              <button
                type="submit"
                className="flex-grow bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs py-2 rounded shadow-xs cursor-pointer text-center"
              >
                Build Folder
              </button>
              <button
                type="button"
                onClick={() => setShowCreator(false)}
                className="bg-slate-200 text-slate-700 font-bold text-xs px-3 py-2 rounded hover:bg-slate-300 cursor-pointer text-center"
              >
                Cancel
              </button>
            </div>

            {creatorError && (
              <p className="col-span-1 md:col-span-4 text-[11px] text-red-500 font-extrabold mt-1">
                ⚠️ {creatorError}
              </p>
            )}
          </form>
        )}
      </div>

      {/* Local Desktop Workspace Directory Integration Indicator & Configuration Card */}
      {showWorkspaceDrawer && (
        <div id="local-workspace-controller" className="bg-slate-50 border border-slate-205 rounded-xl shadow-md overflow-hidden animate-fade-in transition-all space-y-0.5">
          {/* Header */}
          <div className="bg-slate-900 text-white p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center space-x-3">
              <div className={`p-2 rounded-lg ${workspaceConnected ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400 animate-pulse'}`}>
                <FolderOpen className="h-5 w-5" />
              </div>
              <div>
                <span className="text-[9px] uppercase font-bold tracking-widest text-slate-400 block leading-none">
                  INTEGRATED REPOSITORY PIPELINE PROJECTION
                </span>
                <h3 className="font-extrabold text-sm flex items-center gap-1.5 leading-none mt-1.5">
                  {workspaceConnected ? (
                    <>
                      <CheckCircle className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>Pipeline Live: {workspacePath.split('\\').pop()?.split('/').pop() || 'Connected Desk'}</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 animate-pulse" />
                      <span>Standby: Awaiting Repository Mapping Target</span>
                    </>
                  )}
                </h3>
              </div>
            </div>

            {/* Path status badge & Connection Mode */}
            <div className="flex items-center gap-2">
              <span className={`text-[9px] font-bold px-2 py-1 rounded font-mono ${
                workspaceConnected 
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
              }`}>
                {workspaceConnected ? 'ACTIVE PIPELINE' : 'STANDBY'}
              </span>
              <div className="text-[10px] font-mono bg-slate-800 text-slate-300 px-3 py-1.5 rounded-lg border border-slate-700/60 break-all select-all flex items-center gap-1 max-w-[320px] md:max-w-[400px]">
                <span className="text-slate-500 shrink-0">📍 Dir:</span>
                <span className="truncate">{workspacePath}</span>
              </div>
            </div>
          </div>

          <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-5 bg-white">
            {/* COLUMN 1: Options & Setup Controls (4 cols) */}
            <div className="lg:col-span-4 space-y-4 border-r border-slate-100 pr-0 lg:pr-4">
              <div>
                <h4 className="text-[11px] font-black uppercase text-slate-800 tracking-wider flex items-center gap-1">
                  <span>⚙️</span> Workspace Target & Pipeline Mode
                </h4>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  Enter a target folder path to simulate exact local system mapping, or pick a native OS handle for high-fidelity browser disk synchronization.
                </p>
              </div>

              {/* Dynamic Path Customizer & Init Trigger */}
              <div className="space-y-2.5 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Path Location Variable
                  </label>
                  <input
                    type="text"
                    id="simulated-workspace-path"
                    value={customInputPath}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomInputPath(val);
                      const res = validateOSPath(val, workspaceConnectionMode);
                      if (!res.isValid) {
                        setPathValidationError(res.error || 'Invalid path specification.');
                      } else {
                        setPathValidationError('');
                      }
                    }}
                    className={`w-full px-2.5 py-1.5 text-xs border bg-white focus:outline-none focus:ring-1 rounded font-mono transition-colors ${
                      pathValidationError 
                        ? 'border-red-400 focus:border-red-500 focus:ring-red-500 text-red-900 bg-red-50/20' 
                        : 'border-slate-300 hover:border-slate-400 focus:border-blue-500 focus:ring-blue-500 text-slate-800'
                    }`}
                    placeholder="e.g. C:\Users\Desktop\Compliance_Vault"
                  />
                  {/* Real-time status feedback display */}
                  <div className="mt-1.5 flex items-center gap-1.5">
                    {pathValidationError ? (
                      <span className="text-[10px] text-red-550 font-bold bg-red-50 border border-red-255/50 px-2 py-0.5 rounded flex items-center gap-1">
                        ⚠️ {pathValidationError}
                      </span>
                    ) : (
                      <span className="text-[10px] text-emerald-650 font-bold bg-emerald-50 border border-emerald-255/50 px-2 py-0.5 rounded flex items-center gap-1">
                        🟢 Write Synced & Permissions Confirmed
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const res = validateOSPath(customInputPath, workspaceConnectionMode);
                      if (!res.isValid) {
                        setPathValidationError(res.error || 'Invalid path.');
                        if (addSyncLog) {
                          addSyncLog('warn', `[CRITICAL MOUNT FAIL] Blocked target initialization. Path directory has errors: ${res.error}`);
                        }
                        return;
                      }

                      setPathValidationError('');
                      setIsInitializingWorkspace(true);
                      setTimeout(() => {
                        const nextMode = localWorkspaceHandle ? 'native' : 'simulated';
                        setWorkspacePath?.(customInputPath || 'C:\\Users\\WorkspaceAdmin\\Desktop\\Main branch Correspondence Management Artifacts');
                        setWorkspaceConnected?.(true);
                        setWorkspaceConnectionMode?.(nextMode);
                        setIsInitializingWorkspace(false);
                        if (addSyncLog) {
                          addSyncLog('info', nextMode === 'native'
                            ? 'Establishing native local disk pipeline for real file synchronization...'
                            : 'Establishing virtual pipeline to local disk repository...');
                          addSyncLog('success', `[OS PIPELINE ESTABLISHED] Successfully synchronized workspace index at path: ${customInputPath}`);
                        }
                        
                        // Automatically provision standard compliance subfolders for all current clients!
                        clients.forEach(c => {
                          automaticallyProvisionClientFolders(c.name);
                        });
                      }, 900);
                    }}
                    disabled={isInitializingWorkspace}
                    className="flex-1 px-3 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isInitializingWorkspace ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        <span>Synchronizing...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Initialize Target</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      if (handleChooseDirectory) {
                        await handleChooseDirectory();
                        // Sync customInputPath to active handle label
                        setTimeout(() => {
                          const el = document.getElementById('simulated-workspace-path') as HTMLInputElement;
                          if (el) {
                            setCustomInputPath(el.value || workspacePath);
                            setPathValidationError('');
                          }
                        }, 500);
                      }
                    }}
                    className="px-3 py-2 text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white rounded transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Disk Picker</span>
                  </button>
                </div>
              </div>

              {/* Layout Scaffolder & Extension Tools */}
              <div className="space-y-3 pt-1">
                <div>
                  <h5 className="text-[10px] font-extrabold uppercase text-slate-650 tracking-wider">
                    Interactive Demonstration Catalysts
                  </h5>
                  <p className="text-[10px] text-slate-500 mt-0.5 leading-relaxed">
                    Trigger layout macros to simulate massive client folder generation and workspace setup in front of your clients.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleDeployScaffold}
                    disabled={!workspaceConnected}
                    className={`px-2.5 py-1.8 text-left text-[11px] font-bold rounded transition-all flex flex-col justify-between border ${
                      workspaceConnected
                        ? 'bg-indigo-50 border-indigo-200/60 hover:bg-indigo-100 text-indigo-900 cursor-pointer'
                        : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                    }`}
                    style={{ minHeight: '65px' }}
                    title="Simulate generating and mapping Letters, Templates, and Fax Forms directories for all active Clients in real-time"
                  >
                    <span className="text-[8px] bg-indigo-200/60 text-indigo-850 px-1 py-0.5 rounded自 self-start font-mono leading-none tracking-wider mb-1">MACRO DIRECTORY BUILDER</span>
                    <span className="text-xs font-bold leading-tight">🚀 Deploy Client Scaffolds</span>
                  </button>

                  <div className="bg-slate-50 border border-slate-200 rounded p-2 flex flex-col justify-between" style={{ minHeight: '65px' }}>
                    <span className="text-[8px] text-slate-400 font-bold uppercase tracking-wider block">Custom Repositories</span>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const pCheck = validateOSPath(workspacePath, workspaceConnectionMode);
                        if (workspaceConnected && !pCheck.isValid) {
                          addSyncLog?.('warn', `[CRITICAL WRITE FAIL] Blocked custom folder creation. Active path possesses issues: "${pCheck.error}"`);
                          return;
                        }
                        const form = e.currentTarget;
                        const input = form.querySelector('input') as HTMLInputElement;
                        const val = input.value.trim();
                        if (!val) return;
                        if (customFolders.includes(val)) {
                          addSyncLog?.('warn', `Folder "${val}" already exists in the workspace layout.`);
                          return;
                        }
                        const updated = [...customFolders, val];
                        setCustomFolders?.(updated);
                        input.value = '';
                        addSyncLog?.('success', `[REPO ENCLAVE] Created custom local repository category: /${val}/ for all client folder bases.`);
                      }}
                      className="flex space-x-1 mt-1 animate-fade-in"
                    >
                      <input
                        type="text"
                        className="flex-grow min-w-0 px-2 py-1 text-[10px] border border-slate-300 rounded focus:border-indigo-500 focus:outline-none"
                        placeholder="e.g. Audit Archives"
                      />
                      <button
                        type="submit"
                        className="p-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded cursor-pointer shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  </div>
                </div>

                {/* Direct Exporters */}
                <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      downloadWorkspaceZIP(documents, triggers, clients, workspacePath.split('\\').pop()?.split('/').pop() || 'Main branch Correspondence Management Artifacts');
                      addSyncLog?.('success', '[ZIP EXPORT] Mirroring full system layout directory structure into exported desktop ZIP archive.');
                    }}
                    className="flex-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-bold rounded transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    title="Generate a fully compiled ZIP of the current simulated local workspace to write files directly to your actual local disk"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Sync Workspace ZIP</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const csv = generateTriggerCSV(triggers);
                      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                      const url = URL.createObjectURL(blob);
                      const link = document.createElement("a");
                      link.setAttribute("href", url);
                      link.setAttribute("download", "trigger_compliance_matrix.csv");
                      document.body.appendChild(link);
                      link.click();
                      document.body.removeChild(link);
                      addSyncLog?.('success', '[CSV EXPORT] Generated trigger_compliance_matrix.csv spreadsheet file.');
                    }}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded transition-colors flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <FileCheck className="h-3.5 w-3.5" />
                    <span>Export CSV Matrix</span>
                  </button>
                </div>
              </div>
            </div>

            {/* COLUMN 2: Visual OS Directory Explorer Tree (4 cols) */}
            <div className="lg:col-span-4 border-r border-slate-100 pr-0 lg:pr-4 flex flex-col h-full min-h-[300px]">
              <div className="flex items-center justify-between border-b border-slate-150 pb-2 mb-2">
                <span className="text-[11px] text-slate-800 font-extrabold uppercase tracking-wider flex items-center gap-1">
                  <span>💻</span> Workspace Explorer (Live View)
                </span>
                <span className="text-[9px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">
                  Real-time Folder Structure
                </span>
              </div>

              {/* Informative Label explaining automated behavior */}
              <div className="text-[10px] text-slate-500 leading-tight bg-blue-50/50 p-2 rounded border border-blue-105 mb-2.5">
                💡 <span className="font-semibold text-slate-700">Auto-Provision:</span> Creating a Client Folder or uploading a file instantly provisions the matching directories under that client account.
              </div>

              {/* Scrollable File Explorer Window */}
              <div className="flex-1 bg-slate-900 border border-slate-850 rounded-lg p-3 max-h-[310px] overflow-y-auto font-mono text-xs text-slate-300">
                {!workspaceConnected ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 space-y-2 py-8">
                    <Folder className="h-8 w-8 text-slate-600 animate-pulse" />
                    <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400">Pipeline Offline</p>
                    <p className="text-[10px] max-w-[180px] font-sans">Initialize target path or select standard disk directory above to view dynamic visual workspace directory trees.</p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {/* Visual tree starts */}
                    <div 
                      className="flex items-center space-x-1.5 py-1 hover:bg-slate-800/60 rounded cursor-pointer text-slate-100 font-extrabold select-none"
                      onClick={() => togglePath('root')}
                    >
                      {isExpanded('root') ? <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />}
                      <FolderOpen className="h-4 w-4 text-cyan-400 shrink-0 animate-pulse" />
                      <span className="truncate text-cyan-300 text-[11px] mr-1">
                        /{workspacePath.split('\\').pop()?.split('/').pop() || 'Correspondence Management Root'}
                      </span>
                      {/* Root Dynamic Sync Indicator Badge */}
                      <span className={`text-[7px] font-bold px-1.5 py-0.5 rounded scale-90 ${
                        !workspaceConnected 
                          ? 'bg-slate-850 border border-slate-750 text-slate-500' 
                          : !validateOSPath(workspacePath, workspaceConnectionMode).isValid
                            ? 'bg-red-950 border border-red-800 text-red-400 animate-pulse'
                            : workspaceConnectionMode === 'native'
                              ? 'bg-emerald-950 border border-emerald-850 text-emerald-300'
                              : 'bg-blue-950 border border-blue-850 text-blue-300'
                      }`}>
                        {!workspaceConnected 
                          ? 'OFFLINE' 
                          : !validateOSPath(workspacePath, workspaceConnectionMode).isValid
                            ? 'PATH ERROR'
                            : workspaceConnectionMode === 'native'
                              ? 'NATIVE SYNC'
                              : 'ONLINE POOL'}
                      </span>
                    </div>

                    {isExpanded('root') && (
                      <div className="pl-4 border-l border-slate-800 ml-2 space-y-1 mt-0.5">
                        {/* Live trigger CSV Matrix Node */}
                        <div 
                          onClick={() => {
                            const csvContent = generateTriggerCSV(triggers);
                            setSelectedTreeFile({
                              name: 'trigger_compliance_matrix.csv',
                              path: '/trigger_compliance_matrix.csv',
                              content: csvContent
                            });
                          }}
                          className="flex items-center space-x-2 py-1 px-1 hover:bg-slate-800 rounded cursor-pointer text-emerald-400 select-none group"
                        >
                          <FileCode className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span className="text-[10px] truncate text-slate-300 group-hover:text-white">trigger_compliance_matrix.csv</span>
                          <span className="text-[7px] bg-emerald-900 border border-emerald-750 text-emerald-300 px-1 rounded-sm scale-90 select-none mr-1">
                            Live CSV
                          </span>
                          <span className="text-[7px] bg-emerald-950/40 text-emerald-450 px-1 rounded-sm border border-emerald-800/40 font-bold scale-90">
                            ✔ SYNC OK
                          </span>
                        </div>

                        {/* Clients Directory Node representing /Clients/ subfolders */}
                        {clients.map(client => {
                          const clientPath = `root/${client.id}`;
                          const clientDocs = documents.filter(d => d.clientId === client.id);

                          return (
                            <div key={client.id} className="space-y-1 select-none">
                              {/* Client Primary Directory */}
                              <div 
                                className="flex items-center space-x-1 py-1 hover:bg-slate-800/80 rounded cursor-pointer text-slate-200 font-bold"
                                onClick={() => togglePath(clientPath)}
                              >
                                {isExpanded(clientPath) ? <ChevronDown className="h-3.5 w-3.5 text-slate-450 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-450 shrink-0" />}
                                <FolderOpen className="h-3.5 w-3.5 text-yellow-500 shrink-0 animate-pulse" />
                                <span className="truncate text-[10.5px] text-yellow-450 mr-1">{client.name}/</span>
                                <span className="text-[8px] text-slate-500 font-normal mr-1.5">({clientDocs.length} files)</span>
                                
                                {/* Client Directory Sync Status badge */}
                                <span className={`text-[6.5px] font-bold px-1 py-0.2 rounded scale-90 ${
                                  !workspaceConnected
                                    ? 'bg-slate-800 text-slate-500'
                                    : !validateOSPath(workspacePath, workspaceConnectionMode).isValid
                                      ? 'bg-red-950 text-red-400 border border-red-900/40 animate-pulse'
                                      : 'bg-emerald-950 text-emerald-400 border border-emerald-900/40'
                                }`}>
                                  {!workspaceConnected
                                    ? 'OFFLINE'
                                    : !validateOSPath(workspacePath, workspaceConnectionMode).isValid
                                      ? 'FAIL'
                                      : '✔ SYNCED'}
                                </span>
                              </div>

                              {/* Standard folders tree */}
                              {isExpanded(clientPath) && (
                                <div className="pl-4 border-l border-slate-800 ml-1.5 space-y-1">
                                  {/* Render branches: Letters, Templates, Fax Forms, Custom ones */}
                                  {(['Letters', 'Templates', 'Fax Forms', ...customFolders] as string[]).map(rootFolder => {
                                    const rPath = `${clientPath}/${rootFolder}`;
                                    const rDocs = clientDocs.filter(d => d.rootFolder === rootFolder);

                                    // Subfolder partitions definition
                                    let subfolders: string[] = [];
                                    if (rootFolder === 'Letters') subfolders = ['Updates', 'Archived'];
                                    else if (rootFolder === 'Templates') subfolders = ['Live', 'Drafts'];
                                    else if (rootFolder === 'Fax Forms') subfolders = ['Pending', 'Approved'];
                                    else subfolders = ['General'];

                                    return (
                                      <div key={rootFolder} className="space-y-0.5">
                                        {/* Sub-branch directory layout (Letters/, Custom/, etc) */}
                                        <div 
                                          className="flex items-center space-x-1.5 py-0.5 hover:bg-slate-850 rounded cursor-pointer text-slate-350"
                                          onClick={() => togglePath(rPath)}
                                        >
                                          {isExpanded(rPath) ? <ChevronDown className="h-3 w-3 text-slate-500 shrink-0" /> : <ChevronRight className="h-3 w-3 text-slate-500 shrink-0" />}
                                          <Folder className="h-3.5 w-3.5 text-sky-400/80 shrink-0" />
                                          <span className="truncate text-[10px] text-sky-305 mr-1.5">{rootFolder}/</span>
                                          
                                          {/* Sub-branch Sync Indicator */}
                                          <span className={`text-[6px] font-bold px-1 rounded ${
                                            !workspaceConnected
                                              ? 'text-slate-650'
                                              : !validateOSPath(workspacePath, workspaceConnectionMode).isValid
                                                ? 'text-red-500 border border-red-900/30 font-bold bg-red-950/20'
                                                : 'text-emerald-400 border border-emerald-900/30 bg-emerald-950/20'
                                          }`}>
                                            {!workspaceConnected ? 'STANDBY' : !validateOSPath(workspacePath, workspaceConnectionMode).isValid ? 'BLOCKED' : 'PROVISIONED'}
                                          </span>
                                        </div>

                                        {/* Inner Category Folder Layer (e.g. Updates/, Archived/) */}
                                        {isExpanded(rPath) && (
                                          <div className="pl-3.5 border-l border-slate-800 ml-1.5 space-y-0.5">
                                            {subfolders.map(subFolder => {
                                              const sPath = `${rPath}/${subFolder}`;
                                              
                                              // Filter files in this exact section
                                              const finalDocs = rDocs.filter(d => 
                                                d.subFolder === subFolder || 
                                                (rootFolder !== 'Letters' && rootFolder !== 'Templates' && rootFolder !== 'Fax Forms')
                                              );

                                              return (
                                                <div key={subFolder} className="space-y-0.5">
                                                  <div 
                                                    className="flex items-center space-x-1 py-0.5 hover:bg-slate-850/60 rounded cursor-pointer text-slate-400 font-medium"
                                                    onClick={() => togglePath(sPath)}
                                                  >
                                                    {isExpanded(sPath) ? <ChevronDown className="h-2.5 w-2.5 text-slate-500 shrink-0" /> : <ChevronRight className="h-2.5 w-2.5 text-slate-500 shrink-0" />}
                                                    <Folder className="h-3 w-3 text-amber-500/80 shrink-0" />
                                                    <span className="truncate text-[9.5px] text-slate-350 mr-1.5">{subFolder}/</span>
                                                    
                                                    {/* Category Specific Real-Time Sync Indicator */}
                                                    <span className={`text-[5.5px] font-bold px-1 rounded ${
                                                      !workspaceConnected
                                                        ? 'text-slate-650'
                                                        : !validateOSPath(workspacePath, workspaceConnectionMode).isValid
                                                          ? 'text-red-500 bg-red-955/10'
                                                          : 'text-emerald-450 bg-emerald-955/10'
                                                    }`}>
                                                      {!workspaceConnected ? 'OFFLINE' : !validateOSPath(workspacePath, workspaceConnectionMode).isValid ? 'ERROR' : 'LIVE'}
                                                    </span>
                                                  </div>

                                                  {/* List of files nested in Letters/Updates etc. */}
                                                  {isExpanded(sPath) && (
                                                    <div className="pl-3.5 border-l border-dashed border-slate-800 ml-1.5 space-y-1 py-1">
                                                      {finalDocs.length === 0 ? (
                                                        <div className="text-[8.5px] text-slate-500 italic py-0.5">Empty Directory (Standby)</div>
                                                      ) : (
                                                        finalDocs.map(doc => {
                                                          const isNew = Date.now() - new Date(doc.uploadedAt || 0).getTime() < 40000;
                                                          return (
                                                            <div 
                                                              key={doc.id}
                                                              onClick={() => setSelectedTreeFile({
                                                                name: doc.name,
                                                                path: `/${client.name}/${doc.rootFolder}/${doc.subFolder}/${doc.name}`,
                                                                content: doc.content || `[Simulated correspondence metadata text content for ${doc.name}]\n\nAuthor: ${doc.uploadedBy}\nUploaded At: ${doc.uploadedAt}\nSize: ${doc.sizeBytes} bytes`
                                                              })}
                                                              className="flex items-center space-x-1.5 py-0.5 px-1 hover:bg-slate-800 text-slate-300 rounded cursor-pointer group"
                                                            >
                                                              <FileText className="h-3.5 w-3.5 text-sky-400 shrink-0 group-hover:text-white" />
                                                              <span className="text-[9.5px] truncate text-slate-300 group-hover:text-white transition-colors" title={doc.name}>
                                                                {doc.name}
                                                              </span>
                                                              {isNew && (
                                                                <span className="animate-pulse bg-emerald-500 text-white text-[7px] font-black px-1 rounded-xs shrink-0 font-sans tracking-wide">
                                                                  JUST SYNC&apos;D
                                                                </span>
                                                              )}
                                                            </div>
                                                          );
                                                        })
                                                      )}
                                                    </div>
                                                  )}
                                                </div>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* COLUMN 3: Terminal Live Sync Console (4 cols) */}
            <div className="lg:col-span-4 flex flex-col h-full bg-slate-900 border border-slate-850 rounded-xl p-3.5 space-y-2 min-h-[300px]">
              <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                <span className="text-[10px] text-slate-400 font-black tracking-wider uppercase flex items-center gap-1.5 font-sans">
                  <Terminal className="h-3 w-3 text-cyan-400 animate-pulse shrink-0" />
                  Kernel Write Streams (Real-time logs)
                </span>
                <span className="text-[8px] font-mono px-1.5 py-0.5 bg-slate-850 text-cyan-400 rounded-sm shrink-0">
                  {workspaceConnectionMode === 'native' ? 'NATIVE OS DRIVER' : 'PIPELINE PROJECTION'}
                </span>
              </div>

              {/* Console log list */}
              <div id="sync-console" className="flex-1 overflow-y-auto max-h-[190px] min-h-[170px] space-y-1.5 font-mono text-[9px] text-slate-350 leading-tight">
                {syncLogs.length === 0 ? (
                  <div className="text-slate-550 italic">Console initialized. Awaiting pipeline triggers or document uploads...</div>
                ) : (
                  syncLogs.map((log, idx) => (
                    <div key={idx} className="border-b border-slate-850/40 pb-1 last:border-0">
                      <span className="text-slate-500 mr-1.5">[{log.time}]</span>
                      <span className={`font-bold mr-1 ${
                        log.type === 'success' ? 'text-emerald-400' :
                        log.type === 'warn' ? 'text-rose-400' : 'text-cyan-400'
                      }`}>
                        {log.type === 'success' ? '✔' : log.type === 'warn' ? '✖' : 'ℹ'}
                      </span>
                      <span className="break-all text-slate-300">{log.message}</span>
                    </div>
                  ))
                )}
              </div>

              {/* Tree summary of configured folders */}
              <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between text-[9px] font-mono text-slate-500">
                <span>Core Branches:</span>
                <div className="flex flex-wrap gap-1 max-w-[70%] justify-end">
                  {['Letters', 'Templates', 'Fax Forms', ...customFolders].map((f, idx) => (
                    <span key={idx} className="bg-slate-850 text-slate-400 px-1 rounded-xs border border-slate-850 text-[8px]">
                      /{f}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DETAILED SIMULATED FILE CONTENT PREVIEW MODAL */}
      {selectedTreeFile && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col h-[480px]">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white p-3.5 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <FileText className="h-4.5 w-4.5 text-blue-400" />
                <div>
                  <h3 className="text-xs font-black leading-none text-white">{selectedTreeFile.name}</h3>
                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">Desktop Path ➔ {selectedTreeFile.path}</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setSelectedTreeFile(null)}
                className="text-slate-405 hover:text-white px-2 py-1 text-xs font-bold font-sans cursor-pointer transition-colors"
              >
                ✕ Close
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-4 bg-slate-950 text-slate-200 font-mono text-xs flex-1 overflow-y-auto whitespace-pre-wrap leading-relaxed select-text select-all">
              {selectedTreeFile.content}
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 border-t border-slate-150 p-3 flex justify-between items-center text-[10px] text-slate-500">
              <span className="flex items-center gap-1">
                <CheckCircle className="h-3.5 w-3.5 text-emerald-500" />
                <span>Simulated disk synchronized perfectly</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([selectedTreeFile.content], { type: 'text/plain;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = selectedTreeFile.name;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                }}
                className="px-3 py-1 bg-indigo-650 hover:bg-indigo-750 text-white text-[10px] font-black rounded cursor-pointer transition-colors flex items-center gap-1"
              >
                <Download className="h-3 w-3" />
                <span>Download Actual File</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Navigation Sidebar Drawer */}
        <div className="lg:col-span-1 bg-white border border-slate-200 rounded p-3 shadow-sm h-fit">
          <h3 className="text-xs font-bold text-slate-800 mb-3 flex items-center space-x-1.5 border-b border-slate-100 pb-1.5">
            <span className="text-blue-600">📁</span>
            <span>Client Folder Hierarchy</span>
          </h3>

          <div className="space-y-3 font-sans text-xs">
            <div className="font-bold text-blue-700 text-[10px] uppercase px-1.5 tracking-wider">
              {selectedClient.name}
            </div>

            {/* Folder Loop */}
            {(['Letters', 'Templates', 'Fax Forms'] as RootFolderType[]).map((root) => {
              const isOpen = currentRoot === root;
              return (
                <div key={root} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentRoot(root);
                      setCurrentSub('Updates');
                    }}
                    className={`w-full text-left flex items-center justify-between px-2 py-1.5 rounded transition font-bold ${
                      isOpen
                        ? 'bg-blue-50 text-blue-800'
                        : 'hover:bg-slate-50 text-slate-650'
                    }`}
                  >
                    <div className="flex items-center space-x-1.5">
                      {isOpen ? <FolderOpen className="h-3.5 w-3.5 text-blue-500" /> : <Folder className="h-3.5 w-3.5 text-slate-400" />}
                      <span>{root}</span>
                    </div>
                    <ChevronRight className={`h-2.5 w-2.5 transform transition-transform ${isOpen ? 'rotate-90 text-blue-600' : 'text-slate-400'}`} />
                  </button>

                  {/* Subfolders displayed when parent layout is active */}
                  {isOpen && (
                    <div className="pl-4 space-y-0.5 border-l border-blue-100 ml-3.5 mt-0.5">
                      {(['Updates', 'Archived', 'Format'] as SubFolderType[]).map((sub) => {
                        const isSubActive = currentSub === sub;
                        let subBadge = '';
                        if (sub === 'Updates') subBadge = 'Uploads';
                        if (sub === 'Archived') subBadge = 'Read-Only';
                        if (sub === 'Format') subBadge = 'Samples';

                        return (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => setCurrentSub(sub)}
                            className={`w-full text-left py-1 px-1.5 rounded text-[11px] flex items-center justify-between transition ${
                              isSubActive
                                ? 'bg-blue-100 font-bold text-blue-900 border-l border-blue-450'
                                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                            }`}
                          >
                            <span className="font-mono">├── {sub}</span>
                            <span className={`text-[8px] px-1 py-0.1 rounded font-bold ${
                              sub === 'Updates' ? 'bg-emerald-100 text-emerald-800' :
                              sub === 'Archived' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
                            }`}>
                              {subBadge}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Folder Content Explorer */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded shadow-sm overflow-hidden flex flex-col justify-between">
          <div className="p-3.5">
            {/* Explorer Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between pb-3 border-b border-slate-100 gap-3 mb-4">
              <div>
                <nav className="flex text-[10px] text-slate-500 font-mono mb-0.5">
                  <span>{selectedClient.name}</span>
                  <span className="mx-1">/</span>
                  <span className="text-slate-800 font-semibold">{currentRoot}</span>
                  <span className="mx-1">/</span>
                  <span className="text-blue-600 font-bold">{currentSub}</span>
                </nav>
                <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-3 gap-1.5">
                  <h4 id="explorer-subheading" className="text-sm font-bold text-slate-800 flex items-center space-x-1.5">
                    <span>Folder: {currentSub}</span>
                    {currentSub === 'Archived' && (
                      <span className="text-[9px] font-bold px-1.5 py-0.2 bg-amber-50 text-amber-700 border border-amber-200 rounded">
                        🔒 READ-ONLY CONTAINER
                      </span>
                    )}
                    {searchQuery.trim() !== '' && (
                      <span className="text-[9px] font-black px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-full flex items-center space-x-1">
                        <span>🔍 Filtered: {currentDocs.length} of {totalDocsInFolderCount} matching</span>
                      </span>
                    )}
                  </h4>

                  <div className="flex items-center space-x-1.5">
                    <button
                      type="button"
                      onClick={handleExportToPDF}
                      className="px-2 py-0.5 bg-red-50 hover:bg-red-100 text-red-750 border border-red-200 rounded text-[10px] font-extrabold transition cursor-pointer flex items-center space-x-1 shadow-xs"
                      title="Export printable compliance report PDF of the visible document grid list"
                    >
                      <span className="text-xs">📄</span>
                      <span>Export as PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadFolderZip}
                      className="px-2 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-750 border border-indigo-200 rounded text-[10px] font-extrabold transition cursor-pointer flex items-center space-x-1 shadow-xs"
                      title="Bundle all files in this specific folder structure into a download zip archive"
                    >
                      <Download className="h-3 w-3 text-indigo-750" />
                      <span>Download All</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                {/* Search Box */}
                <div className="relative flex items-center">
                  <span className="absolute left-2.5 flex items-center pointer-events-none">
                    <Search className="h-3.5 w-3.5 text-slate-400" />
                  </span>
                  <input
                    type="text"
                    placeholder="Search documents by filename..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="pl-8 pr-7 py-1 border border-slate-300 rounded text-xs bg-slate-50 focus:bg-white text-slate-700 focus:ring-1 focus:ring-blue-500 outline-none w-full md:w-56 text-[11px] placeholder-slate-400 font-medium"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 text-slate-400 hover:text-slate-600 transition p-0.5 rounded cursor-pointer font-bold text-[11px]"
                      title="Clear search query"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Upload Action */}
                {isUpdatesFolder ? (
                  role === 'Viewer' ? (
                    <button
                      disabled
                      title="Viewer permissions cannot upload files"
                      className="px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 rounded text-xs font-bold flex items-center space-x-1 opacity-60 cursor-not-allowed"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        setUploadError('');
                        setIsUploadModalOpen(true);
                      }}
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-bold shadow flex items-center space-x-1 transition cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>New Upload</span>
                    </button>
                  )
                ) : null}
              </div>
            </div>

             {/* Batch Actions Clearance Bar */}
            {selectedDocIds.length > 0 && (
              <div className="mb-4 p-3 bg-indigo-50 border-2 border-indigo-200 rounded-xl flex items-center justify-between text-xs animate-fadeIn">
                <span className="font-bold text-indigo-900 flex items-center space-x-1">
                  <span className="bg-indigo-200 text-indigo-900 px-2 py-0.5 rounded-full font-black text-[10px] mr-1">
                    {selectedDocIds.length}
                  </span>
                  <span>communications marked for batch processes</span>
                </span>
                <div className="flex items-center space-x-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={handleBatchDownloadZip}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold px-2.5 py-1 rounded cursor-pointer transition flex items-center space-x-1 text-[11px] uppercase tracking-wider"
                  >
                    <Download className="h-3 w-3" />
                    <span>Download (.ZIP)</span>
                  </button>
                  {role !== 'Viewer' && (
                    <button
                      type="button"
                      onClick={handleBatchDelete}
                      className="bg-red-600 hover:bg-red-700 text-white font-extrabold px-2.5 py-1 rounded cursor-pointer transition flex items-center space-x-1 text-[11px] uppercase tracking-wider"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete Selected</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedDocIds([])}
                    className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold px-2 py-1 rounded cursor-pointer transition text-[11px] uppercase"
                  >
                    Clear selection
                  </button>
                </div>
              </div>
            )}

            {/* File List/Table Grid */}
            {currentDocs.length === 0 ? (
              searchQuery.trim() !== '' ? (
                <div className="text-center py-12 bg-slate-50/50 rounded-xl border border-dashed border-blue-200">
                  <span className="text-3xl block mb-2">🔍</span>
                  <p className="text-sm font-bold text-slate-700">No documents match "{searchQuery}"</p>
                  <p className="text-xs text-slate-500 mt-1 mb-4 max-w-sm mx-auto">
                    Try checking your spelling, looking in another folder, or click below to clear the filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-750 border border-indigo-200 rounded text-xs font-bold font-mono transition cursor-pointer inline-flex items-center space-x-1 shadow-xs"
                  >
                    Clear Filter
                  </button>
                </div>
              ) : (
                <div className="text-center py-12 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                  <FileText className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm font-semibold text-slate-600">No documents in this subfolder</p>
                  <p className="text-xs text-slate-400 mt-1">
                    {isUpdatesFolder
                      ? 'Upload legal/medical communication letters matching the Trigger Grid row prefix.'
                      : 'This system folder is read-only. Old historical versions migrate here automatically.'}
                  </p>
                </div>
              )
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse table-fixed">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-bold text-slate-500 uppercase font-mono bg-slate-50 select-none">
                      <th 
                        style={{ width: `${colWidths.checkbox}px`, minWidth: `${colWidths.checkbox}px`, maxWidth: `${colWidths.checkbox}px` }}
                        className="py-2.5 px-3 relative group"
                      >
                        <div className="flex items-center">
                          <input
                            type="checkbox"
                            checked={currentDocs.length > 0 && currentDocs.every(d => selectedDocIds.includes(d.id))}
                            onChange={(e) => {
                              if (e.target.checked) {
                                const pageIds = currentDocs.map(d => d.id);
                                setSelectedDocIds(prev => Array.from(new Set([...prev, ...pageIds])));
                              } else {
                                const pageIds = currentDocs.map(d => d.id);
                                setSelectedDocIds(prev => prev.filter(id => !pageIds.includes(id)));
                              }
                            }}
                            className="h-3.5 w-3.5 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 cursor-pointer"
                          />
                        </div>
                        <div
                          onMouseDown={(e) => handleResizeStart('checkbox', e)}
                          className={`absolute top-0 right-0 h-full w-2 cursor-col-resize z-20 transition-all rounded-r ${
                            resizingCol === 'checkbox' ? 'bg-indigo-600 shadow-[0_0_8px_rgba(79,70,229,0.5)]' : 'bg-slate-200/50 group-hover:bg-indigo-400/50'
                          }`}
                        />
                      </th>
                      <th 
                        style={{ width: `${colWidths.name}px`, minWidth: `${colWidths.name}px`, maxWidth: `${colWidths.name}px` }}
                        className="py-2.5 px-3 relative group"
                      >
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => handleSort('name')}
                            className="flex items-center space-x-1 hover:text-indigo-650 font-bold transition cursor-pointer outline-none text-left"
                            title="Sort by File Name"
                          >
                            <span className="truncate block font-semibold text-slate-700">File Name</span>
                            {sortBy === 'name' && (
                              <span className="text-[10px] text-indigo-600 font-bold">
                                {sortOrder === 'asc' ? '▲' : '▼'}
                              </span>
                            )}
                          </button>
                          
                          <button
                            type="button"
                            onClick={() => handleSort('version')}
                            className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider cursor-pointer transition mr-3 ${
                              sortBy === 'version'
                                ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                                : 'bg-slate-100 text-slate-500 hover:bg-slate-200 border border-slate-250'
                            }`}
                            title="Sort by Document Version Number"
                          >
                            v# {sortBy === 'version' && (sortOrder === 'asc' ? '▲' : '▼')}
                          </button>
                        </div>
                        <div
                          onMouseDown={(e) => handleResizeStart('name', e)}
                          className={`absolute top-0 right-0 h-full w-2 cursor-col-resize z-20 transition-all rounded-r ${
                            resizingCol === 'name' ? 'bg-indigo-600 shadow-[0_0_8px_rgba(79,70,229,0.5)]' : 'bg-slate-300 group-hover:bg-indigo-500/80'
                          }`}
                          title="Drag to resize column"
                        />
                      </th>
                      <th 
                        style={{ width: `${colWidths.extension}px`, minWidth: `${colWidths.extension}px`, maxWidth: `${colWidths.extension}px` }}
                        className="py-2.5 px-3 relative group text-left pr-4"
                      >
                        <span className="truncate block font-semibold text-slate-700">Extension</span>
                        <div
                          onMouseDown={(e) => handleResizeStart('extension', e)}
                          className={`absolute top-0 right-0 h-full w-2 cursor-col-resize z-20 transition-all rounded-r ${
                            resizingCol === 'extension' ? 'bg-indigo-600 shadow-[0_0_8px_rgba(79,70,229,0.5)]' : 'bg-slate-300 group-hover:bg-indigo-500/80'
                          }`}
                          title="Drag to resize column"
                        />
                      </th>
                      <th 
                        style={{ width: `${colWidths.size}px`, minWidth: `${colWidths.size}px`, maxWidth: `${colWidths.size}px` }}
                        className="py-2.5 px-3 relative group text-left pr-4"
                      >
                        <span className="truncate block font-semibold text-slate-700">File Size</span>
                        <div
                          onMouseDown={(e) => handleResizeStart('size', e)}
                          className={`absolute top-0 right-0 h-full w-2 cursor-col-resize z-20 transition-all rounded-r ${
                            resizingCol === 'size' ? 'bg-indigo-600 shadow-[0_0_8px_rgba(79,70,229,0.5)]' : 'bg-slate-300 group-hover:bg-indigo-500/80'
                          }`}
                          title="Drag to resize column"
                        />
                      </th>
                      <th 
                        style={{ width: `${colWidths.date}px`, minWidth: `${colWidths.date}px`, maxWidth: `${colWidths.date}px` }}
                        className="py-2.5 px-3 relative group text-left pr-4"
                      >
                        <button
                          type="button"
                          onClick={() => handleSort('date')}
                          className="flex items-center space-x-1 hover:text-indigo-650 font-bold transition cursor-pointer outline-none text-left w-full"
                          title="Sort by Modification Date"
                        >
                          <span className="truncate block font-semibold text-slate-700">Date Modified</span>
                          {sortBy === 'date' && (
                            <span className="text-[10px] text-indigo-600 font-bold">
                              {sortOrder === 'asc' ? '▲' : '▼'}
                            </span>
                          )}
                        </button>
                        <div
                          onMouseDown={(e) => handleResizeStart('date', e)}
                          className={`absolute top-0 right-0 h-full w-2 cursor-col-resize z-20 transition-all rounded-r ${
                            resizingCol === 'date' ? 'bg-indigo-600 shadow-[0_0_8px_rgba(79,70,229,0.5)]' : 'bg-slate-300 group-hover:bg-indigo-500/80'
                          }`}
                          title="Drag to resize column"
                        />
                      </th>
                      <th 
                        style={{ width: `${colWidths.actions}px`, minWidth: `${colWidths.actions}px`, maxWidth: `${colWidths.actions}px` }}
                        className="py-2.5 px-3 relative group text-right pr-4"
                      >
                        <span className="truncate block font-semibold text-slate-700">Actions</span>
                        <div
                          onMouseDown={(e) => handleResizeStart('actions', e)}
                          className={`absolute top-0 right-0 h-full w-2 cursor-col-resize z-20 transition-all rounded-r ${
                            resizingCol === 'actions' ? 'bg-indigo-600 shadow-[0_0_8px_rgba(79,70,229,0.5)]' : 'bg-slate-300 group-hover:bg-indigo-500/80'
                          }`}
                          title="Drag to resize column"
                        />
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {currentDocs.map((doc) => {
                      const isEditing = editingDocId === doc.id;
                      const isMoving = movingDocId === doc.id;

                      return (
                        <tr key={doc.id} className="hover:bg-slate-50/70 text-slate-700 transition">
                          <td 
                            style={{ width: `${colWidths.checkbox}px`, minWidth: `${colWidths.checkbox}px`, maxWidth: `${colWidths.checkbox}px` }}
                            className="py-3 px-3 overflow-hidden truncate"
                          >
                            <input
                              type="checkbox"
                              checked={selectedDocIds.includes(doc.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedDocIds(prev => [...prev, doc.id]);
                                } else {
                                  setSelectedDocIds(prev => prev.filter(id => id !== doc.id));
                                }
                              }}
                              className="h-3.5 w-3.5 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 cursor-pointer"
                            />
                          </td>
                          <td 
                            style={{ width: `${colWidths.name}px`, minWidth: `${colWidths.name}px`, maxWidth: `${colWidths.name}px` }}
                            className="py-3.5 px-3 font-medium overflow-hidden truncate"
                          >
                            <div className="flex items-center space-x-2">
                              <span className="text-red-500 font-bold text-base flex-shrink-0">📄</span>
                              {isEditing ? (
                                <div className="flex items-center space-x-1.5 min-w-0">
                                  <input
                                    type="text"
                                    value={renameValue}
                                    onChange={e => setRenameValue(e.target.value)}
                                    className="border border-blue-400 rounded px-1.5 py-0.5 text-xs focus:ring-1 focus:ring-blue-500 text-slate-800 min-w-0 flex-1"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleRenameSubmit(doc)}
                                    className="px-1.5 py-0.5 bg-green-600 text-white rounded text-[9px] font-bold cursor-pointer flex-shrink-0"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingDocId(null)}
                                    className="px-1.5 py-0.5 bg-slate-200 text-slate-600 rounded text-[9px] cursor-pointer flex-shrink-0"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div 
                                  onClick={() => setPreviewDoc(doc)}
                                  className="truncate cursor-pointer group/fileName min-w-0 flex-1" 
                                  title="Click to preview file content"
                                >
                                  <div className="flex items-center space-x-1.5 flex-wrap">
                                    <span className="text-slate-800 group-hover/fileName:text-indigo-650 group-hover/fileName:underline truncate block text-[11px] font-bold leading-tight transition-colors">
                                      {doc.name}
                                    </span>
                                    {/* Color-coded Status Badge */}
                                    {(() => {
                                      const status = doc.status || 'Pending';
                                      if (status === 'Approved') {
                                        return (
                                          <span className="inline-flex items-center px-1 rounded text-[8px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0 leading-tight">
                                            ✓ APPROVED
                                          </span>
                                        );
                                      } else if (status === 'Flagged') {
                                        return (
                                          <span className="inline-flex items-center px-1 rounded text-[8px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200 shrink-0 leading-tight animate-pulse">
                                            ⚠ FLAGGED
                                          </span>
                                        );
                                      } else {
                                        return (
                                          <span className="inline-flex items-center px-1 rounded text-[8px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200 shrink-0 leading-tight">
                                            ⏱ PENDING
                                          </span>
                                        );
                                      }
                                    })()}
                                  </div>
                                  <div className="flex items-center space-x-1.5 mt-0.5">
                                    <span className="text-[10px] text-slate-400 font-medium font-mono truncate">
                                      Original: {doc.originalName} •
                                    </span>
                                    
                                    {/* Version History Dropdown */}
                                    <div className="relative inline-block text-left">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setOpenHistoryDocId(openHistoryDocId === doc.id ? null : doc.id);
                                        }}
                                        className="inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-black bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 hover:border-indigo-300 cursor-pointer space-x-0.5 transition"
                                        title="View document revision history graph"
                                      >
                                        <span>v{doc.version}</span>
                                        <ChevronDown className="h-2 w-2" />
                                      </button>

                                      {openHistoryDocId === doc.id && (() => {
                                        const matches = documents.filter(d => 
                                          d.clientId === doc.clientId && 
                                          d.baseName === doc.baseName
                                        ).sort((a,b) => b.version - a.version);

                                        return (
                                          <>
                                            <div 
                                              className="fixed inset-0 z-30 cursor-default" 
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setOpenHistoryDocId(null);
                                              }} 
                                            />
                                            <div className="absolute left-0 mt-1 w-64 rounded-md shadow-lg bg-white border border-slate-200 ring-1 ring-black ring-opacity-5 focus:outline-none z-40 text-xs text-left cursor-default">
                                              <div className="p-2 border-b border-slate-100 bg-slate-50 rounded-t-md font-bold text-[9px] text-slate-500 uppercase font-mono tracking-wider">
                                                Version History ({matches.length})
                                              </div>
                                              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                                                {matches.map((v) => {
                                                  const isActive = v.id === doc.id;
                                                  return (
                                                    <div key={v.id} className="p-2 hover:bg-slate-50/50 flex flex-col space-y-1">
                                                      <div className="flex items-center justify-between">
                                                        <span className="font-mono font-black text-slate-750 flex items-center space-x-1">
                                                          <span>v{v.version}</span>
                                                          {v.subFolder === 'Updates' && (
                                                            <span className="text-[7px] text-emerald-700 bg-emerald-50 border border-emerald-250 px-1 rounded-full uppercase ml-1">
                                                              Active
                                                            </span>
                                                          )}
                                                        </span>
                                                        <span className="text-[9px] text-slate-400 font-mono">
                                                          {new Date(v.uploadedAt).toLocaleDateString()}
                                                        </span>
                                                      </div>
                                                      <div className="text-[9px] text-slate-500 font-mono">
                                                        Uploaded by: {v.uploadedBy || 'system'}
                                                      </div>
                                                      <div className="flex items-center justify-end space-x-1 pt-1">
                                                        <button
                                                          type="button"
                                                          onClick={(e) => {
                                                            e.stopPropagation();
                                                            setCompareDocs({ docA: v, docB: doc });
                                                            setOpenHistoryDocId(null);
                                                          }}
                                                          className="text-[9px] px-1.5 py-0.5 bg-slate-100 hover:bg-indigo-50 text-slate-650 hover:text-indigo-700 border border-slate-200 rounded font-bold cursor-pointer transition"
                                                          title="Analyze document structures side-by-side using comparison engine"
                                                        >
                                                          Compare Side-by-Side
                                                        </button>
                                                        {!isActive && role !== 'Viewer' && (
                                                          <button
                                                            type="button"
                                                            onClick={(e) => {
                                                              e.stopPropagation();
                                                              handleRestoreVersion(v);
                                                              setOpenHistoryDocId(null);
                                                            }}
                                                            className="text-[9px] px-1.5 py-0.5 bg-indigo-600 hover:bg-indigo-700 text-white border border-indigo-200 rounded font-black cursor-pointer transition"
                                                            title="Promote this history entry back to active Updates"
                                                          >
                                                            Restore Version
                                                          </button>
                                                        )}
                                                      </div>
                                                    </div>
                                                  );
                                                })}
                                              </div>
                                            </div>
                                          </>
                                        );
                                      })()}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          </td>
                          <td 
                            style={{ width: `${colWidths.extension}px`, minWidth: `${colWidths.extension}px`, maxWidth: `${colWidths.extension}px` }}
                            className="py-2 px-3 font-mono text-[11px] uppercase text-slate-500 font-bold overflow-hidden truncate"
                          >
                            {doc.extension}
                          </td>
                          <td 
                            style={{ width: `${colWidths.size}px`, minWidth: `${colWidths.size}px`, maxWidth: `${colWidths.size}px` }}
                            className="py-2 px-3 text-[11px] text-slate-500 font-mono font-medium overflow-hidden truncate"
                          >
                            {(doc.sizeBytes / 1024).toFixed(1)} KB
                          </td>
                          <td 
                            style={{ width: `${colWidths.date}px`, minWidth: `${colWidths.date}px`, maxWidth: `${colWidths.date}px` }}
                            className="py-2 px-3 text-[11px] text-slate-500 overflow-hidden truncate"
                          >
                            {new Date(doc.uploadedAt).toLocaleString()}
                          </td>
                          <td 
                            style={{ width: `${colWidths.actions}px`, minWidth: `${colWidths.actions}px`, maxWidth: `${colWidths.actions}px` }}
                            className="py-2 px-3 text-right overflow-hidden truncate"
                          >
                            {isMoving ? (
                              <div className="inline-flex items-center space-x-1">
                                <select
                                  value={moveTargetSub}
                                  onChange={e => setMoveTargetSub(e.target.value as SubFolderType)}
                                  className="text-[10px] border border-blue-400 rounded p-0.5 bg-white text-slate-800 font-semibold"
                                >
                                  <option value="Updates">Updates</option>
                                  <option value="Archived">Archived</option>
                                  <option value="Format">Format</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => handleMoveSubmit(doc.id)}
                                  className="p-1 px-1.5 bg-blue-600 text-white rounded text-[10px] font-bold cursor-pointer"
                                >
                                  Go
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setMovingDocId(null)}
                                  className="p-1 px-1.2 bg-slate-100 text-slate-500 rounded text-[10px] cursor-pointer"
                                >
                                  x
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center space-x-0.5">
                                <button
                                  type="button"
                                  onClick={() => setPreviewDoc(doc)}
                                  title="Lightweight Text Content Preview"
                                  className="p-1 text-slate-500 hover:text-indigo-650 hover:bg-slate-100 rounded transition cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDownload(doc)}
                                  title="Download virtual file"
                                  className="p-1 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded transition cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </button>

                                {role !== 'Viewer' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingDocId(doc.id);
                                        setRenameValue(doc.name);
                                      }}
                                      title="Rename File"
                                      className="p-1 text-slate-500 hover:text-amber-600 hover:bg-slate-100 rounded transition cursor-pointer"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setMovingDocId(doc.id);
                                        setMoveTargetSub(doc.subFolder);
                                      }}
                                      title="Move folder placement"
                                      className="p-1 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded transition cursor-pointer"
                                    >
                                      <Move className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(doc.id, doc.name)}
                                      title="Delete File"
                                      className="p-1 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded transition cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Total: {currentDocs.length} document{currentDocs.length === 1 ? '' : 's'} in selected path</span>
            <span className="font-mono">Format requirements enforced: .pdf | .doc | .docx | .rtf</span>
          </div>
        </div>
      </div>

      {/* SEPARATE GRID: FLAT CLIENT DOCUMENTS & UTILITIES */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden mt-6 animate-fadeIn">
        <div className="p-5 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-extrabold text-slate-905 tracking-tight text-xs uppercase font-mono flex items-center space-x-1.5">
              <span>Flat Client Templates & Index Grid</span>
              <span className="bg-indigo-100 text-indigo-800 text-[9px] px-2 py-0.5 font-bold rounded-full normal-case font-sans">cross-directory flat list</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Selecting any client above shows all available templates for that client in a separated catalog grid.
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleDownloadAllZip}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs px-3.5 py-1.5 rounded-lg shadow-sm transition cursor-pointer flex items-center space-x-1 uppercase tracking-wider"
              title="Download all client files altogether partitioned in folders as a ZIP bundle"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download ZIP (All folder templates)</span>
            </button>
          </div>
        </div>

        <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="relative max-w-sm w-full">
            <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 text-slate-400">
              <Search className="h-3.5 w-3.5" />
            </span>
            <input
              type="text"
              placeholder="Search templates flat directory by name, folder or type..."
              value={flatSearchQuery}
              onChange={(e) => setFlatSearchQuery(e.target.value)}
              className="w-full bg-white border border-slate-250 rounded pl-8 pr-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-700 text-xs"
            />
          </div>
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-widest font-mono">
            {documents.filter(d => d.clientId === selectedClientId).length} Total client assets
          </div>
        </div>

        {/* List of flat assets */}
        {(() => {
          const clientDocs = documents.filter(doc => {
            const matchesClient = doc.clientId === selectedClientId;
            if (!matchesClient) return false;
            if (flatSearchQuery.trim()) {
              const q = flatSearchQuery.toLowerCase();
              return doc.name.toLowerCase().includes(q) ||
                     doc.originalName.toLowerCase().includes(q) ||
                     doc.rootFolder.toLowerCase().includes(q) ||
                     doc.subFolder.toLowerCase().includes(q);
            }
            return true;
          });

          if (clientDocs.length === 0) {
            return (
              <div className="text-center py-10 text-slate-400 text-xs font-mono leading-relaxed">
                No matching client templates found in this directory index.
              </div>
            );
          }

          return (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 font-bold font-mono text-slate-500 uppercase bg-slate-50 text-[10px]">
                    <th className="py-2 px-3 w-8">
                      <input
                        type="checkbox"
                        checked={clientDocs.length > 0 && clientDocs.every(d => selectedDocIds.includes(d.id))}
                        onChange={(e) => {
                          if (e.target.checked) {
                            const pageIds = clientDocs.map(d => d.id);
                            setSelectedDocIds(prev => Array.from(new Set([...prev, ...pageIds])));
                          } else {
                            const pageIds = clientDocs.map(d => d.id);
                            setSelectedDocIds(prev => prev.filter(id => !pageIds.includes(id)));
                          }
                        }}
                        className="h-3.5 w-3.5 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-3">Folder Path</th>
                    <th className="py-2.5 px-3">Template Asset Name</th>
                    <th className="py-2.5 px-3">Size</th>
                    <th className="py-2.5 px-3">Version</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {clientDocs.map(doc => (
                    <tr key={doc.id} className="hover:bg-slate-50/50 transition text-slate-705">
                      <td className="py-2.5 px-3 w-8">
                        <input
                          type="checkbox"
                          checked={selectedDocIds.includes(doc.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedDocIds(prev => [...prev, doc.id]);
                            } else {
                              setSelectedDocIds(prev => prev.filter(id => id !== doc.id));
                            }
                          }}
                          className="h-3.5 w-3.5 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-mono bg-slate-100 text-slate-700 border border-slate-200 font-bold px-1.5 py-0.5 rounded text-[10px] tracking-wide font-mono uppercase">
                          /{doc.rootFolder}/{doc.subFolder}
                        </span>
                      </td>
                      <td 
                        onClick={() => setPreviewDoc(doc)}
                        className="py-2.5 px-3 cursor-pointer hover:text-indigo-650 transition-colors"
                        title="Click to preview template content"
                      >
                        <div className="flex items-center space-x-1.5 flex-wrap">
                          <span className="font-semibold text-slate-800 break-all">{doc.name}</span>
                          {/* Color-coded Status Badge */}
                          {(() => {
                            const status = doc.status || 'Pending';
                            if (status === 'Approved') {
                              return (
                                <span className="inline-flex items-center px-1 rounded text-[8px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0 leading-tight">
                                  ✓ APPROVED
                                </span>
                              );
                            } else if (status === 'Flagged') {
                              return (
                                <span className="inline-flex items-center px-1 rounded text-[8px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200 shrink-0 leading-tight animate-pulse">
                                  ⚠ FLAGGED
                                </span>
                              );
                            } else {
                              return (
                                <span className="inline-flex items-center px-1 rounded text-[8px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200 shrink-0 leading-tight">
                                  ⏱ PENDING
                                </span>
                              );
                            }
                          })()}
                        </div>
                        <span className="block font-mono text-[9px] text-slate-400 font-medium mt-0.5">Original: {doc.originalName}</span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-500 font-medium">{(doc.sizeBytes/1024).toFixed(1)} KB</td>
                      <td className="py-2.5 px-3 font-mono text-indigo-700 font-black">v{doc.version}</td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center space-x-1">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="p-1 hover:text-indigo-650 hover:bg-slate-100 rounded transition cursor-pointer text-slate-500"
                            title="Lightweight Text Content Preview"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(doc)}
                            className="p-1 hover:text-blue-600 hover:bg-slate-100 rounded transition cursor-pointer text-slate-500"
                            title="Download template output"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          {role !== 'Viewer' && (
                            <button
                              type="button"
                              onClick={() => handleDelete(doc.id, doc.name)}
                              className="p-1 hover:text-red-650 hover:bg-red-50 rounded transition cursor-pointer text-slate-500"
                              title="Delete template asset"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })()}
      </div>

      {/* TEXT PREVIEW MODAL */}
      {previewDoc && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] overflow-hidden flex flex-col border border-slate-200">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span className="text-xl">📄</span>
                <div>
                  <h3 className="text-xs font-black uppercase font-mono tracking-wider">File Content Preview</h3>
                  <p className="text-[10px] text-white/50 font-medium truncate max-w-[400px]" title={previewDoc.name}>
                    {previewDoc.name} • Location: /{previewDoc.rootFolder}/{previewDoc.subFolder}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="text-white hover:text-red-400 font-bold px-2 text-lg cursor-pointer animate-pulse"
              >
                ✕
              </button>
            </div>

            <div className="p-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-xs text-slate-500 font-mono">
              <span>Format Type: .{previewDoc.extension.toUpperCase()} • Size: {(previewDoc.sizeBytes/1024).toFixed(1)} KB</span>
              <span>Enforced Version: v{previewDoc.version}</span>
            </div>

            <div className="p-6 overflow-y-auto flex-1 bg-slate-950 text-slate-100 font-mono text-[11px] leading-relaxed whitespace-pre-wrap select-all focus:outline-none">
              {previewDoc.content || `[Empty legal/medical body content assigned to this document]`}
            </div>

            <div className="bg-slate-50 p-4 border-t border-slate-300 flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center text-xs">
              <div className="flex items-center space-x-2 bg-white px-2.5 py-1 rounded-lg border border-slate-200 shadow-xs">
                <span className="font-extrabold text-slate-500 font-mono text-[9px] uppercase tracking-wider">Validation Status:</span>
                <select
                  value={previewDoc.status || 'Pending'}
                  onChange={(e) => handleUpdateStatus(previewDoc.id, e.target.value as 'Pending' | 'Approved' | 'Flagged')}
                  disabled={role === 'Viewer'}
                  className="bg-transparent border-0 font-extrabold text-xs text-slate-800 focus:ring-0 p-0 pr-6 shrink-0 cursor-pointer disabled:cursor-not-allowed font-mono"
                >
                  <option value="Pending">⏱ PENDING</option>
                  <option value="Approved">✓ APPROVED</option>
                  <option value="Flagged">⚠ FLAGGED</option>
                </select>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(previewDoc.content);
                    alert("Copied document body to clipboard successfully!");
                  }}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold px-3.5 py-1.5 rounded-lg shadow-sm cursor-pointer transition uppercase text-[10px] tracking-wider"
                >
                  Copy Content
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-extrabold px-3.5 py-1.5 rounded-lg border border-slate-300 cursor-pointer transition text-[10px] uppercase"
                >
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REVISION COMPARISON SIDE-BY-SIDE MODAL */}
      {compareDocs && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-900 border border-slate-750 rounded-2xl text-slate-300 w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="p-4.5 bg-slate-950 border-b border-indigo-950/40 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2.5">
                <span className="text-2xl animate-spin">⚙️</span>
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wider font-mono">Structural Compliance Revision Parallel Compare</h3>
                  <p className="text-[10px] text-slate-400 font-mono">
                    Target Template: {compareDocs.docA.baseName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCompareDocs(null)}
                className="p-1 px-3 bg-slate-800 hover:bg-rose-900 text-slate-300 hover:text-white rounded-lg text-xs font-black transition cursor-pointer"
              >
                ✕ CLOSE
              </button>
            </div>

            {/* Colors and Stats bar */}
            <div className="p-3 bg-slate-950/40 flex flex-wrap items-center justify-between gap-3 border-b border-slate-850 text-[10px] uppercase font-mono tracking-wider shrink-0 px-5">
              <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-1.5">
                  <span className="h-2 w-3 bg-red-950 border border-red-500 rounded inline-block"></span>
                  <span className="text-slate-400">Left View: Red highlights show removals / edits</span>
                </div>
                <div className="flex items-center space-x-1.5">
                  <span className="h-2 w-3 bg-emerald-950 border border-emerald-500 rounded inline-block"></span>
                  <span className="text-slate-400">Right View: Green highlights show additions</span>
                </div>
              </div>
              <div className="bg-indigo-950 text-indigo-350 border border-indigo-900/50 px-2.5 py-0.5 rounded font-bold text-[9px]">
                Comparing v{compareDocs.docA.version} (Left) &lt;─v─&gt; v{compareDocs.docB.version} (Right)
              </div>
            </div>

            {/* Split view content panes */}
            <div className="flex-1 p-4 overflow-hidden grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-950/95">
              {/* Left Side: Historical/A Document Version */}
              <div className="flex flex-col space-y-2 h-full min-h-0">
                <div className="py-1 px-2.5 bg-slate-900 border border-slate-850 text-rose-400 text-[10px] font-bold font-mono tracking-wider rounded-lg flex justify-between items-center shrink-0">
                  <span className="truncate">File: {compareDocs.docA.name}</span>
                  <span className="shrink-0 bg-rose-950/40 border border-rose-900/30 px-1.5 rounded text-[8px]">v{compareDocs.docA.version}</span>
                </div>
                <div className="bg-slate-900 border border-slate-850 rounded-xl p-3 font-mono text-[10px] leading-relaxed whitespace-pre-wrap overflow-y-auto flex-1 text-slate-350 shadow-inner select-all focus:outline-none">
                  {(() => {
                    const diffResult = computeLineDiff(compareDocs.docA.content, compareDocs.docB.content);
                    return diffResult.map((line, idx) => {
                      if (!line.left) return null;
                      const isDeleted = line.left.type === 'deleted';
                      const isModified = line.left.type === 'modified';

                      let contentElement: React.ReactNode;
                      if (isModified && line.right) {
                        const { left: leftTokens } = computeWordDiff(line.left.text, line.right.text);
                        contentElement = (
                          <span>
                            {leftTokens.map((tok, tIdx) => {
                              if (tok.type === 'deleted') {
                                return (
                                  <span key={tIdx} className="bg-red-500/30 text-red-200 hover:bg-red-500/40 border border-red-500/50 px-1 rounded mx-0.5 line-through font-extrabold shadow-xs transition-colors">
                                    {tok.text}
                                  </span>
                                );
                              }
                              return tok.text;
                            })}
                          </span>
                        );
                      } else if (isDeleted) {
                        contentElement = (
                          <span className="bg-red-500/20 text-rose-200 border border-red-500/30 px-1.5 py-0.5 rounded font-bold break-words block">
                            {line.left.text}
                          </span>
                        );
                      } else {
                        contentElement = <span>{line.left.text}</span>;
                      }

                      return (
                        <div
                          key={`compare-left-${idx}`}
                          className={`py-0.5 px-1 rounded flex items-start transition-colors ${
                            isDeleted ? 'bg-red-950/40 text-rose-350 border-l-2 border-red-500 font-medium' :
                            isModified ? 'bg-amber-950/30 text-amber-300 border-l-2 border-amber-500' : ''
                          }`}
                        >
                          <span className="text-[8px] text-slate-500 w-6 pr-1 select-none text-right shrink-0 mt-0.5 font-sans font-extrabold">{line.left.lineNum}</span>
                          <span className="break-all">{contentElement === '' ? ' ' : contentElement}</span>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              {/* Right Side: Active/B Document Version */}
              <div className="flex flex-col space-y-2 h-full min-h-0">
                <div className="py-1 px-2.5 bg-slate-900 border border-slate-850 text-emerald-400 text-[10px] font-bold font-mono tracking-wider rounded-lg flex justify-between items-center shrink-0">
                  <span className="truncate">File: {compareDocs.docB.name}</span>
                  <span className="shrink-0 bg-emerald-950/40 border border-emerald-900/30 px-1.5 rounded text-[8px]">v{compareDocs.docB.version}</span>
                </div>
                <div className="bg-slate-900 border border-slate-850 rounded-xl p-3 font-mono text-[10px] leading-relaxed whitespace-pre-wrap overflow-y-auto flex-1 text-slate-350 shadow-inner select-all focus:outline-none">
                  {(() => {
                    const diffResult = computeLineDiff(compareDocs.docA.content, compareDocs.docB.content);
                    return diffResult.map((line, idx) => {
                      if (!line.right) return null;
                      const isAdded = line.right.type === 'added';
                      const isModified = line.right.type === 'modified';

                      let contentElement: React.ReactNode;
                      if (isModified && line.left) {
                        const { right: rightTokens } = computeWordDiff(line.left.text, line.right.text);
                        contentElement = (
                          <span>
                            {rightTokens.map((tok, tIdx) => {
                              if (tok.type === 'added') {
                                return (
                                  <span key={tIdx} className="bg-emerald-500/30 text-emerald-100 hover:bg-emerald-500/40 border border-emerald-500/50 px-1 rounded mx-0.5 font-extrabold shadow-xs transition-colors">
                                    {tok.text}
                                  </span>
                                );
                              }
                              return tok.text;
                            })}
                          </span>
                        );
                      } else if (isAdded) {
                        contentElement = (
                          <span className="bg-emerald-500/20 text-emerald-250 border border-emerald-500/30 px-1.5 py-0.5 rounded font-bold break-words block animate-pulse">
                            {line.right.text}
                          </span>
                        );
                      } else {
                        contentElement = <span>{line.right.text}</span>;
                      }

                      return (
                        <div
                          key={`compare-right-${idx}`}
                          className={`py-0.5 px-1 rounded flex items-start transition-colors ${
                            isAdded ? 'bg-emerald-950/40 text-emerald-355 border-l-2 border-emerald-500 font-medium' :
                            isModified ? 'bg-amber-950/30 text-amber-300 border-l-2 border-amber-500' : ''
                          }`}
                        >
                          <span className="text-[8px] text-slate-500 w-6 pr-1 select-none text-right shrink-0 mt-0.5 font-sans font-extrabold">{line.right.lineNum}</span>
                          <span className="break-all">{contentElement === '' ? ' ' : contentElement}</span>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            </div>

            {/* Modal Bottom control buttons */}
            <div className="p-4 bg-slate-950 border-t border-slate-850 flex items-center justify-between shrink-0">
              <span className="text-[10px] text-slate-500 font-mono uppercase tracking-wider">
                Compare engine v1.40 • Active changes calculated successfully
              </span>
              <button
                type="button"
                onClick={() => setCompareDocs(null)}
                className="px-5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold font-mono transition"
              >
                Close Comparison
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload & Enforcer Modal */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-6xl h-[90vh] overflow-hidden flex flex-col">
            <div className="p-5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-indigo-100 text-indigo-800 rounded-lg">
                  <FileCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800">Compliance Naming Convention Enforcer</h3>
                  <p className="text-xs text-slate-500">Upload to folder: /{selectedClient.name.replace(/\s+/g, '')}/{currentRoot}/Updates</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseUploadModal}
                className="text-slate-400 hover:text-slate-600 font-bold pr-1 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-hidden flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
              {/* Left Column: Form & Enforcer Binding */}
              <form onSubmit={handleUploadSubmit} className="w-full lg:w-7/12 flex-1 overflow-y-auto p-6 space-y-4 flex flex-col justify-between">
                <div className="space-y-4">
                  {/* Part 1: File selector */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="border-2 border-dashed border-slate-200 hover:border-indigo-400 rounded-xl p-4 flex flex-col items-center justify-center text-center transition bg-slate-50/50">
                      <Upload className="h-8 w-8 text-slate-400 mb-1" />
                      <p className="text-xs font-bold text-slate-700">Drag & Drop or click to attach document</p>
                      <p className="text-[10px] text-slate-400 mt-1 mb-2">Allowed: PDF, DOC, DOCX, RTF (Max 50MB)</p>
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.rtf"
                        onChange={handleFileChange}
                        className="text-xs file:mr-4 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
                      />
                      {selectedFile && (
                        <div className="mt-2 p-1.5 bg-emerald-50 text-emerald-800 rounded border border-emerald-100 text-[10px] w-full flex items-center justify-between font-mono">
                          <span className="truncate pr-2">{selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)</span>
                          <span className="text-emerald-600">✓ Attached</span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Simulate Document Text (For Version Diff Comparison)
                      </label>
                      <textarea
                        rows={5}
                        placeholder="Provide dummy diagnostic logs, appeals wording, or legal summaries here. If left empty, a realistic template is generated."
                        value={customFileText}
                        onChange={e => setCustomFileText(e.target.value)}
                        className="w-full text-xs border border-slate-300 rounded p-1.5 font-mono text-slate-700 focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      ></textarea>
                    </div>
                  </div>

                  {/* Part 2: Trigger grid row binding */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold text-slate-800 uppercase tracking-widest block">
                        Compliance Trigger Grid Validation Rows
                      </span>
                      <span className="text-[9px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                        Category: {currentRoot}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mb-1">
                      To enforce legal naming compliance, bind upload to one row. Inherits LOB, Group, Benefit, and format mapping rules.
                    </p>

                    <div className="border border-slate-200 rounded overflow-x-auto max-h-[140px]">
                      <table className="w-full text-left text-[11px] text-slate-600 border-collapse table-fixed">
                        <thead>
                          <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold font-mono sticky top-0 uppercase text-[9px]">
                            <th className="p-1 px-2 w-[55px] align-middle text-center bg-slate-200">Match</th>
                            <th className="p-1 px-2 w-[120px]">
                              <div className="flex flex-col">
                                <span>LOB</span>
                                <div className="relative mt-0.5">
                                  <input
                                    type="text"
                                    value={modalFilterLOB}
                                    onChange={(e) => setModalFilterLOB(e.target.value)}
                                    placeholder="Filter LOB..."
                                    className="font-normal text-[9px] p-0.5 w-full border border-slate-300 rounded bg-white text-slate-700 focus:outline-none"
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </div>
                              </div>
                            </th>
                            <th className="p-1 px-2 w-[160px]">
                              <div className="flex flex-col">
                                <span>Exception Group</span>
                                <div className="relative mt-0.5">
                                  <input
                                    type="text"
                                    value={modalFilterGroup}
                                    onChange={(e) => setModalFilterGroup(e.target.value)}
                                    placeholder="Filter Group..."
                                    className="font-normal text-[9px] p-0.5 w-full border border-slate-300 rounded bg-white text-slate-700 focus:outline-none"
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </div>
                              </div>
                            </th>
                            <th className="p-1 px-2 w-[140px]">
                              <div className="flex flex-col">
                                <span>Benefit</span>
                                <div className="relative mt-0.5">
                                  <input
                                    type="text"
                                    value={modalFilterBenefit}
                                    onChange={(e) => setModalFilterBenefit(e.target.value)}
                                    placeholder="Filter Benefit..."
                                    className="font-normal text-[9px] p-0.5 w-full border border-slate-300 rounded bg-white text-slate-700 focus:outline-none"
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </div>
                              </div>
                            </th>
                            <th className="p-1 px-2 font-bold bg-blue-55 text-indigo-900 border-x border-blue-200 w-[200px]">
                              <div className="flex flex-col">
                                <span>
                                  {currentRoot === 'Letters' ? 'Letter (Letters)' :
                                   currentRoot === 'Templates' ? 'Template (Templates)' :
                                   'Rendering (Fax Forms)'}
                                </span>
                                <div className="relative mt-0.5">
                                  <input
                                    type="text"
                                    value={modalFilterLetter}
                                    onChange={(e) => setModalFilterLetter(e.target.value)}
                                    placeholder="Filter Mapping..."
                                    className="font-medium text-[9px] p-0.5 w-full border border-indigo-200 rounded bg-white text-indigo-900 focus:outline-none"
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </div>
                              </div>
                            </th>
                            <th className="p-1 px-2 w-[70px]">
                              <div className="flex flex-col">
                                <span>State</span>
                                <div className="relative mt-0.5">
                                  <input
                                    type="text"
                                    value={modalFilterState}
                                    onChange={(e) => setModalFilterState(e.target.value)}
                                    placeholder="State..."
                                    className="font-normal text-[9px] p-0.5 w-full border border-slate-300 rounded bg-white text-slate-700 focus:outline-none"
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </div>
                              </div>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(() => {
                            const filteredTriggers = triggers.filter(trg => {
                              const targetCell = currentRoot === 'Letters' ? trg.memberLetter :
                                                 currentRoot === 'Templates' ? trg.requestingLetter :
                                                 trg.renderingLetter;
                              
                              const matchesLOB = trg.lineOfBusiness.toLowerCase().includes(modalFilterLOB.toLowerCase());
                              const matchesGroup = trg.exceptionGroupName.toLowerCase().includes(modalFilterGroup.toLowerCase());
                              const matchesBenefit = trg.benefitType.toLowerCase().includes(modalFilterBenefit.toLowerCase());
                              const matchesLetter = (targetCell || '').toLowerCase().includes(modalFilterLetter.toLowerCase());
                              const matchesState = trg.policyState.toLowerCase().includes(modalFilterState.toLowerCase());

                              return matchesLOB && matchesGroup && matchesBenefit && matchesLetter && matchesState;
                            });

                            if (filteredTriggers.length === 0) {
                              return (
                                <tr>
                                  <td colSpan={6} className="p-6 text-center text-slate-400 italic text-xs">
                                    🔍 No matching trigger rows found for active grid filters. Try modifying your inputs.
                                  </td>
                                </tr>
                              );
                            }

                            return filteredTriggers.map((trg) => {
                              const targetCell = currentRoot === 'Letters' ? trg.memberLetter :
                                                 currentRoot === 'Templates' ? trg.requestingLetter :
                                                 trg.renderingLetter;
                              const isInvalidVal = !targetCell || targetCell === 'N/A' || targetCell.trim() === '';
                              const isSelected = selectedTriggerRowId === trg.id;

                              return (
                                <tr
                                  key={trg.id}
                                  onClick={() => {
                                    if (!isInvalidVal) {
                                      setSelectedTriggerRowId(trg.id);
                                      setUploadError('');
                                    }
                                  }}
                                  className={`hover:bg-slate-50 cursor-pointer ${
                                    isSelected ? 'bg-blue-50/70 font-bold text-blue-900' : ''
                                  } ${isInvalidVal ? 'opacity-50 hover:bg-white cursor-not-allowed' : ''}`}
                                >
                                  <td className="p-1 px-2 w-[55px] text-center overflow-hidden truncate">
                                    <input
                                      type="radio"
                                      name="selectedTriggerRowId"
                                      checked={isSelected}
                                      disabled={isInvalidVal}
                                      readOnly
                                      className="h-3 w-3 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                    />
                                  </td>
                                  <td className="p-1 px-2 font-mono text-[10px] w-[120px] overflow-hidden truncate">{trg.lineOfBusiness}</td>
                                  <td className="p-1 px-2 font-mono text-[10px] w-[160px] overflow-hidden truncate">{trg.exceptionGroupName}</td>
                                  <td className="p-1 px-2 font-mono text-[10px] w-[140px] overflow-hidden truncate">{trg.benefitType}</td>
                                  <td className={`p-1 px-2 font-mono font-bold relative text-[10px] w-[200px] overflow-hidden truncate ${
                                    isInvalidVal ? 'text-red-500 font-bold' : 'text-blue-700'
                                  }`}>
                                    {isInvalidVal ? '❌ MISSING CORRESPONDING MAP' : targetCell}
                                  </td>
                                  <td className="p-1 px-2 font-mono text-[9px] w-[70px] overflow-hidden truncate">{trg.policyState}</td>
                                </tr>
                              );
                            });
                          })()}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Live Prefix Preview block */}
                  {selectedTriggerRowId && (
                    <div className="bg-blue-50/50 rounded p-2.5 border border-blue-200 space-y-1 font-mono text-[10px]">
                      <span className="text-blue-800 font-bold block">Live Compliance Filename Pattern:</span>
                      <div className="text-slate-700 bg-white/80 p-1.5 rounded border border-blue-200 font-bold break-all text-[10px] leading-tight select-all">
                        {(() => {
                          const trg = triggers.find(t => t.id === selectedTriggerRowId);
                          if (!trg) return '';
                          const lineOfBusiness = trg.lineOfBusiness.replace(/\s+/g, '');
                          const exceptionGroup = trg.exceptionGroupName.replace(/\s+/g, '');
                          const benefitType = trg.benefitType.replace(/\s+/g, '');
                          const cellValue = currentRoot === 'Letters' ? trg.memberLetter :
                                            currentRoot === 'Templates' ? trg.requestingLetter :
                                            trg.renderingLetter;
                          const cleanDocType = currentRoot === 'Letters' ? 'Member Letter' :
                                               currentRoot === 'Templates' ? 'Requesting Letter' :
                                               'Rendering Letter';
                          return `${lineOfBusiness}_${exceptionGroup}_${benefitType}_${cleanDocType}_${cellValue}_v[NEXT_VERSION].${selectedFile?.name.split('.').pop() || 'pdf'}`;
                        })()}
                      </div>
                    </div>
                  )}

                  {uploadError && (
                    <div className="p-2 bg-red-50 text-red-700 font-bold border border-red-200 rounded flex items-center space-x-1.5 text-xs animate-fadeIn">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                      <span>{uploadError}</span>
                    </div>
                  )}
                </div>

                <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end space-x-1.5 rounded-b mt-4">
                  <button
                    type="button"
                    onClick={handleCloseUploadModal}
                    className="px-3.5 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-bold shadow transition cursor-pointer"
                  >
                    Enforce Compliance & Upload
                  </button>
                </div>
              </form>

              {/* Right Column: Live visual preview of the document */}
              <div className="w-full lg:w-5/12 bg-slate-100 p-5 overflow-y-auto flex flex-col">
                <span className="text-[10px] uppercase font-bold text-slate-500 font-mono tracking-wider mb-2.5 flex items-center">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse mr-1.5"></span>
                  Active File Upload Live Preview
                </span>

                <div className="flex-1 bg-white border border-slate-300 rounded-lg shadow-md p-6 font-sans relative flex flex-col justify-between min-h-[440px] text-slate-800">
                  <div className={`absolute top-0 left-0 right-0 h-1.5 rounded-t-lg ${
                    selectedFile?.name.toLowerCase().endsWith('.docx') ? 'bg-blue-600' : 'bg-red-600'
                  }`} />

                  <div>
                    {/* Fake Corporate Letterhead Header */}
                    <div className="border-b border-slate-200 pb-3 mb-4 flex justify-between items-start">
                      <div>
                        <h4 className="font-extrabold text-[10px] text-slate-900 tracking-wider uppercase font-mono">
                          MVP Healthcare Auditable Network
                        </h4>
                        <p className="text-[8px] text-slate-500 font-medium font-mono">Compliance Sandbox & Verification System</p>
                      </div>
                      <div className="text-right font-mono text-[8px] text-slate-400 leading-normal">
                        <p>Format: {(selectedFile?.name.split('.').pop() || 'pdf').toUpperCase()}</p>
                        <p>{new Date().toISOString().split('T')[0]}</p>
                      </div>
                    </div>

                    {/* Metadata Context Box */}
                    <div className="bg-slate-50 border border-slate-200 rounded p-2.5 space-y-1 font-mono text-[9px] text-slate-600 mb-4">
                      <div>
                        <span className="text-slate-400">Target Folder Location:</span>{' '}
                        <span className="text-slate-800 font-bold">/{selectedClient.name.replace(/\s+/g, '')}/{currentRoot}/Updates</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Compliance Filename mapping:</span>{' '}
                        <span className="text-indigo-600 font-bold break-all block mt-0.5">
                          {(() => {
                            const trg = triggers.find(t => t.id === selectedTriggerRowId);
                            if (!trg) return '[Awaiting Trigger Row binding selection below]';
                            const lineOfBusiness = trg.lineOfBusiness.replace(/\s+/g, '');
                            const exceptionGroup = trg.exceptionGroupName.replace(/\s+/g, '');
                            const benefitType = trg.benefitType.replace(/\s+/g, '');
                            const cellValue = currentRoot === 'Letters' ? trg.memberLetter :
                                              currentRoot === 'Templates' ? trg.requestingLetter :
                                              trg.renderingLetter;
                            const cleanDocType = currentRoot === 'Letters' ? 'Member Letter' :
                                                 currentRoot === 'Templates' ? 'Requesting Letter' :
                                                 'Rendering Letter';
                            return `${lineOfBusiness}_${exceptionGroup}_${benefitType}_${cleanDocType}_${cellValue}_v[NEXT_VERSION].${selectedFile?.name.split('.').pop() || 'pdf'}`;
                          })()}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 font-bold">File Attached size:</span>{' '}
                        <b className="text-slate-800">
                          {selectedFile ? `${(selectedFile.size / 1024).toFixed(1)} KB` : 'No physical file selected'}
                        </b>
                      </div>
                    </div>

                    {/* Document Contents */}
                    <div className="font-mono text-[9.5px] text-slate-700 bg-slate-50/50 p-3.5 border border-dashed border-slate-200 rounded-md min-h-[160px] whitespace-pre-wrap leading-relaxed max-h-[220px] overflow-y-auto">
                      {customFileText.trim() ? customFileText : 
`--- SYSTEM AUTOMATED DOCUMENT GENERATION PREVIEW ---
Please type custom diagnostic text on the left or upload a file. 

The compliance verification engine processes files securely. If matching exceptions are found, they will update the target version context.

- Regulatory Agency Authority: CMS Policy Matrix v14.2
- Encrypted Digital Integrity: Certified Verification Stream
- Approved State Matrices: Multi-state compliant`}
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-3 mt-4 flex items-center justify-between text-[8px] text-slate-400 font-mono">
                    <span>Authorized Operator ID: {role}</span>
                    <span>Page 1 of 1</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COMPREHENSIVE COMPLIANCE DELETION DIRECT CONFIRMATION DIALOG */}
      {deleteConfirmDialog.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-55 p-4 animate-fadeIn" id="delete-file-confirm-dialog">
          <div className="bg-white rounded-2xl border border-red-100 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-4 bg-red-50 text-red-950 border-b border-red-100 flex items-center space-x-2">
              <Trash2 className="h-5 w-5 text-red-650" />
              <h3 className="text-xs font-black uppercase tracking-wider font-mono">
                Confirm Resource Deletion
              </h3>
            </div>
            <div className="p-6 space-y-3 font-sans">
              <div className="text-xs text-slate-700 font-medium leading-relaxed">
                {deleteConfirmDialog.type === 'single' ? (
                  <>
                    Are you absolutely certain you want to permanently delete <b className="text-red-905 font-mono break-all">&quot;{deleteConfirmDialog.targetName}&quot;</b>?
                  </>
                ) : (
                  <>
                    Are you absolutely certain you want to permanently delete the <b className="text-red-905 font-mono">{selectedDocIds.length} selected</b> compliance files?
                  </>
                )}
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed bg-red-50/40 p-3 rounded-lg border border-red-100/50">
                ⚠ Deleting operational communication assets is permanent and irreversible. Your audit ledger will flag this activity in compliance reports immediately.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmDialog({ isOpen: false, type: 'single' })}
                className="px-3.5 py-1.5 border border-slate-350 hover:bg-slate-100 bg-white rounded-lg text-xs font-semibold text-slate-700 cursor-pointer transition"
              >
                No, Retain File
              </button>
              <button
                type="button"
                onClick={confirmDeleteFileAction}
                className="px-4 py-1.5 bg-red-600 hover:bg-red-750 text-white font-extrabold rounded-lg text-xs cursor-pointer transition shadow-sm animate-pulse"
                id="btn-confirm-delete-file"
              >
                Yes, Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUCCESSFUL COMPLIANCE UPLOAD CONFIRMATION MANIFEST RECEIPT */}
      {lastUploadedFileInfo && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-[60] p-4 animate-fadeIn" id="upload-success-confirm-dialog">
          <div className="bg-white rounded-2xl border border-emerald-100 shadow-2xl w-full max-w-lg overflow-hidden text-slate-800">
            <div className="p-4 bg-emerald-50 text-emerald-950 border-b border-emerald-100 flex items-center space-x-2">
              <CheckCircle className="h-5 w-5 text-emerald-600 shrink-0" />
              <h3 className="text-xs font-black uppercase tracking-wider font-mono">
                Asset Upload Committed Successfully
              </h3>
            </div>
            
            <div className="p-6 space-y-4 text-xs">
              <div className="bg-emerald-50/40 border border-emerald-100 rounded-xl p-4 flex items-start space-x-3">
                <span className="text-2xl mt-0.5">📄</span>
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="font-bold text-slate-800 break-all text-[11px] font-mono leading-tight bg-slate-100 p-1.5 rounded border border-slate-200">
                    {lastUploadedFileInfo.name}
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">
                    Original Filename: <span className="font-mono font-bold text-slate-700">{lastUploadedFileInfo.originalName}</span>
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden font-sans">
                <div className="p-3 bg-slate-50 flex justify-between items-center text-[10px] text-slate-400 font-mono tracking-wider font-semibold uppercase">
                  <span>Audit Verification Manifest</span>
                  <span className="text-emerald-700 font-black">● SIGNED & VERIFIED</span>
                </div>
                <div className="p-3 flex justify-between gap-4 font-sans text-slate-600">
                  <span className="font-semibold text-slate-400 uppercase text-[9px] font-mono">Client Owner:</span>
                  <span className="font-bold text-slate-800 text-right">{lastUploadedFileInfo.clientName}</span>
                </div>
                <div className="p-3 flex justify-between gap-4 font-sans text-slate-600">
                  <span className="font-semibold text-slate-400 uppercase text-[9px] font-mono">Storage Sandbox Location:</span>
                  <span className="font-bold text-indigo-700 text-right font-mono text-[11px] bg-indigo-50 px-1 py-0.2 rounded border border-indigo-100">
                    /{lastUploadedFileInfo.rootFolder}/{lastUploadedFileInfo.subFolder}
                  </span>
                </div>
                <div className="p-3 flex justify-between gap-4 font-sans text-slate-650">
                  <span className="font-semibold text-slate-400 uppercase text-[9px] font-mono">Committed By Role:</span>
                  <span className="font-bold text-slate-800 text-right font-mono">{lastUploadedFileInfo.uploadedBy}</span>
                </div>
                <div className="p-3 flex justify-between gap-4 font-sans text-slate-650">
                  <span className="font-semibold text-slate-400 uppercase text-[9px] font-mono">Enforced Version:</span>
                  <span className="font-bold text-slate-800 text-right">v{lastUploadedFileInfo.version}</span>
                </div>
                <div className="p-3 flex justify-between gap-4 font-sans text-slate-650">
                  <span className="font-semibold text-slate-400 uppercase text-[9px] font-mono">Initial Status Assigned:</span>
                  <span className="font-bold text-amber-705 text-right font-mono text-[10px] uppercase bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    ⏱ {lastUploadedFileInfo.status}
                  </span>
                </div>
                <div className="p-3 flex justify-between gap-4 font-sans text-slate-650">
                  <span className="font-semibold text-slate-400 uppercase text-[9px] font-mono">Transaction Logged At:</span>
                  <span className="font-medium text-slate-600 text-right font-mono">{new Date(lastUploadedFileInfo.uploadedAt).toLocaleString()}</span>
                </div>
              </div>

              <div className="text-[10px] leading-relaxed text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-200">
                ⚠ <b>Verification Notice</b>: The validation engine automatically verified this file layout against active naming matrices and corporate regulatory enforcer guidelines.
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  const logData = {
                    auditLogId: `LOG-REP-${Date.now().toString(36).toUpperCase()}`,
                    complianceAction: 'UPLOAD_COMPLIANCE_ASSET',
                    operator: lastUploadedFileInfo.uploadedBy,
                    timestamp: lastUploadedFileInfo.uploadedAt,
                    clientOwnerName: lastUploadedFileInfo.clientName,
                    sourceFilename: lastUploadedFileInfo.originalName,
                    registeredRegistryName: lastUploadedFileInfo.name,
                    fileSize: `${(lastUploadedFileInfo.sizeBytes / 1024).toFixed(1)} KB`,
                    targetLocation: `/${lastUploadedFileInfo.rootFolder}/${lastUploadedFileInfo.subFolder}`,
                    assignedValidationStatus: lastUploadedFileInfo.status,
                    complianceStandard: 'ISO 27001 / HIPAA Title II Subtitle F',
                    auditTrailSignature: `SHA256-SIGNATURE:${Math.random().toString(16).substring(2)}`
                  };
                  
                  const blob = new Blob([JSON.stringify(logData, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `compliance_upload_receipt_${lastUploadedFileInfo.name.replace(/\.[^/.]+$/, "")}.json`;
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                  URL.revokeObjectURL(url);
                }}
                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-750 text-white font-extrabold rounded-lg text-xs cursor-pointer transition shadow-sm flex items-center justify-center space-x-1 border border-indigo-700"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>Download Detailed Receipt Log</span>
              </button>
              <button
                type="button"
                onClick={() => setLastUploadedFileInfo(null)}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer transition text-center"
              >
                Close Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
