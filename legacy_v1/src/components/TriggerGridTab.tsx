import React, { useState, useMemo, useEffect } from 'react';
import { TriggerRow, TemplateOperationalRow, UserRole } from '../types';
import { INITIAL_TRIGGERS, INITIAL_OPERATIONAL_ROW } from '../data/initialData';
import { getDocumentBlob } from '../utils/fileGenerator';
import {
  Download,
  Upload,
  Search,
  Filter,
  Plus,
  Trash2,
  ListRestart,
  CheckCircle,
  AlertCircle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Sliders,
  Check,
  Edit,
  Database,
  Columns,
  Sparkles,
  Info,
  Layers,
  Edit2,
  Eye,
} from 'lucide-react';

interface TriggerGridTabProps {
  triggers: TriggerRow[];
  onUpdateTriggers: (rows: TriggerRow[]) => void;
  operationalRows: TemplateOperationalRow[];
  onUpdateOperationalRows: (rows: TemplateOperationalRow[]) => void;
  role: UserRole;
  onResetAllPresets?: () => void;
}

// Allowed columns configuration
interface ColumnMeta {
  key: string;
  label: string;
  category: 'core' | 'operational';
  options?: string[]; // Dropdown options if applicable for inline edit
}

const SHEET2_COLS: ColumnMeta[] = [
  { key: 'lineOfBusiness', label: 'Line of Business', category: 'core', options: ['Commercial', 'Commercial & Exchange', 'Essential Plan', 'Medicare', 'Medicaid', 'Medicare-DSNP'] },
  { key: 'exceptionGroupName', label: 'Exception Group Name', category: 'core' },
  { key: 'benefitType', label: 'Benefit Type', category: 'core', options: ['Medical', 'Pharmacy', 'Medical & Pharmacy'] },
  { key: 'policyState', label: 'Policy State', category: 'core', options: ['NY', 'VT', '<> VT', 'ANY'] },
  { key: 'drugName', label: 'Drug Name', category: 'core' },
  { key: 'renderingProviderNetwork', label: 'Provider Net Check', category: 'core', options: ['Y', 'N', 'ANY'] },
  { key: 'preferredLanguage', label: 'Preferred Language', category: 'core', options: ['English', 'Spanish', 'ANY'] },
  { key: 'entityType', label: 'Entity Type', category: 'core', options: ['Rendering', 'Member', 'Both', 'N/A', 'ANY'] },
  { key: 'requestCategory', label: 'Request Category', category: 'core' },
  { key: 'stackingAppealDocument', label: 'Stacking Appeals', category: 'core' },
  { key: 'memberLetter', label: 'Member Letter', category: 'core' },
  { key: 'requestingLetter', label: 'Requesting Letter', category: 'core' },
  { key: 'renderingLetter', label: 'Rendering Letter', category: 'core' },
];

const SHEET1_COLS: ColumnMeta[] = [
  { key: 'mvpLetterName', label: 'MVP Letter Name', category: 'operational' },
  { key: 'lineOfBusiness', label: 'Line of Business', category: 'operational', options: ['Medicaid', 'Medicare', 'Commercial', 'Medicare-DSNP'] },
  { key: 'recipientVersion', label: 'Recipient/Version', category: 'operational', options: ['Member cc: Requesting Provider', 'Member, no cc', 'Member and Provider', 'Provider', 'Member , Provider', 'Both'] },
  { key: 'letterTypeStatus', label: 'Letter Type (Status)', category: 'operational' },
  { key: 'triggerRequired', label: 'Trigger Required', category: 'operational', options: ['Yes', 'No'] },
  { key: 'language', label: 'Language', category: 'operational', options: ['English', 'Spanish', 'ANY'] },
  { key: 'state', label: 'State', category: 'operational', options: ['NY', 'Any', 'NE VT'] },
  { key: 'keywordRule', label: 'Keyword Rule/Details', category: 'operational' },
  { key: 'dropdownReasons', label: 'Drop Down Reasons', category: 'operational', options: ['Yes', 'No'] },
  { key: 'notes', label: 'Observations / Notes', category: 'operational' },
];

function deduplicateColumns(cols: ColumnMeta[]): ColumnMeta[] {
  const seenKeys = new Set<string>();
  const deduped: ColumnMeta[] = [];
  for (const col of cols) {
    let baseKey = col.key;
    let finalKey = baseKey;
    let suffix = 2;
    while (seenKeys.has(finalKey)) {
      finalKey = `${baseKey}_${suffix}`;
      suffix++;
    }
    seenKeys.add(finalKey);
    deduped.push({
      ...col,
      key: finalKey,
    });
  }
  return deduped;
}

export default function TriggerGridTab({
  triggers,
  onUpdateTriggers,
  operationalRows,
  onUpdateOperationalRows,
  role,
  onResetAllPresets,
}: TriggerGridTabProps) {
  // Current active sheet / tab: 'mappings' (Sheet 2) or 'operational' (Sheet 1)
  const [activeSheet, setActiveSheet] = useState<'mappings' | 'operational'>('mappings');

  // Filters & Page settings
  const [search, setSearch] = useState('');
  const [columnFilters, setColumnFilters] = useState<{ [key: string]: string }>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // States for custom Column Filter Panel display
  const [maxFilterFields, setMaxFilterFields] = useState<number>(4);
  const [selectedFilterColumns, setSelectedFilterColumns] = useState<string[]>([]);
  const [showFilterColsCustomizer, setShowFilterColsCustomizer] = useState(false);

  // Sorting
  const [sortField, setSortField] = useState<string>('lineOfBusiness');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Dynamic stateful columns schemas
  const [schemaSheet2, setSchemaSheet2] = useState<ColumnMeta[]>(() => {
    const saved = localStorage.getItem('schemaSheet2');
    const cols = saved ? JSON.parse(saved) : SHEET2_COLS;
    // Enforce Line of Business label and position at index 0
    const fixedCols = cols.map((c: any) => {
      if (c.key === 'lineOfBusiness') {
        return { ...c, label: 'Line of Business' };
      }
      return c;
    });
    const lobIndex = fixedCols.findIndex((c: any) => c.key === 'lineOfBusiness');
    if (lobIndex > 0) {
      const [lobCol] = fixedCols.splice(lobIndex, 1);
      fixedCols.unshift(lobCol);
    } else if (lobIndex === -1) {
      fixedCols.unshift({ key: 'lineOfBusiness', label: 'Line of Business', category: 'core', options: ['Commercial', 'Commercial & Exchange', 'Essential Plan', 'Medicare', 'Medicaid', 'Medicare-DSNP'] });
    }
    return deduplicateColumns(fixedCols);
  });

  const [schemaSheet1, setSchemaSheet1] = useState<ColumnMeta[]>(() => {
    const saved = localStorage.getItem('schemaSheet1');
    const cols = saved ? JSON.parse(saved) : SHEET1_COLS;
    // Enforce Line of Business label and position at index 1
    const fixedCols = cols.map((c: any) => {
      if (c.key === 'lineOfBusiness') {
        return { ...c, label: 'Line of Business' };
      }
      return c;
    });
    const lobIndex = fixedCols.findIndex((c: any) => c.key === 'lineOfBusiness');
    if (lobIndex > 1) {
      const [lobCol] = fixedCols.splice(lobIndex, 1);
      fixedCols.splice(1, 0, lobCol); // put it back at standard index 1 or unshift to top
    }
    return deduplicateColumns(fixedCols);
  });

  // Load and sync compliance documents from localStorage for Letter hyperlinks lookup
  const [docsList, setDocsList] = useState<any[]>([]);
  useEffect(() => {
    const syncDocs = () => {
      try {
        const saved = localStorage.getItem('compliance_documents');
        if (saved) setDocsList(JSON.parse(saved));
      } catch (err) {
        console.error(err);
      }
    };
    syncDocs();
    window.addEventListener('storage', syncDocs);
    return () => window.removeEventListener('storage', syncDocs);
  }, []);

  // Inline preview and creation simulation triggers
  const [embeddedPreviewDoc, setEmbeddedPreviewDoc] = useState<any | null>(null);
  const [simulateLetterName, setSimulateLetterName] = useState<string>('');

  // Dropdown multiple columns display selector options
  const [showDropdownSelector, setShowDropdownSelector] = useState(false);

  // Custom Filter State
  const [filterLOB, setFilterLOB] = useState('');
  const [filterState, setFilterState] = useState('');

  // Column Visibility state (keyed by column key)
  const [visibleCols, setVisibleCols] = useState<{ [key: string]: boolean }>({
    // Sheet 2 Defaults
    lineOfBusiness: true,
    exceptionGroupName: true,
    benefitType: true,
    policyState: true,
    drugName: true,
    renderingProviderNetwork: true,
    preferredLanguage: true,
    entityType: true,
    requestCategory: true,
    stackingAppealDocument: true,
    memberLetter: true,
    requestingLetter: true,
    renderingLetter: true,
    // Sheet 1 Defaults
    mvpLetterName: true,
    recipientVersion: true,
    letterTypeStatus: true,
    triggerRequired: true,
    language: true,
    state: true,
    keywordRule: true,
    dropdownReasons: true,
    notes: true,
  });

  // Dynamic Editing configuration
  const [isEditingEnabled, setIsEditingEnabled] = useState(true);
  const [editingCell, setEditingCell] = useState<{ rowId: string; colKey: string } | null>(null);
  const [editingValue, setEditingValue] = useState<string>('');

  // Dropdown panel for column customizer toggle
  const [showConfigPanel, setShowConfigPanel] = useState(false);

  // Mass bulk update state
  const [bulkColKey, setBulkColKey] = useState<string>('');
  const [bulkValue, setBulkValue] = useState<string>('');
  const [bulkMsg, setBulkMsg] = useState<string>('');

  // Modals for inserting rows
  const [isAddMappingOpen, setIsAddMappingOpen] = useState(false);
  const [isAddOperationalOpen, setIsAddOperationalOpen] = useState(false);

  // custom deletion modal state
  const [deleteDialog, setDeleteDialog] = useState<{
    isOpen: boolean;
    rowId: string | null;
  }>({
    isOpen: false,
    rowId: null,
  });

  // New Mappings Form values
  const [newMapping, setNewMapping] = useState<Omit<TriggerRow, 'id'>>({
    lineOfBusiness: 'Commercial',
    exceptionGroupName: '',
    benefitType: 'Medical',
    policyState: 'NY',
    drugName: 'N/A',
    renderingProviderNetwork: 'ANY',
    preferredLanguage: 'English',
    entityType: 'Rendering',
    requestCategory: 'ANY',
    stackingAppealDocument: 'N/A',
    memberLetter: '',
    requestingLetter: '',
    renderingLetter: '',
  });

  // New Operational Form values
  const [newOperational, setNewOperational] = useState<Omit<TemplateOperationalRow, 'id'>>({
    mvpLetterName: '',
    lineOfBusiness: 'Medicaid',
    recipientVersion: 'Member cc: Requesting Provider',
    letterTypeStatus: 'Combo',
    triggerRequired: 'No',
    language: 'English',
    state: 'Any',
    keywordRule: 'N/A',
    dropdownReasons: 'No',
    notes: '',
  });

  const [importStatus, setImportStatus] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Reset page when shifting sheets
  const handleSheetShift = (sheet: 'mappings' | 'operational') => {
    setActiveSheet(sheet);
    setSearch('');
    setFilterLOB('');
    setFilterState('');
    setColumnFilters({});
    setSortField(sheet === 'operational' ? 'mvpLetterName' : 'lineOfBusiness');
    setCurrentPage(1);
    setEditingCell(null);
    setBulkColKey('');
    setBulkValue('');
    setBulkMsg('');
  };

  // Switch column visibility toggle
  const toggleColVisibility = (key: string) => {
    setVisibleCols((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Sort function helper
  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Determine actual columns list
  const activeColsList = useMemo(() => {
    return activeSheet === 'mappings' ? schemaSheet2 : schemaSheet1;
  }, [activeSheet, schemaSheet2, schemaSheet1]);

  // Filters setup
  const processedRows = useMemo(() => {
    const q = search.toLowerCase().trim();

    if (activeSheet === 'mappings') {
      let data = [...triggers];

      if (q) {
        data = data.filter((row: any) =>
          activeColsList.some((col) => {
            const val = (row[col.key] || '').toString().toLowerCase();
            return val.includes(q);
          })
        );
      }

      if (filterLOB) {
        data = data.filter((row) => row.lineOfBusiness === filterLOB);
      }
      if (filterState) {
        data = data.filter((row) => row.policyState === filterState);
      }

      // Apply Column-Specific Filters (all fields text filter)
      Object.entries(columnFilters).forEach(([colKey, filterVal]) => {
        if (filterVal) {
          const matchVal = (filterVal as string).toLowerCase().trim();
          data = data.filter((row: any) => {
            const rowVal = (row[colKey] || '').toString().toLowerCase();
            return rowVal.includes(matchVal);
          });
        }
      });

      // Sort
      if (sortField) {
        data.sort((a: any, b: any) => {
          const valA = (a[sortField] || '').toString().toLowerCase();
          const valB = (b[sortField] || '').toString().toLowerCase();
          if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
          if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
          return 0;
        });
      }
      return data;
    } else {
      let data = [...operationalRows];

      if (q) {
        data = data.filter((row: any) =>
          activeColsList.some((col) => {
            const val = (row[col.key] || '').toString().toLowerCase();
            return val.includes(q);
          })
        );
      }

      if (filterLOB) {
        data = data.filter((row) => row.lineOfBusiness === filterLOB);
      }
      if (filterState) {
        data = data.filter((row) => row.state === filterState);
      }

      // Apply Column-Specific Filters (all fields text filter)
      Object.entries(columnFilters).forEach(([colKey, filterVal]) => {
        if (filterVal) {
          const matchVal = (filterVal as string).toLowerCase().trim();
          data = data.filter((row: any) => {
            const rowVal = (row[colKey] || '').toString().toLowerCase();
            return rowVal.includes(matchVal);
          });
        }
      });

      // Sort
      if (sortField) {
        data.sort((a: any, b: any) => {
          const valA = (a[sortField] || '').toString().toLowerCase();
          const valB = (b[sortField] || '').toString().toLowerCase();
          if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
          if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
          return 0;
        });
      }
      return data;
    }
  }, [triggers, operationalRows, activeSheet, search, sortField, sortDirection, filterLOB, filterState, columnFilters]);

  // Paginated Rows
  const paginatedRows = useMemo(() => {
    const startIdx = (currentPage - 1) * pageSize;
    return processedRows.slice(startIdx, startIdx + pageSize);
  }, [processedRows, currentPage, pageSize]);

  const totalPages = Math.max(Math.ceil(processedRows.length / pageSize), 1);

  // Letter hyperlink lookup click handler
  const handleLetterHyperlinkClick = (letterVal: string) => {
    const cleanVal = (letterVal || '').trim().toLowerCase();
    if (!cleanVal || cleanVal === 'n/a' || cleanVal === 'any') return;

    // Search doc by name match
    const found = docsList.find((d: any) => {
      const docName = d.name.toLowerCase();
      return docName.includes(cleanVal) || cleanVal.includes(docName);
    });

    if (found) {
      setEmbeddedPreviewDoc(found);
    } else {
      setSimulateLetterName(letterVal);
    }
  };

  const handleSimulateDocument = (ext: 'pdf' | 'docx' = 'pdf') => {
    try {
      const saved = localStorage.getItem('compliance_documents');
      const currentDocs = saved ? JSON.parse(saved) : [];

      const cleanName = simulateLetterName.toLowerCase().endsWith(`.${ext}`) ? simulateLetterName : `${simulateLetterName}.${ext}`;

      const seedContent = ext === 'pdf' ? 
`[SYSTEM REGULATORY COMPLIANCE REPORT]
-----------------------------------------
DOCUMENT IDENTIFIER: ${simulateLetterName}
FORMAT PROTOCOL: PORTABLE DOCUMENT SPECIFICATION (PDF)
STATUS: ENFORCED & AUDITED (PASS)

This official regulatory report represents an active compliance-bound document. Under CMS naming conventions, this template has been auto-enforced by binding its file name schema onto Trigger Matrix rows.

PROVISIONS & EXCEPTIONS:
Wording deviations within standard tolerances. No secondary violations detected.
Validated in this workspace as clean and acceptable for next audit filing.

- AUTHORIZED VERSION: v1.0
- HARD INTEGRITY CHECK: PASS
- FILE STAGE: OPERATIONS BINDER`
:
`[OFFICE COMPLIANCE WORD TEMPLATE - EDITABLE]
-----------------------------------------
DOCUMENT EXPORT: ${simulateLetterName}
OFFICE OPEN XML DOCUMENT SPECIFICATION (DOCX)
STATUS: EDITABLE PRESET TEMPLATE (ACTIVE)

This Microsoft Word template document holds compliance exception wording rules. All headings, bullet matrices, and legal disclaimers have been fully mapped according to standard CMS local layouts.

REVISION RULES:
Changes to this DOCX template automatically trigger the diff engine in real-time. Use only official Microsoft Word style headings to prevent parser errors in core workflow systems.

- TEMPLATE STAMP: v1.0
- FORMAT BINDING: TRUE
- LAYOUT: Standard Memo Margins (MS Word Normal)`;

      const newDoc = {
        id: `gen-sim-${Date.now()}`,
        clientId: 'cli-01', // Bind default client
        name: cleanName,
        originalName: `Generated_${simulateLetterName}.${ext}`,
        extension: ext,
        sizeBytes: ext === 'pdf' ? 24800 : 31250,
        uploadedAt: new Date().toISOString(),
        uploadedBy: 'Compliance Direct-Link Generator',
        rootFolder: activeSheet === 'mappings' ? 'Letters' : 'Templates',
        subFolder: 'Operations',
        version: 1,
        content: seedContent
      };

      const updated = [newDoc, ...currentDocs];
      localStorage.setItem('compliance_documents', JSON.stringify(updated));
      alert(`Success: Seeded virtual legal document "${newDoc.name}" into your Repository directory (Operations folder) via offline synchronization. Clicking it now will render it immediately.`);
      
      // Update local state to reflect list sync
      setDocsList(updated);
      setSimulateLetterName('');
      setEmbeddedPreviewDoc(newDoc);
    } catch (err: any) {
      alert('Error simulating compliance template: ' + err.message);
    }
  };

  // Cell single click / edit activator
  const handleCellClick = (rowId: string, colKey: string, currentValue: string) => {
    if (!isEditingEnabled || role === 'Viewer') return;
    // Prevent bringing up editor for letter keys if the text clicked is a letter url
    setEditingCell({ rowId, colKey });
    setEditingValue(currentValue || '');
  };

  // Commit Cell Change
  const commitCellEdit = () => {
    if (!editingCell) return;
    const { rowId, colKey } = editingCell;

    if (activeSheet === 'mappings') {
      const updated = triggers.map((r) => {
        if (r.id === rowId) {
          return { ...r, [colKey]: editingValue };
        }
        return r;
      });
      onUpdateTriggers(updated);
    } else {
      const updated = operationalRows.map((r) => {
        if (r.id === rowId) {
          return { ...r, [colKey]: editingValue };
        }
        return r;
      });
      onUpdateOperationalRows(updated);
    }
    setEditingCell(null);
  };

  // Rollout Bulk Update for entire filtered rows
  const handleBulkUpdateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkColKey || role === 'Viewer') return;

    const count = processedRows.length;
    if (count === 0) {
      setBulkMsg('No filtered rows are active to apply the update.');
      return;
    }

    if (activeSheet === 'mappings') {
      const activeIds = new Set(processedRows.map((r) => r.id));
      const updated = triggers.map((r) => {
        if (activeIds.has(r.id)) {
          return { ...r, [bulkColKey]: bulkValue };
        }
        return r;
      });
      onUpdateTriggers(updated);
    } else {
      const activeIds = new Set(processedRows.map((r) => r.id));
      const updated = operationalRows.map((r) => {
        if (activeIds.has(r.id)) {
          return { ...r, [bulkColKey]: bulkValue };
        }
        return r;
      });
      onUpdateOperationalRows(updated);
    }

    setBulkMsg(`Successfully updated column "${bulkColKey}" across all ${count} active filtered records.`);
    setTimeout(() => setBulkMsg(''), 5500);
  };

  // Add Mapping submit
  const handleAddMappingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rowObj: TriggerRow = {
      id: `trg-custom-${Date.now()}`,
      ...newMapping,
    };
    onUpdateTriggers([...triggers, rowObj]);
    setIsAddMappingOpen(false);
    // Reset
    setNewMapping({
      lineOfBusiness: 'Commercial',
      exceptionGroupName: '',
      benefitType: 'Medical',
      policyState: 'NY',
      drugName: 'N/A',
      renderingProviderNetwork: 'ANY',
      preferredLanguage: 'English',
      entityType: 'Rendering',
      requestCategory: 'ANY',
      stackingAppealDocument: 'N/A',
      memberLetter: '',
      requestingLetter: '',
      renderingLetter: '',
    });
  };

  // Add Operational submit
  const handleAddOperationalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOperational.mvpLetterName.trim()) return;

    const rowObj: TemplateOperationalRow = {
      id: `op-custom-${Date.now()}`,
      ...newOperational,
    };
    onUpdateOperationalRows([...operationalRows, rowObj]);
    setIsAddOperationalOpen(false);
    // Reset
    setNewOperational({
      mvpLetterName: '',
      lineOfBusiness: 'Medicaid',
      recipientVersion: 'Member cc: Requesting Provider',
      letterTypeStatus: 'Combo',
      triggerRequired: 'No',
      language: 'English',
      state: 'Any',
      keywordRule: 'N/A',
      dropdownReasons: 'No',
      notes: '',
    });
  };

  // Delete operational or mapping row
  const handleDeleteRow = (id: string) => {
    if (role === 'Viewer') return;
    setDeleteDialog({
      isOpen: true,
      rowId: id,
    });
  };

  const confirmDeleteRowAction = () => {
    if (!deleteDialog.rowId) return;
    const id = deleteDialog.rowId;
    if (activeSheet === 'mappings') {
      onUpdateTriggers(triggers.filter((r) => r.id !== id));
    } else {
      onUpdateOperationalRows(operationalRows.filter((r) => r.id !== id));
    }
    setDeleteDialog({ isOpen: false, rowId: null });
  };

  // CSV EXPORT function
  const handleExport = () => {
    let headers: string[] = [];
    let rows: any[] = [];
    let filename = '';

    if (activeSheet === 'mappings') {
      headers = SHEET2_COLS.map((c) => c.label);
      rows = triggers.map((t) => [
        t.lineOfBusiness,
        t.exceptionGroupName,
        t.benefitType,
        t.policyState,
        t.drugName,
        t.renderingProviderNetwork,
        t.preferredLanguage,
        t.entityType,
        t.requestCategory,
        t.stackingAppealDocument,
        t.memberLetter,
        t.requestingLetter,
        t.renderingLetter,
      ]);
      filename = 'LOB_Exception_Mappings_Matrix.csv';
    } else {
      headers = SHEET1_COLS.map((c) => c.label);
      rows = operationalRows.map((o) => [
        o.mvpLetterName,
        o.lineOfBusiness,
        o.recipientVersion,
        o.letterTypeStatus,
        o.triggerRequired,
        o.language,
        o.state,
        o.keywordRule,
        o.dropdownReasons,
        o.notes,
      ]);
      filename = 'MVP_Template_Operational_Matrix.csv';
    }

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((e) => e.map((cell: any) => `"${(cell || '').replace(/"/g, '""')}"`).join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // CSV/JSON Standard bulk Import
  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (role === 'Viewer') return;
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (evt) => {
        const text = evt.target?.result as string;
        try {
          // RFC-4180 style parser to support multi-line values (newlines in quotes)
          const parseCSV = (csvText: string): string[][] => {
            const result: string[][] = [];
            let row: string[] = [];
            let cell = '';
            let inQuotes = false;
            
            for (let i = 0; i < csvText.length; i++) {
              const c = csvText[i];
              const next = csvText[i + 1];
              if (inQuotes) {
                if (c === '"') {
                  if (next === '"') {
                    cell += '"';
                    i++;
                  } else {
                    inQuotes = false;
                  }
                } else {
                  cell += c;
                }
              } else {
                if (c === '"') {
                  inQuotes = true;
                } else if (c === ',') {
                  row.push(cell.trim());
                  cell = '';
                } else if (c === '\r' || c === '\n') {
                  row.push(cell.trim());
                  cell = '';
                  if (row.length > 0 && row.some(x => x !== '')) {
                    result.push(row);
                  }
                  row = [];
                  if (c === '\r' && next === '\n') {
                    i++;
                  }
                } else {
                  cell += c;
                }
              }
            }
            if (cell || row.length > 0) {
              row.push(cell.trim());
              if (row.some(x => x !== '')) {
                result.push(row);
              }
            }
            return result;
          };

          const rawRows = parseCSV(text);
          if (rawRows.length === 0) {
            throw new Error('Empty CSV file.');
          }

          // Read the first row to check for custom/new headings
          const firstRow = rawRows[0];
          const hasHeaders = firstRow.some(col => {
            const low = col.toLowerCase();
            return low.includes('lob') || low.includes('business') || low.includes('group') || low.includes('letter') || low.includes('benefit');
          });

          let headers: string[] = [];
          let dataRows = rawRows;
          if (hasHeaders) {
            headers = firstRow.map(h => h.trim());
            dataRows = rawRows.slice(1);
          } else {
            headers = activeSheet === 'mappings' ? schemaSheet2.map(c => c.label) : schemaSheet1.map(c => c.label);
          }

          // Construct column metadata automatically
          const rawParsedCols: ColumnMeta[] = headers.map(h => {
            const cleanKey = h.charAt(0).toLowerCase() + h.slice(1).replace(/[^a-zA-Z0-9]/g, '');
            // Attempt to resolve existing template mappings
            const originalCol = (activeSheet === 'mappings' ? SHEET2_COLS : SHEET1_COLS).find(
              c => c.label.toLowerCase() === h.toLowerCase() || c.key === cleanKey
            );
            return {
              key: originalCol ? originalCol.key : cleanKey,
              label: h,
              category: activeSheet === 'mappings' ? 'core' : 'operational',
              options: originalCol ? originalCol.options : undefined
            };
          });
          const newCols = deduplicateColumns(rawParsedCols);

          // Sync column visibility parameters to avoid hiding new headers
          const visUpdate: { [key: string]: boolean } = {};
          newCols.forEach(col => {
            visUpdate[col.key] = true;
          });
          setVisibleCols(prev => ({ ...prev, ...visUpdate }));

          if (activeSheet === 'mappings') {
            setSchemaSheet2(newCols);
            localStorage.setItem('schemaSheet2', JSON.stringify(newCols));

            const parsedRows: TriggerRow[] = dataRows.map((cols, idx) => {
              const rObj: any = { id: `csv-trg-${Date.now()}-${idx}` };
              newCols.forEach((col, cIdx) => {
                rObj[col.key] = cols[cIdx] || '';
              });

              // Apply defaults to core fields to prevent schema breakages
              if (!rObj.lineOfBusiness) rObj.lineOfBusiness = 'Commercial';
              if (!rObj.exceptionGroupName) rObj.exceptionGroupName = 'Imported Group';
              if (!rObj.benefitType) rObj.benefitType = 'Medical';
              if (!rObj.policyState) rObj.policyState = 'ANY';
              if (!rObj.memberLetter) rObj.memberLetter = '';
              if (!rObj.requestingLetter) rObj.requestingLetter = '';
              if (!rObj.renderingLetter) rObj.renderingLetter = '';

              return rObj as TriggerRow;
            });

            // Erase old data & load the new upload data dynamically
            onUpdateTriggers(parsedRows);
            setImportStatus({
              type: 'success',
              msg: `Import perfect: Replaced old mappings with ${parsedRows.length} rows and synchronized ${newCols.length} columns.`
            });
          } else {
            setSchemaSheet1(newCols);
            localStorage.setItem('schemaSheet1', JSON.stringify(newCols));

            const parsedRows: TemplateOperationalRow[] = dataRows.map((cols, idx) => {
              const rObj: any = { id: `csv-op-${Date.now()}-${idx}` };
              newCols.forEach((col, cIdx) => {
                rObj[col.key] = cols[cIdx] || '';
              });

              if (!rObj.mvpLetterName) rObj.mvpLetterName = 'Imported Template Name';
              return rObj as TemplateOperationalRow;
            });

            // Erase old data & load the new upload data dynamically
            onUpdateOperationalRows(parsedRows);
            setImportStatus({
              type: 'success',
              msg: `Import perfect: Replaced old Template matrix with ${parsedRows.length} rows and synchronized ${newCols.length} columns.`
            });
          }
        } catch (err: any) {
          setImportStatus({ type: 'error', msg: `File conformed parsing failure: ${err.message}` });
        }
      };
      reader.readAsText(file);
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setFilterLOB('');
    setFilterState('');
    setColumnFilters({});
    setCurrentPage(1);
  };

  const handleRestoreSheetDefaults = () => {
    if (confirm(`Are you sure you want to clear the current ${activeSheet === 'mappings' ? 'Exception Mappings' : 'Template Operational'} workspace and restore its original clean presets? This will wipe out any current rubbish or duplicated data.`)) {
      if (activeSheet === 'mappings') {
        onUpdateTriggers(INITIAL_TRIGGERS);
        setSchemaSheet2(SHEET2_COLS);
        localStorage.setItem('schemaSheet2', JSON.stringify(SHEET2_COLS));
        const defaults: { [key: string]: boolean } = {};
        SHEET2_COLS.forEach(c => { defaults[c.key] = true; });
        setVisibleCols(prev => ({ ...prev, ...defaults }));
      } else {
        onUpdateOperationalRows(INITIAL_OPERATIONAL_ROW);
        setSchemaSheet1(SHEET1_COLS);
        localStorage.setItem('schemaSheet1', JSON.stringify(SHEET1_COLS));
        const defaults: { [key: string]: boolean } = {};
        SHEET1_COLS.forEach(c => { defaults[c.key] = true; });
        setVisibleCols(prev => ({ ...prev, ...defaults }));
      }
      setImportStatus({ type: 'success', msg: `Successfully restored standard clean default presets for the active sheet.` });
      setColumnFilters({});
      setSearch('');
    }
  };

  return (
    <div id="trigger-grid-workspace" className="space-y-4 animate-slideUp">
      
      {/* Dynamic Segmented Switch between Sheet 1 and Sheet 2 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-2.5 rounded border border-slate-200 shadow-sm">
        <div className="flex bg-slate-100 p-1.5 rounded-lg space-x-1.5 self-start">
          <button
            onClick={() => handleSheetShift('mappings')}
            className={`flex items-center space-x-1.5 px-4 py-1.5 rounded-md font-bold text-xs transition cursor-pointer ${
              activeSheet === 'mappings'
                ? 'bg-white text-blue-700 shadow-xs border border-blue-50/50'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/40'
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-blue-600" />
            <span>📊 LOB Exception Mappings Matrix</span>
            <span className="bg-blue-100 text-blue-800 text-[9px] px-1.5 py-0.2 rounded font-black font-mono">
              {triggers.length} Rows
            </span>
          </button>

          <button
            onClick={() => handleSheetShift('operational')}
            className={`flex items-center space-x-1.5 px-4 py-1.5 rounded-md font-bold text-xs transition cursor-pointer ${
              activeSheet === 'operational'
                ? 'bg-white text-emerald-700 shadow-xs border border-emerald-50/50'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/40'
            }`}
          >
            <Database className="h-3.5 w-3.5 text-emerald-600" />
            <span>📋 MVP Templates Operational Matrix</span>
            <span className="bg-emerald-100 text-emerald-800 text-[9px] px-1.5 py-0.2 rounded font-black font-mono">
              {operationalRows.length} Rows
            </span>
          </button>
        </div>

        <div className="flex items-center space-x-2">
          {/* Quick Edit Mode Switch Toggle */}
          <div className="flex items-center space-x-1 px-3 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs">
            <span className="font-bold text-[10px] text-slate-500 uppercase tracking-wider">Inline Sheet Editor:</span>
            <button
              onClick={() => {
                if (role === 'Viewer') return;
                setIsEditingEnabled(!isEditingEnabled);
              }}
              disabled={role === 'Viewer'}
              className={`font-black text-[10px] uppercase px-2 py-0.5 rounded cursor-pointer transition ${
                isEditingEnabled
                  ? 'bg-emerald-650 text-emerald-700 font-extrabold'
                  : 'bg-slate-200 text-slate-500 font-medium'
              }`}
            >
              {isEditingEnabled ? '● ACTIVE (Editable)' : '○ READ-ONLY'}
            </button>
          </div>
          
          {/* Column checklist configuration switcher dropdown */}
          <div className="relative inline-block text-left">
            <button
              type="button"
              onClick={() => setShowDropdownSelector(!showDropdownSelector)}
              className="p-1.5 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded text-indigo-750 font-bold text-xs flex items-center space-x-1 cursor-pointer transition shadow-xs"
              title="Select / Deselect Columns for Filtering & Visibility"
            >
              <Columns className="h-3.5 w-3.5 text-indigo-650" />
              <span>Configure Columns ({activeColsList.filter(c => visibleCols[c.key]).length}/{activeColsList.length})</span>
            </button>

            {showDropdownSelector && (
              <div className="origin-top-right absolute right-0 mt-1.5 w-60 rounded-xl shadow-xl bg-white border border-slate-200 p-2.5 z-40 focus:outline-none animate-fadeIn max-h-80 overflow-y-auto">
                <div className="p-1.5 border-b border-slate-150 mb-1.5 flex items-center justify-between text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">
                  <span>Columns Filter Matrix</span>
                  <button
                    type="button"
                    onClick={() => {
                      const newVis: any = {};
                      activeColsList.forEach(c => { newVis[c.key] = true; });
                      setVisibleCols(prev => ({ ...prev, ...newVis }));
                    }}
                    className="text-indigo-600 hover:text-indigo-800 lowercase font-sans font-bold cursor-pointer"
                  >
                    Select All
                  </button>
                </div>
                <div className="space-y-1">
                  {activeColsList.map((col) => {
                    const isChecked = !!visibleCols[col.key];
                    return (
                      <label
                        key={col.key}
                        className="flex items-center space-x-2.5 p-1.5 hover:bg-slate-50 rounded-lg cursor-pointer transition text-xs font-semibold text-slate-700"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            setVisibleCols(prev => ({
                              ...prev,
                              [col.key]: !isChecked
                            }));
                          }}
                          className="h-3.5 w-3.5 text-indigo-600 focus:ring-indigo-500 border-slate-350 rounded cursor-pointer"
                        />
                        <span className="truncate" title={col.label}>{col.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Segmented Sheet Description Callout */}
      <div className={`p-4 border rounded shadow-xs flex items-start space-x-3.5 ${
        activeSheet === 'mappings' ? 'bg-blue-50/50 border-blue-200 text-blue-900' : 'bg-emerald-50/40 border-emerald-200 text-emerald-900'
      }`}>
        <Info className="h-5 w-5 mt-0.5 shrink-0 text-slate-500" />
        <div className="text-xs">
          {activeSheet === 'mappings' ? (
            <>
              <p className="font-bold text-blue-950 mb-0.5">Active Line of Business (LOB) Compliance Configuration</p>
              <p className="text-slate-600 leading-relaxed">
                Represents core state-legal entity trigger exceptions (HPI, Essential Plan, DSNP etc.). This matrix drives the automatic compilation of target <b>Member Letter</b>Prefixes, <b>Requesting Letter</b>Prefixes and <b>Rendering Letter</b>Prefixes on dynamic document upload validations. Live inline spreadsheets allow direct alteration.
              </p>
            </>
          ) : (
            <>
              <p className="font-bold text-emerald-950 mb-0.5">MVP Template Status & Keywords Operational Matrix</p>
              <p className="text-slate-600 leading-relaxed">
                Organizes first-tier template attributes, including recipient-specific Versions (Member vs Servicing Provider), custom keywords, trigger requirements, Spanish translations checklists, and standard legal footnotes utilized on customer corporate distributions.
              </p>
            </>
          )}
        </div>
      </div>



      {/* Bulk actions and filters block */}
      <div className="bg-slate-50 border border-slate-200 p-4 rounded shadow-xs text-xs grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        {/* Keyword Filter */}
        <div className="md:col-span-3">
          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Global Search Text
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="h-3.5 w-3.5" />
            </span>
            <input
              type="text"
              placeholder="Search keyword..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
              className="w-full pl-8 pr-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs text-slate-800 animate-slideDown"
            />
          </div>
        </div>

        {/* LOB Selector Filter */}
        <div className="md:col-span-2">
          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            LOB Segment
          </label>
          <select
            value={filterLOB}
            onChange={(e) => { setFilterLOB(e.target.value); setCurrentPage(1); }}
            className="w-full bg-white border border-slate-300 p-1.5 rounded cursor-pointer font-bold"
          >
            <option value="">(All)</option>
            <option value="Commercial">Commercial</option>
            <option value="Essential Plan">Essential Plan</option>
            <option value="Medicare">Medicare</option>
            <option value="Medicaid">Medicaid</option>
            <option value="Medicare-DSNP">Medicare-DSNP</option>
          </select>
        </div>

        {/* State Filter */}
        <div className="md:col-span-2">
          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            State Scope
          </label>
          <select
            value={filterState}
            onChange={(e) => { setFilterState(e.target.value); setCurrentPage(1); }}
            className="w-full bg-white border border-slate-300 p-1.5 rounded cursor-pointer font-bold"
          >
            <option value="">(All)</option>
            <option value="NY">NY Only</option>
            <option value="VT">VT Only</option>
            <option value="<> VT">Non-VT State</option>
            <option value="Any">Any State</option>
          </select>
        </div>

        {/* Clear Filters Button */}
        <div className="md:col-span-1.5 border-r border-slate-200 pr-2 pb-0.5">
          <button
            onClick={handleResetFilters}
            className="w-full py-1.5 border border-slate-300 bg-white hover:bg-slate-100 rounded font-bold transition text-center cursor-pointer text-slate-650"
            title="Clear all text, LOB, State, and column-specific filters"
          >
            Clear Filters
          </button>
        </div>

        {/* Restore Defaults Button */}
        <div className="md:col-span-1.5 pb-0.5">
          <button
            onClick={handleRestoreSheetDefaults}
            className="w-full py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 rounded font-bold transition text-center cursor-pointer flex items-center justify-center space-x-1 shadow-xs"
            title="Cleanse rubbish/duplicate data and reset this table tab to factory presets"
          >
            <ListRestart className="h-3.5 w-3.5 text-amber-600" />
            <span>Wipe & Reset</span>
          </button>
        </div>

        {/* Dynamic bulk updater tool - ALLOWING THE USER TO MAKE MASSIVE UPDATES IN A SELECTIVE COLUMN */}
        {role !== 'Viewer' && (
          <form
            onSubmit={handleBulkUpdateSubmit}
            className="md:col-span-2 p-1.5 bg-blue-105 border border-blue-200 rounded-lg flex flex-col justify-between gap-1 shadow-xs"
          >
            <div>
              <span className="block text-[8px] font-black text-blue-800 uppercase tracking-wider mb-1">
                ⚡ Mass Updater ({processedRows.length} targets)
              </span>
              <div className="flex flex-col gap-1">
                <select
                  value={bulkColKey}
                  onChange={(e) => setBulkColKey(e.target.value)}
                  className="rounded border border-blue-200 bg-white text-[9px] font-black p-0.5 text-slate-800 w-full"
                  required
                >
                  <option value="">(Select Col)</option>
                  {activeColsList.map((col) => (
                    <option key={col.key} value={col.key}>
                      {col.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Insert override..."
                  value={bulkValue}
                  onChange={(e) => setBulkValue(e.target.value)}
                  className="rounded border border-blue-200 bg-white text-[9px] font-medium p-0.5 w-full"
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full bg-blue-700 hover:bg-blue-800 text-white font-bold py-0.5 px-2 rounded shadow-xs text-[8px] uppercase cursor-pointer"
            >
              Apply All
            </button>
          </form>
        )}
      </div>

      {/* Column-Specific Text Filters Block */}
      <div className="bg-white border border-slate-200 p-4 rounded shadow-xs text-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-150 pb-3">
          <div>
            <h5 className="font-bold text-slate-800 uppercase font-mono tracking-wide flex items-center space-x-2">
              <Sliders className="h-3.5 w-3.5 text-indigo-500" />
              <span>🔍 Columns Filter Panel</span>
            </h5>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Type values below to immediately filter rows. Customize filter input display limits or isolate specific columns.
            </p>
          </div>

          <div className="flex items-center space-x-2.5 flex-wrap gap-y-2 text-[11px]">
            {/* Custom display count limit */}
            <div className="flex items-center space-x-1 border border-slate-200 bg-slate-50 rounded p-1">
              <span className="font-bold uppercase text-[9px] text-slate-500 text-slate-600">Show up to:</span>
              <select
                value={maxFilterFields}
                onChange={(e) => setMaxFilterFields(Number(e.target.value))}
                className="bg-white border border-slate-350 rounded text-[10px] p-0.5 font-bold text-slate-850 focus:ring-0 focus:outline-none"
              >
                <option value={1}>1 column</option>
                <option value={2}>2 columns</option>
                <option value={3}>3 columns</option>
                <option value={4}>4 columns</option>
                <option value={6}>6 columns</option>
                <option value={99}>All columns</option>
              </select>
            </div>

            {/* Custom individual columns config trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowFilterColsCustomizer(!showFilterColsCustomizer)}
                className="bg-indigo-50 text-indigo-700 font-extrabold px-2.5 py-1 rounded border border-indigo-150 hover:bg-indigo-100 transition text-[10.5px] cursor-pointer"
              >
                ⚙ Choose Columns ({selectedFilterColumns.length || 'Default'})
              </button>

              {showFilterColsCustomizer && (
                <div className="absolute right-0 mt-1.5 w-56 rounded-xl shadow-xl bg-slate-900 text-white p-3 z-50 animate-fadeIn max-h-80 overflow-y-auto border border-slate-700">
                  <div className="pb-1.5 border-b border-white/10 mb-1.5 flex items-center justify-between text-[8.5px] font-extrabold uppercase tracking-wider text-slate-400">
                    <span>Active Filter Boxes:</span>
                    <button
                      type="button"
                      onClick={() => setSelectedFilterColumns([])}
                      className="text-cyan-400 hover:text-cyan-300 font-bold lowercase scale-90"
                    >
                      Reset selection
                    </button>
                  </div>
                  <div className="space-y-1">
                    {activeColsList.map((col) => {
                      const isVisible = !!visibleCols[col.key];
                      if (!isVisible) return null;
                      const isChecked = selectedFilterColumns.includes(col.key);
                      return (
                        <label
                          key={col.key}
                          className="flex items-center space-x-2.5 p-1 hover:bg-white/5 rounded cursor-pointer transition text-[11px] font-medium"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {
                              setSelectedFilterColumns(prev => 
                                isChecked 
                                  ? prev.filter(k => k !== col.key)
                                  : [...prev, col.key]
                              );
                            }}
                            className="h-3 w-3 text-indigo-500 rounded border-slate-600 focus:ring-0 cursor-pointer bg-slate-800"
                          />
                          <span className="truncate text-slate-200">{col.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {Object.values(columnFilters).some(v => v !== '') && (
              <button
                onClick={() => setColumnFilters({})}
                className="text-[11px] text-red-600 hover:text-red-800 font-bold transition cursor-pointer flex items-center space-x-1"
              >
                <Trash2 className="h-3 w-3" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 pt-1">
          {(() => {
            const visibleColumns = activeColsList.filter(col => !!visibleCols[col.key]);
            const columnsToRender = selectedFilterColumns.length > 0
              ? visibleColumns.filter(col => selectedFilterColumns.includes(col.key))
              : visibleColumns.slice(0, maxFilterFields);

            if (columnsToRender.length === 0) {
              return (
                <p className="text-slate-400 italic text-[11px] col-span-full py-1 text-center font-medium">
                  No columns selected for the filter panel. Choose columns or increase display limit above.
                </p>
              );
            }

            return columnsToRender.map((col) => (
              <div key={col.key} className="space-y-1">
                <label className="block text-[9px] font-black text-slate-500 uppercase tracking-tight truncate" title={col.label}>
                  {col.label} Filter
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder={`Filter ${col.label}...`}
                    value={columnFilters[col.key] || ''}
                    onChange={(e) => {
                      setColumnFilters((prev) => ({
                        ...prev,
                        [col.key]: e.target.value,
                      }));
                      setCurrentPage(1);
                    }}
                    className="w-full bg-white border border-slate-350 rounded p-1.5 text-xs text-slate-800 focus:ring-1 focus:ring-indigo-500 outline-none font-medium"
                  />
                  {(columnFilters[col.key]) && (
                    <button
                      type="button"
                      onClick={() => {
                        setColumnFilters((prev) => ({
                          ...prev,
                          [col.key]: '',
                        }));
                      }}
                      className="absolute right-1 text-slate-400 hover:text-slate-600 font-bold text-[10px]"
                      style={{ top: '50%', transform: 'translateY(-50%)' }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            ));
          })()}
        </div>
      </div>

      {bulkMsg && (
        <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded font-bold text-xs flex items-center space-x-2">
          <CheckCircle className="h-4 w-4 text-emerald-600" />
          <span>{bulkMsg}</span>
        </div>
      )}

      {importStatus && (
        <div className={`p-3 border rounded text-xs flex items-center justify-between font-bold ${
          importStatus.type === 'success' ? 'bg-indigo-50 text-indigo-800 border-indigo-200' : 'bg-rose-50 text-rose-800 border-rose-200'
        }`}>
          <span>{importStatus.msg}</span>
          <button onClick={() => setImportStatus(null)} className="font-extrabold p-1 text-slate-400 hover:text-slate-600">✕</button>
        </div>
      )}

      {/* Main Grid Workspace Container */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden animate-fadeIn">
        
        {/* Dynamic header row toolbar */}
        <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div>
            <h4 className="font-bold text-slate-800 uppercase font-mono tracking-wide">
              {activeSheet === 'mappings' ? 'Exception Mappings Workspace' : 'Template Matrix Workspace'}
            </h4>
            <span className="text-slate-500 text-[11px]">
              {isEditingEnabled 
                ? '📝 Click on any highlighted visible cell underneath to modify its content instantly.'
                : '🔒 Interactive Spreadsheet editing is currently disabled. Toggle the switch at top right to edit.'}
            </span>
          </div>

          <div className="flex items-center space-x-2.5">
            <button
              onClick={() => {
                if (activeSheet === 'mappings') {
                  setIsAddMappingOpen(true);
                } else {
                  setIsAddOperationalOpen(true);
                }
              }}
              className={`px-3 py-1.5 text-white font-bold rounded shadow-xs hover:opacity-90 cursor-pointer flex items-center space-x-1 ${
                activeSheet === 'mappings' ? 'bg-blue-600' : 'bg-emerald-600'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Insert Row</span>
            </button>

            <label className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 font-bold rounded shadow-sm hover:bg-slate-50 cursor-pointer flex items-center space-x-1.5">
              <Upload className="h-3.5 w-3.5 text-slate-500" />
              <span>Import CSV</span>
              <input type="file" accept=".csv" onChange={handleImport} className="hidden" />
            </label>

            <button
              onClick={handleExport}
              className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 font-bold rounded shadow-sm hover:bg-slate-50 cursor-pointer flex items-center space-x-1.5"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Dynamic table representation */}
        <div className="overflow-x-auto max-w-full">
          <table className="w-full text-left text-[11.5px] border-collapse font-sans min-w-[1400px]">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 font-bold uppercase font-mono text-[10px]">
                {activeColsList.map((col) => {
                  const isVisible = !!visibleCols[col.key];
                  if (!isVisible) return null;
                  const isSorted = sortField === col.key;
                  return (
                    <th
                      key={col.key}
                      onClick={() => handleSort(col.key)}
                      className="py-2.5 px-3.5 cursor-pointer hover:bg-slate-200 select-none text-[10px]"
                    >
                      <div className="flex items-center space-x-1">
                        <span>{col.label}</span>
                        <ArrowUpDown className={`h-3 w-3 shrink-0 ${isSorted ? 'text-blue-600' : 'text-slate-400'}`} />
                      </div>
                    </th>
                  );
                })}
                {role !== 'Viewer' && <th className="py-2.5 px-3 text-right">Delete</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={activeColsList.length + 1} className="py-12 text-center text-slate-400">
                    <AlertCircle className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                    <p className="font-bold">No active compliance records conformed under selected criteria.</p>
                    <button onClick={handleResetFilters} className="text-blue-600 underline font-semibold mt-1">Reset Filters</button>
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row: any) => {
                  return (
                    <tr key={row.id} className="hover:bg-slate-50 transition group">
                      {activeColsList.map((col) => {
                        const isVisible = visibleCols[col.key];
                        if (!isVisible) return null;

                        const val = row[col.key] || '';
                        const isCellEditing = editingCell?.rowId === row.id && editingCell?.colKey === col.key;

                        return (
                          <td
                            key={col.key}
                            onClick={() => handleCellClick(row.id, col.key, val)}
                            className={`py-2 px-3.5 border-r border-slate-50 relative cursor-pointer min-w-[110px] ${
                              isEditingEnabled ? 'hover:bg-amber-50/60' : ''
                            } ${
                              col.key.toLowerCase().includes('letter') ? 'font-mono text-[10px] text-blue-700 font-bold' : ''
                            }`}
                          >
                            {isCellEditing ? (
                              <div className="absolute inset-0 z-10 p-0.5 bg-white flex items-center">
                                {col.options ? (
                                  <select
                                    value={editingValue}
                                    onChange={(e) => setEditingValue(e.target.value)}
                                    onBlur={commitCellEdit}
                                    className="w-full text-xs font-bold border-blue-500 rounded p-1"
                                    autoFocus
                                  >
                                    <option value="">(None)</option>
                                    {col.options.map((opt) => (
                                      <option key={opt} value={opt}>{opt}</option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    value={editingValue}
                                    onChange={(e) => setEditingValue(e.target.value)}
                                    onBlur={commitCellEdit}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') commitCellEdit();
                                    }}
                                    className="w-full text-xs font-bold border border-blue-500 rounded p-1 mr-1"
                                    autoFocus
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={commitCellEdit}
                                  className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"
                                >
                                  <Check className="h-3 w-3" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between">
                                {col.key.toLowerCase().includes('letter') && val && val !== 'N/A' && val !== 'ANY' ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleLetterHyperlinkClick(val);
                                    }}
                                    className="truncate max-w-[200px] text-left text-blue-600 hover:text-blue-800 underline decoration-indigo-300 decoration-1 hover:decoration-indigo-650 font-mono font-extrabold cursor-pointer transition flex items-center space-x-0.5"
                                    title={`Click to lookup legal template content for: ${val}`}
                                  >
                                    <Eye className="h-3 w-3 inline text-indigo-500 mr-1 shrink-0" />
                                    <span className="truncate">{val}</span>
                                  </button>
                                ) : (
                                  <span className="truncate max-w-[200px]" title={val}>
                                    {val === 'N/A' || val === 'ANY' ? (
                                      <span className="text-slate-400 font-mono text-[10px] tracking-wide">{val}</span>
                                    ) : val}
                                  </span>
                                )}
                                {isEditingEnabled && role !== 'Viewer' && (
                                  <Edit2 className="h-2.5 w-2.5 text-slate-300 opacity-0 group-hover:opacity-100 transition shrink-0 ml-1.5" />
                                )}
                              </div>
                            )}
                          </td>
                        );
                      })}
                      {role !== 'Viewer' && (
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.id)}
                            className="text-slate-400 hover:text-red-650 p-1 hover:bg-red-50 rounded transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Pagination Bar */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs font-medium text-slate-500">
          <div className="flex items-center space-x-2">
            <span>Show</span>
            <select
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
              className="border border-slate-300 bg-white text-slate-800 p-1 rounded font-bold"
            >
              <option value="5">5 rows</option>
              <option value="10">10 rows</option>
              <option value="25">25 rows</option>
              <option value="50">50 rows</option>
            </select>
            <span>of {processedRows.length} active configurations</span>
          </div>

          <div className="flex items-center space-x-2 justify-center">
            <button
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="p-1 px-2 border border-slate-300 bg-white hover:bg-slate-50 rounded disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="font-semibold text-slate-700">Page {currentPage} of {totalPages}</span>
            <button
              onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="p-1 px-2 border border-slate-300 bg-white hover:bg-slate-50 rounded disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Insert Custom Mapping Row Modal */}
      {isAddMappingOpen && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-3 z-50 overflow-y-auto text-xs animate-fadeIn">
          <div className="bg-white rounded shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-3.5 bg-blue-50 border-b border-blue-200 flex items-center justify-between">
              <h3 className="font-bold text-blue-900 flex items-center space-x-1.5 font-mono text-xs">
                <span>📊 Add LOB Exception Mapping Rule Row</span>
              </h3>
              <button onClick={() => setIsAddMappingOpen(false)} className="font-bold text-slate-500 hover:text-slate-700 text-sm">✕</button>
            </div>
            <form onSubmit={handleAddMappingSubmit} className="overflow-y-auto p-4 space-y-3.5">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-750 mb-0.5">Line of Business</label>
                  <select
                    value={newMapping.lineOfBusiness}
                    onChange={(e) => setNewMapping({ ...newMapping, lineOfBusiness: e.target.value })}
                    className="w-full text-xs border border-slate-350 bg-white rounded p-1.5 focus:border-blue-500 focus:ring-1"
                  >
                    <option value="Commercial">Commercial</option>
                    <option value="Commercial & Exchange">Commercial & Exchange</option>
                    <option value="Essential Plan">Essential Plan</option>
                    <option value="Medicare">Medicare</option>
                    <option value="Medicaid">Medicaid</option>
                    <option value="Medicare-DSNP">Medicare-DSNP</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-750 mb-0.5">Exception Group Name</label>
                  <input
                    type="text"
                    required
                    value={newMapping.exceptionGroupName}
                    onChange={(e) => setNewMapping({ ...newMapping, exceptionGroupName: e.target.value })}
                    className="w-full text-xs border border-slate-300 rounded p-1.5 text-slate-800"
                    placeholder="e.g. HPI"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-755 mb-0.5">Benefit Type</label>
                  <select
                    value={newMapping.benefitType}
                    onChange={(e) => setNewMapping({ ...newMapping, benefitType: e.target.value })}
                    className="w-full text-xs border border-slate-300 rounded p-1.5"
                  >
                    <option value="Medical">Medical</option>
                    <option value="Pharmacy">Pharmacy</option>
                    <option value="Medical & Pharmacy">Medical & Pharmacy</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-755 mb-0.5">Policy State</label>
                  <input
                    type="text"
                    required
                    value={newMapping.policyState}
                    onChange={(e) => setNewMapping({ ...newMapping, policyState: e.target.value })}
                    className="w-full text-xs border border-slate-300 rounded p-1.5"
                    placeholder="NY, VT, <> VT, ANY"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-755 mb-0.5">Drug Name</label>
                  <input
                    type="text"
                    value={newMapping.drugName}
                    onChange={(e) => setNewMapping({ ...newMapping, drugName: e.target.value })}
                    className="w-full text-xs border border-slate-300 rounded p-1.5"
                    placeholder="N/A or specific therapeutic"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-755 mb-0.5">Provider Network Check</label>
                  <input
                    type="text"
                    value={newMapping.renderingProviderNetwork}
                    onChange={(e) => setNewMapping({ ...newMapping, renderingProviderNetwork: e.target.value })}
                    className="w-full text-xs border border-slate-300 rounded p-1.5"
                    placeholder="Y, N, ANY"
                  />
                </div>
              </div>

              <div className="bg-slate-50 p-3.5 border rounded-lg space-y-3">
                <span className="block text-[11px] font-extrabold text-blue-900 uppercase">Document Output Suffix Maps</span>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 py-1">
                  <div>
                    <label className="block font-bold text-[10px] text-slate-500 uppercase">Member Letter Prefixes</label>
                    <input
                      type="text"
                      required
                      value={newMapping.memberLetter}
                      onChange={(e) => setNewMapping({ ...newMapping, memberLetter: e.target.value })}
                      className="w-full text-xs border border-slate-300 rounded p-1 flex-1 font-bold font-mono text-blue-700 bg-white"
                      placeholder="e.g. MVP ADL Pre-Service Denial_HPI Mem"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[10px] text-slate-500 uppercase">Requesting Letter Prefixes</label>
                    <input
                      type="text"
                      required
                      value={newMapping.requestingLetter}
                      onChange={(e) => setNewMapping({ ...newMapping, requestingLetter: e.target.value })}
                      className="w-full text-xs border border-slate-300 rounded p-1 flex-1 font-bold font-mono text-blue-700 bg-white"
                      placeholder="e.g. MVP ADL Pre-Service Denial_HPI Req"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[10px] text-slate-500 uppercase">Rendering Letter Prefixes</label>
                    <input
                      type="text"
                      required
                      value={newMapping.renderingLetter}
                      onChange={(e) => setNewMapping({ ...newMapping, renderingLetter: e.target.value })}
                      className="w-full text-xs border border-slate-300 rounded p-1 flex-1 font-bold font-mono text-blue-700 bg-white"
                      placeholder="e.g. MVP ADL Pre-Service Denial_HPI Rend"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border-t flex justify-end space-x-2 rounded-b">
                <button
                  type="button"
                  onClick={() => setIsAddMappingOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-300 hover:bg-slate-100 rounded text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded text-xs shadow-xs cursor-pointer"
                >
                  Build Mapping Rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Insert Template Operational Row Modal */}
      {isAddOperationalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-3 z-50 overflow-y-auto text-xs animate-fadeIn">
          <div className="bg-white rounded shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-3.5 bg-emerald-50 border-b border-emerald-250 flex items-center justify-between">
              <h3 className="font-bold text-emerald-900 flex items-center space-x-1.5 font-mono text-xs">
                <span>📋 Add MVP Template Operational Status Row</span>
              </h3>
              <button onClick={() => setIsAddOperationalOpen(false)} className="font-bold text-slate-550 hover:text-slate-700 text-sm">✕</button>
            </div>
            <form onSubmit={handleAddOperationalSubmit} className="overflow-y-auto p-4 space-y-3.5">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-[11px] font-bold text-slate-755 mb-0.5">MVP Letter Template Name</label>
                  <input
                    type="text"
                    required
                    value={newOperational.mvpLetterName}
                    onChange={(e) => setNewOperational({ ...newOperational, mvpLetterName: e.target.value })}
                    className="w-full text-xs border border-slate-300 rounded p-1.5 text-slate-800"
                    placeholder="e.g. Medicaid IAD - No AC_Rend.docx"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-755 mb-0.5">LOB</label>
                  <select
                    value={newOperational.lineOfBusiness}
                    onChange={(e) => setNewOperational({ ...newOperational, lineOfBusiness: e.target.value })}
                    className="w-full text-xs border border-slate-300 rounded p-1.5 bg-white"
                  >
                    <option value="Medicaid">Medicaid</option>
                    <option value="Medicare">Medicare</option>
                    <option value="Commercial">Commercial</option>
                    <option value="Medicare-DSNP">Medicare-DSNP</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-755 mb-0.5">Recipient/Version</label>
                  <input
                    type="text"
                    required
                    value={newOperational.recipientVersion}
                    onChange={(e) => setNewOperational({ ...newOperational, recipientVersion: e.target.value })}
                    className="w-full text-xs border border-slate-300 rounded p-1.5"
                    placeholder="Member, Provider, Both..."
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-755 mb-0.5">Status (Type of Letter)</label>
                  <input
                    type="text"
                    required
                    value={newOperational.letterTypeStatus}
                    onChange={(e) => setNewOperational({ ...newOperational, letterTypeStatus: e.target.value })}
                    className="w-full text-xs border border-slate-300 rounded p-1.5"
                    placeholder="Combo, Denial, Approval, Split..."
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-755 mb-0.5">Trigger Required</label>
                  <select
                    value={newOperational.triggerRequired}
                    onChange={(e) => setNewOperational({ ...newOperational, triggerRequired: e.target.value })}
                    className="w-full text-xs border border-slate-300 rounded p-1.5 bg-white.5 text-slate-800"
                  >
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-755 mb-0.5">Language</label>
                  <select
                    value={newOperational.language}
                    onChange={(e) => setNewOperational({ ...newOperational, language: e.target.value })}
                    className="w-full text-xs border border-slate-300 rounded p-1.5 bg-white.5 text-slate-800"
                  >
                    <option value="English">English</option>
                    <option value="Spanish">Spanish</option>
                    <option value="ANY">ANY</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-755 mb-0.5">State</label>
                  <input
                    type="text"
                    required
                    value={newOperational.state}
                    onChange={(e) => setNewOperational({ ...newOperational, state: e.target.value })}
                    className="w-full text-xs border border-slate-300 rounded p-1.5 font-mono"
                    placeholder="Any, NY, VT, NE VT"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-755 mb-0.5">Keyword Rule</label>
                  <input
                    type="text"
                    value={newOperational.keywordRule}
                    onChange={(e) => setNewOperational({ ...newOperational, keywordRule: e.target.value })}
                    className="w-full text-xs border border-slate-300 rounded p-1.5"
                    placeholder="Describe trigger rule overrides..."
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-755 mb-0.5 font-mono">Observations & Notes</label>
                <textarea
                  value={newOperational.notes}
                  onChange={(e) => setNewOperational({ ...newOperational, notes: e.target.value })}
                  className="w-full text-xs border border-slate-300 rounded p-2 focus:ring-1 text-slate-800 min-h-[70px]"
                  placeholder="Insert custom footnotes requirements notes..."
                />
              </div>

              <div className="p-3 bg-slate-50 border-t flex justify-end space-x-2 rounded-b">
                <button
                  type="button"
                  onClick={() => setIsAddOperationalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-300 hover:bg-slate-100 rounded text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded text-xs shadow-xs cursor-pointer"
                >
                  Build Operational Rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dynamic Link Embedded Document Preview Modal Overlay */}
      {embeddedPreviewDoc && (() => {
        const isPdf = embeddedPreviewDoc.extension === 'pdf' || embeddedPreviewDoc.name.toLowerCase().endsWith('.pdf');
        const isDocx = embeddedPreviewDoc.extension === 'docx' || embeddedPreviewDoc.name.toLowerCase().endsWith('.docx') || embeddedPreviewDoc.extension === 'doc' || embeddedPreviewDoc.name.toLowerCase().endsWith('.doc');
        
        return (
          <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-55 p-4 animate-fadeIn">
            <div className={`rounded-2xl border shadow-2xl w-full max-w-3xl h-[85vh] flex flex-col overflow-hidden animate-scaleUp ${
              isPdf ? 'border-red-200 bg-slate-100' : isDocx ? 'border-blue-200 bg-slate-100' : 'border-slate-200 bg-white'
            }`}>
              
              {/* Document-Specific Header Toolbar */}
              <div className={`p-4 text-white flex items-center justify-between shadow-sm shrink-0 ${
                isPdf ? 'bg-red-800' : isDocx ? 'bg-blue-850' : 'bg-slate-900'
              }`}>
                <div className="flex items-center space-x-2.5">
                  <span className="text-lg">{isPdf ? '📕' : isDocx ? '📘' : '📄'}</span>
                  <div>
                    <h3 className="font-mono text-[10px] font-black uppercase tracking-wider text-white">
                      {isPdf ? 'PDF compliance document reader (Simulated)' : isDocx ? 'Microsoft Word template preview (Simulated)' : 'Compliance Document Viewer'}
                    </h3>
                    <p className="text-[11px] text-white/90 font-medium font-mono truncate max-w-[420px]" title={embeddedPreviewDoc.name}>
                      {embeddedPreviewDoc.name}
                    </p>
                  </div>
                </div>
                <div className="flex items-center space-x-3">
                  <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded font-black font-mono">
                    {isPdf ? 'PDF (v1.7)' : isDocx ? 'DOCX' : 'TEXT'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEmbeddedPreviewDoc(null)}
                    className="text-white hover:text-red-300 font-bold text-sm bg-black/10 hover:bg-black/20 h-7 w-7 rounded-full flex items-center justify-center transition cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Simulated software ribbon */}
              <div className="p-2.5 bg-slate-200 border-b border-slate-300 flex items-center justify-between text-[11px] text-slate-600 font-sans tracking-wide select-none shrink-0">
                <div className="flex items-center space-x-4 pl-1">
                  <span className="font-bold hover:text-slate-900 cursor-pointer">File</span>
                  {isDocx && (
                    <>
                      <span className="font-bold text-blue-800 border-b-2 border-blue-800 pb-0.5 px-0.5">Home</span>
                      <span className="hover:text-slate-900 cursor-pointer">Insert</span>
                      <span className="hover:text-slate-900 cursor-pointer">Layout</span>
                      <span className="hover:text-slate-900 cursor-pointer">Review</span>
                    </>
                  )}
                  {isPdf && (
                    <>
                      <span className="font-bold text-red-800 border-b-2 border-red-800 pb-0.5 px-0.5">View</span>
                      <span className="hover:text-slate-900 cursor-pointer">Tools</span>
                      <span className="hover:text-slate-900 cursor-pointer">Signature</span>
                    </>
                  )}
                  <span className="text-slate-400">|</span>
                  <button
                    type="button"
                    onClick={() => {
                      const printWin = window.open('', '_blank');
                      if (printWin) {
                        printWin.document.write(`<html><head><title>Print Template</title><style>body{font-family:monospace;padding:40px;line-height:1.5;}</style></head><body><pre>${embeddedPreviewDoc.content}</pre></body></html>`);
                        printWin.document.close();
                        printWin.focus();
                        printWin.print();
                      } else {
                        alert("Allow popups to trigger print view.");
                      }
                    }}
                    className="hover:text-slate-900 font-bold cursor-pointer transition flex items-center space-x-1"
                  >
                    <span>🖨 Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const element = document.createElement("a");
                      const file = await getDocumentBlob(embeddedPreviewDoc.name, embeddedPreviewDoc.extension, embeddedPreviewDoc.content || '');
                      element.href = URL.createObjectURL(file);
                      element.download = embeddedPreviewDoc.name;
                      document.body.appendChild(element);
                      element.click();
                      document.body.removeChild(element);
                    }}
                    className="hover:text-slate-900 font-bold cursor-pointer transition flex items-center space-x-1"
                  >
                    <span>📥 Download</span>
                  </button>
                </div>
                <div className="flex items-center space-x-2.5 pr-1 text-[10px] font-mono">
                  <span>Zoom: 100%</span>
                  <span className="bg-slate-300 text-slate-755 px-1 rounded">Fit Width</span>
                </div>
              </div>

              {/* Realistic Paper Container Area */}
              <div className="flex-1 overflow-y-auto p-6 flex justify-center bg-slate-300">
                <div className="w-full max-w-[700px] min-h-[850px] bg-white border border-slate-350 shadow-xl p-8 font-sans relative flex flex-col justify-between rounded-xs">
                  
                  {/* Decorative Header Border */}
                  <div className={`absolute top-0 left-0 right-0 h-1.5 ${isPdf ? 'bg-red-800' : 'bg-blue-800'}`} />
                  
                  {/* Letterhead */}
                  <div>
                    <div className="flex justify-between items-start border-b border-slate-200 pb-4">
                      <div className="space-y-1">
                        <h4 className="font-black text-[11px] text-slate-900 uppercase font-mono tracking-wider flex items-center">
                          <span className={`inline-block w-2.5 h-2.5 rounded-full mr-2 ${isPdf ? 'bg-red-650' : 'bg-blue-650'}`} />
                          MVP HEALTHCARE AUDIT NETWORK
                        </h4>
                        <p className="text-[10px] text-slate-500 font-mono">Regulatory Policy & Underwriting Operations</p>
                        <p className="text-[10px] text-slate-400 font-mono">Schenectady, NY 12305 | (800) 777-4793</p>
                      </div>
                      <div className="text-right font-mono text-[9px] text-slate-400 space-y-0.5">
                        <p>ID: {embeddedPreviewDoc.id}</p>
                        <p>VER: {embeddedPreviewDoc.version || 1}.0</p>
                        <p>DATE: {new Date(embeddedPreviewDoc.uploadedAt).toLocaleDateString()}</p>
                      </div>
                    </div>

                    {/* Metadata boxes */}
                    <div className="mt-4 grid grid-cols-2 gap-3 bg-slate-50 p-2.5 rounded border border-slate-200 text-[10px] font-mono text-slate-600">
                      <div>
                        <p><strong className="text-slate-800">Folder context:</strong> /{embeddedPreviewDoc.rootFolder}/{embeddedPreviewDoc.subFolder}</p>
                        <p><strong className="text-slate-800">Assigned by:</strong> {embeddedPreviewDoc.uploadedBy || 'CMS System Resolver'}</p>
                      </div>
                      <div>
                        <p><strong className="text-slate-800">File protocol:</strong> {isPdf ? 'Portable Document (PDF)' : isDocx ? 'Office XML Word (DOCX)' : 'Plain Text'}</p>
                        <p><strong className="text-slate-800">Registration Status:</strong> Seeded Asset Sync</p>
                      </div>
                    </div>

                    {/* Main Content Body */}
                    <div className="mt-6 font-mono text-xs text-slate-800 leading-relaxed whitespace-pre-wrap select-all bg-slate-50/40 p-4 border border-dashed border-slate-200 rounded">
                      {embeddedPreviewDoc.content || `[No Template Text Content Seeded; Click done to close]`}
                    </div>
                  </div>

                  {/* Document Footer page mockup info */}
                  <div className="border-t border-slate-200 pt-4 mt-8 flex justify-between items-center text-[9px] text-slate-400 font-mono">
                    <span>© {new Date().getFullYear()} MVP Healthcare Assurance Inc. Confidential CMS Auditable File</span>
                    <span>Page 1 of 1 (Simulated Preview)</span>
                  </div>
                  
                </div>
              </div>

              {/* Bottom Done bar */}
              <div className="p-3 bg-slate-50 border-t border-slate-250 flex justify-between items-center text-xs shrink-0">
                <span className="text-[10px] text-slate-500 font-mono pl-1">Size: {(embeddedPreviewDoc.sizeBytes / 1024).toFixed(1)} KB | Registered Asset Status: <b className="text-indigo-800 font-black">ACTIVE</b></span>
                <button
                  type="button"
                  onClick={() => setEmbeddedPreviewDoc(null)}
                  className={`px-4 py-1.5 text-white text-xs font-black rounded shadow-sm transition hover:opacity-90 cursor-pointer ${
                    isPdf ? 'bg-red-800' : isDocx ? 'bg-blue-800' : 'bg-slate-900'
                  }`}
                >
                  Done Viewing
                </button>
              </div>

            </div>
          </div>
        );
      })()}

      {/* Simulator / Generator Choice Dialogue if Link Document does not exist */}
      {simulateLetterName && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-55 p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl border border-rose-100 shadow-2xl w-full max-w-md overflow-hidden animate-scaleUp">
            <div className="p-4 bg-rose-50 text-rose-950 border-b border-rose-100 flex items-center space-x-2">
              <AlertCircle className="h-5 w-5 text-rose-600" />
              <h3 className="text-xs font-black uppercase tracking-wider font-mono">
                Regulatory Asset Not Seeded
              </h3>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                The compliance document binder titled <b className="text-rose-950 font-mono">&quot;{simulateLetterName}&quot;</b> was referenced in your Exception Matrix, but has not yet been submitted to the direct folder repository.
              </p>
              <div className="p-3 bg-rose-50/50 rounded border border-rose-105 text-[11px] text-rose-900 leading-relaxed">
                You can dynamically simulate the creation of this template as either a <b>PDF (.pdf)</b> file or a <b>Microsoft Word (.docx)</b> document using the Direct-Link seed generator to test click routing, or return to the main tab and upload it manually.
              </div>
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setSimulateLetterName('')}
                className="px-3 py-1.5 border border-slate-300 hover:bg-slate-100 rounded text-xs font-semibold text-slate-700 cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSimulateDocument('docx')}
                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded text-xs shadow-xs cursor-pointer transition flex items-center space-x-1"
              >
                <span>📘 Seed as DOCX</span>
              </button>
              <button
                type="button"
                onClick={() => handleSimulateDocument('pdf')}
                className="px-3.5 py-1.5 bg-red-600 hover:bg-red-705 text-white font-extrabold rounded text-xs shadow-xs cursor-pointer transition flex items-center space-x-1"
              >
                <span>📕 Seed as PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG FOR RECORD DELETION */}
      {deleteDialog.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-55 p-4 animate-fadeIn" id="delete-row-confirm-dialog">
          <div className="bg-white rounded-2xl border border-red-100 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-4 bg-red-50 text-red-950 border-b border-red-100 flex items-center space-x-2">
              <Trash2 className="h-5 w-5 text-red-650" />
              <h3 className="text-xs font-black uppercase tracking-wider font-mono">
                Confirm Record Deletion
              </h3>
            </div>
            <div className="p-6 space-y-3">
              <p className="text-xs text-slate-700 font-medium font-sans">
                Are you absolutely sure you want to permanently delete this mapping record?
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed bg-red-50/40 p-3 rounded-lg border border-red-100/50">
                ⚠ This action is highly destructive and cannot be undone. It immediately deletes the row mapping relation from the active environment mapping list.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setDeleteDialog({ isOpen: false, rowId: null })}
                className="px-3.5 py-1.5 border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer transition"
              >
                No, Keep Record
              </button>
              <button
                type="button"
                onClick={confirmDeleteRowAction}
                className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white font-extrabold rounded-lg text-xs cursor-pointer transition shadow-sm"
                id="btn-confirm-delete-row"
              >
                Yes, Delete Record
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
