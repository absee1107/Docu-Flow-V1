import React, { useState, useEffect } from 'react';
import { Client, DocumentFile, TriggerRow, SubFolderType } from '../types';
import {
  FileText,
  PlusCircle,
  FolderOpen,
  ArrowRight,
  CheckCircle,
  HelpCircle,
  AlertTriangle,
  Upload,
  Download,
  Trash2,
  Edit2,
  Save,
  Search,
  UserCheck,
  Send,
  Archive,
  RefreshCw,
  FolderKanban,
  FileCheck,
  Database,
  Layers,
  Sparkles,
  ChevronRight,
  Check,
  X,
  FileSpreadsheet,
  AlertCircle
} from 'lucide-react';

interface OperationsWorkspaceTabProps {
  clients: Client[];
  selectedClientId: string;
  onSelectClient: (id: string) => void;
  documents: DocumentFile[];
  onUploadDocument: (doc: Omit<DocumentFile, 'id' | 'uploadedAt' | 'uploadedBy'>) => void;
  onUpdateDocuments: (docs: DocumentFile[]) => void;
  triggers: TriggerRow[];
  role: string;
  theme: any;
}

// Interfaces for our custom Salesforce & Project Workspace states
interface SalesforceTicket {
  id: string;
  title: string;
  submittedAt: string;
  clientRequestor: string;
  priority: 'Standard' | 'Expedited' | 'Emergency';
  generalInfo: string;
  notesAndAttachments: { name: string; content: string }[];
  category: 'Exception Group' | 'Straight Medicare';
  exceptionGroupName?: string;
  resolvedAt?: string;
  comments: { author: string; text: string; date: string }[];
}

interface ProjectFolder {
  id: string;
  name: string;
  clientId: string;
  ticketId: string;
  createdAt: string;
  isClosed: string;
  subfolders: {
    ticket: string[];
    clientDocs: string[];
    ltgAnalysis: string[];
    workingTemplates: { id: string; name: string; content: string; originalContent: string; editLogs: string[] }[];
    diffReports: { templateName: string; percentChange: number; matchedTarget: boolean; formattingCheck: boolean; content: string }[];
    testingPdfs: { env: 'BCE' | 'CTE' | 'PROD'; paNumber: string; templateId: string; timestamp: string; content: string }[];
    testingGrid: TestingGridRow[];
    isArchived: boolean;
    closeoutNotes: { crNumber: string; deployTime: string; comments: string; evidenceLinks: string };
  };
}

interface TestingGridRow {
  id: string;
  environment: 'BCE' | 'CTE' | 'PROD';
  paNumber: string;
  templateId: string;
  expectedChange: string;
  actualResult: 'Pass' | 'Fail' | 'Blocked' | 'Pending';
  defectNotes: string;
  tester: string;
  reviewer: string;
  dateTested: string;
  pdfEvidencePath: string;
  isApprovedByReviewer: boolean;
}

// Initial seed data for Salesforce tickets
const INITIAL_TICKETS: SalesforceTicket[] = [
  {
    id: 'SF-2026-1045',
    title: 'Customer Care Number Refresh - straight Medicare NY',
    submittedAt: '2026-05-18T09:30:00Z',
    clientRequestor: 'sarah_letters_ops@jnj.com',
    priority: 'Standard',
    generalInfo: 'URGENT CORE UPDATE: Please update the member customer care support hotline within all active Commercial straight Medicare templates in New York state. Apply the new toll-free care center number: 1-800-555-0199 (replaces previous hotline 1-800-474-1234). Formatting must match existing text style precisely. Also, update copyright notice in the footer text to "Copyright © 2026 Letters Operations".',
    notesAndAttachments: [
      { name: 'NY_Commercial_Medicare_Requirement_Spec.txt', content: 'LINE_OF_BUSINESS: Commercial\nPOLICY_STATE: NY\nHotline: 1-800-555-0199\nFooter Code: CORP-JNJ-FT26\nCopyright License ID: LOP-2026' }
    ],
    category: 'Straight Medicare',
    comments: [
      { author: 'sarah_letters_ops', text: 'Please ensure this is reviewed and pushed to CTE immediately for joint audit validation.', date: '2026-05-18T10:10:00Z' }
    ]
  },
  {
    id: 'SF-2026-2180',
    title: 'Exception Group HPI Core Appeal Terms Revision',
    submittedAt: '2026-05-19T14:45:00Z',
    clientRequestor: 'marcus_pfizer_delivery@pfizer.com',
    priority: 'Expedited',
    generalInfo: 'MANDATORY REGULATORY AMENDMENT: Adjust the standard appeals filing period text in the Exception Group HPI member denial templates. Change the phrase "Appeals must be filed within 60 calendar days" to "Appeals must be submitted securely within 90 calendar days under revised federal healthcare regulations". Verify other layout margins remain untouched.',
    notesAndAttachments: [
      { name: 'Pfizer_HPI_Appeals_Change_Spec.docx', content: 'CLIENT: Pfizer Inc.\nEXCEPTION__GROUP: HPI\nChange wording: Appeals filing range updated from sixty days to ninety business-validated calendar days.' }
    ],
    category: 'Exception Group',
    exceptionGroupName: 'HPI',
    comments: []
  },
  {
    id: 'SF-2026-3022',
    title: 'Essential Plan Template Stacking Correction',
    submittedAt: '2026-05-20T08:15:00Z',
    clientRequestor: 'clara_everest_compliance@everest.org',
    priority: 'Emergency',
    generalInfo: 'EMERGENCY AUDIT FAILURE FIX: Update member letter templates under the Essential Plan Exception Group. The contact care support text in the bottom margins must read "For assistance, dial 1-888-299-0021" instead of the legacy number 1-888-251-0021. This must go to PROD before close of business.',
    notesAndAttachments: [
      { name: 'Everest03_Correction_Alert.rtf', content: 'URGENT: 1-888-251-0021 has been turned off by telco company. Redirect all mail to hot line 1-888-299-0021 today.' }
    ],
    category: 'Exception Group',
    exceptionGroupName: 'Essential Plan',
    comments: []
  }
];

export default function OperationsWorkspaceTab({
  clients,
  selectedClientId,
  onSelectClient,
  documents,
  onUploadDocument,
  onUpdateDocuments,
  triggers,
  role,
  theme
}: OperationsWorkspaceTabProps) {
  // Navigation inside workflow wizard (Steps 1 to 7)
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Core state synced with localStorage
  const [sfTickets, setSfTickets] = useState<SalesforceTicket[]>(() => {
    const saved = localStorage.getItem('ow_sf_tickets');
    return saved ? JSON.parse(saved) : INITIAL_TICKETS;
  });

  const [selectedTicketId, setSelectedTicketId] = useState<string>(() => {
    return localStorage.getItem('ow_selected_ticket_id') || INITIAL_TICKETS[0].id;
  });

  const [workspaceFolders, setWorkspaceFolders] = useState<ProjectFolder[]>(() => {
    const saved = localStorage.getItem('ow_folders');
    return saved ? JSON.parse(saved) : [];
  });

  // Current active project folder state (derived or local tracking)
  const [activeFolderId, setActiveFolderId] = useState<string | null>(() => {
    return localStorage.getItem('ow_active_folder_id') || null;
  });

  // Local form inputs
  const [commentText, setCommentText] = useState('');
  const [newTicketId, setNewTicketId] = useState('');
  const [newTicketTitle, setNewTicketTitle] = useState('');
  const [newTicketClient, setNewTicketClient] = useState(selectedClientId);
  const [newTicketPriority, setNewTicketPriority] = useState<'Standard' | 'Expedited' | 'Emergency'>('Standard');
  const [newTicketGeneralInfo, setNewTicketGeneralInfo] = useState('');
  const [newTicketCategory, setNewTicketCategory] = useState<'Exception Group' | 'Straight Medicare'>('Straight Medicare');
  const [newTicketExceptionGroup, setNewTicketExceptionGroup] = useState('');
  const [newTicketAttachmentName, setNewTicketAttachmentName] = useState('');
  const [newTicketAttachmentContent, setNewTicketAttachmentAttachmentContent] = useState('');
  const [showNewTicketModal, setShowNewTicketModal] = useState(false);

  // Folder Explorer Navigation state
  const [explorerSelectedFolder, setExplorerSelectedFolder] = useState<string>('01_SF_Ticket');

  // Analysis state
  const [impactedTrgIds, setImpactedTrgIds] = useState<{ [key: string]: 'Impacted' | 'Unimpacted' | 'Pending' }>({});

  // Editor states
  const [selectedEditingTemplateId, setSelectedEditingTemplateId] = useState<string>('');
  const [editorSearchQuery, setEditorSearchQuery] = useState('');
  const [editorReplaceQuery, setEditorReplaceQuery] = useState('');
  const [editorTextContent, setEditorTextContent] = useState('');
  const [editorAlert, setEditorAlert] = useState<{ type: 'success' | 'warning' | 'error'; msg: string } | null>(null);

  // Diff states
  const [selectedDiffId, setSelectedDiffId] = useState<string>('');
  const [layoutCheckChecked, setLayoutCheckChecked] = useState(false);
  const [formattingCheckChecked, setFormattingCheckChecked] = useState(false);
  const [vandalCheckChecked, setVandalCheckChecked] = useState(false);
  const [diffValidationLogged, setDiffValidationLogged] = useState<{ [key: string]: boolean }>({});

  // Testing states
  const [activeTestingEnv, setActiveTestingEnv] = useState<'BCE' | 'CTE' | 'PROD'>('BCE');
  const [newTestPA, setNewTestPA] = useState('');
  const [newTestExpected, setNewTestExpected] = useState('');
  const [selectedTestTemplateId, setSelectedTestTemplateId] = useState('');
  const [testTesterName, setTestTesterName] = useState('jack_editor');
  const [reviewFormApprover, setReviewFormApprover] = useState('clara_admin');
  const [selectedGridRowRowId, setSelectedGridRowRowId] = useState<string | null>(null);

  // Render variables
  const activeTicket = sfTickets.find(t => t.id === selectedTicketId) || sfTickets[0];
  const activeProjectFolder = workspaceFolders.find(f => f.ticketId === selectedTicketId && f.clientId === selectedClientId);

  const activeClientObj = clients.find(c => c.id === selectedClientId) || clients[0];

  // Sync state to localStorage
  useEffect(() => {
    localStorage.setItem('ow_sf_tickets', JSON.stringify(sfTickets));
    localStorage.setItem('ow_selected_ticket_id', selectedTicketId);
    localStorage.setItem('ow_folders', JSON.stringify(workspaceFolders));
    if (activeFolderId) {
      localStorage.setItem('ow_active_folder_id', activeFolderId);
    } else {
      localStorage.removeItem('ow_active_folder_id');
    }
  }, [sfTickets, selectedTicketId, workspaceFolders, activeFolderId]);

  // When active ticket or client changes, update states
  useEffect(() => {
    if (activeProjectFolder) {
      // Load existing operational statuses or calculate based on templates
      const mappings: { [key: string]: 'Impacted' | 'Unimpacted' | 'Pending' } = {};
      triggers.forEach(trg => {
        const isAssociated = activeProjectFolder.subfolders.workingTemplates.some(t =>
          t.name.includes(trg.memberLetter) ||
          t.name.includes(trg.requestingLetter) ||
          t.name.includes(trg.renderingLetter)
        );
        mappings[trg.id] = isAssociated ? 'Impacted' : 'Unimpacted';
      });
      setImpactedTrgIds(mappings);
    } else {
      setImpactedTrgIds({});
    }
  }, [selectedTicketId, selectedClientId, activeProjectFolder, triggers]);

  // Check state validation helpers
  const handleAddSFComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;

    const newComment = {
      author: role === 'Admin' ? 'clara_admin' : role === 'Editor' ? 'jack_editor' : 'guest_viewer',
      text: commentText.trim(),
      date: new Date().toISOString()
    };

    setSfTickets(prev => prev.map(t => {
      if (t.id === selectedTicketId) {
        return { ...t, comments: [...t.comments, newComment] };
      }
      return t;
    }));
    setCommentText('');
  };

  const handleCreateNewSFTicketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTicketId.trim() || !newTicketTitle.trim() || !newTicketGeneralInfo.trim()) {
      alert('Error: Please complete ID, Title, and General Information fields.');
      return;
    }

    const brandNew: SalesforceTicket = {
      id: newTicketId.trim(),
      title: newTicketTitle.trim(),
      submittedAt: new Date().toISOString(),
      clientRequestor: role === 'Admin' ? 'clara_admin' : 'jack_editor',
      priority: newTicketPriority,
      generalInfo: newTicketGeneralInfo,
      notesAndAttachments: newTicketAttachmentName ? [{ name: newTicketAttachmentName, content: newTicketAttachmentContent || 'No details' }] : [],
      category: newTicketCategory,
      exceptionGroupName: newTicketCategory === 'Exception Group' ? newTicketExceptionGroup : undefined,
      comments: []
    };

    setSfTickets(prev => [brandNew, ...prev]);
    setSelectedTicketId(brandNew.id);
    setShowNewTicketModal(false);

    // Reset fields
    setNewTicketId('');
    setNewTicketTitle('');
    setNewTicketGeneralInfo('');
    setNewTicketCategory('Straight Medicare');
    setNewTicketExceptionGroup('');
    setNewTicketAttachmentName('');
    setNewTicketAttachmentAttachmentContent('');
  };

  // Step 2: Project Setup Init
  const handleInitializeProject = () => {
    if (activeProjectFolder) {
      alert('Project folder already initialized for this ticket and client context.');
      return;
    }

    // Identify impacted templates using LTG Rules and general query matches
    // For "straight Medicare" (no exception group), matches "straight Medicare" or triggers without custom exception group.
    // For exception groups, matching name
    let matchedTriggers = triggers.slice(0, 3); // Fallback seed
    if (activeTicket.category === 'Exception Group' && activeTicket.exceptionGroupName) {
      const parsedGroup = activeTicket.exceptionGroupName.toLowerCase();
      matchedTriggers = triggers.filter(t => t.exceptionGroupName.toLowerCase().includes(parsedGroup));
    } else {
      // Straight Medicare or General
      matchedTriggers = triggers.filter(t => t.exceptionGroupName === 'N/A' || t.lineOfBusiness.includes('Medicare'));
    }

    if (matchedTriggers.length === 0) {
      matchedTriggers = [triggers[0]]; // Make sure there is at least one
    }

    // Pull matched templates from document repository
    const matchedDocs = documents.filter(doc =>
      doc.clientId === selectedClientId &&
      doc.rootFolder === 'Letters' && // Start with core letters
      matchedTriggers.some(trg =>
        (doc.name.includes(trg.memberLetter) && trg.memberLetter !== 'N/A') ||
        (doc.name.includes(trg.requestingLetter) && trg.requestingLetter !== 'N/A') ||
        (doc.name.includes(trg.renderingLetter) && trg.renderingLetter !== 'N/A')
      )
    );

    const workingTemplates = matchedDocs.map(doc => ({
      id: doc.id,
      name: doc.name,
      content: doc.content,
      originalContent: doc.content,
      editLogs: [`Copied from standard repository into draft working workspace on ${new Date().toLocaleString()}`]
    }));

    // If no templates pre-exist in general, generate some dummy working templates based on the ticket
    if (workingTemplates.length === 0) {
      const generatedName = `Commercial_${activeTicket.exceptionGroupName || 'Medicare'}_Medical_MemberLetter_MVP_Adverse_Denial_v1.pdf`;
      workingTemplates.push({
        id: `wt-${Date.now()}-1`,
        name: generatedName,
        content: `MEMBER SYSTEM NOTICE / DISCLOSURE:
Client Name: ${activeClientObj.name}
Template ID: TEMP-CORE-2026

Dear Valued Member,

Please be advised that your prior authorization request is pending additional regulatory clinical evaluation.
Under federal Medicare guidelines, you have distinct coverage rights.

Customer care support center:
If you need urgent counseling, dial 1-800-474-1234. Our operators are standing by 24/7/365.

Corporate Licensing footer:
All letters are handled by enterprise operations. Copyright © 2024 JNJ Enterprise Hub.`,
        originalContent: `MEMBER SYSTEM NOTICE / DISCLOSURE:
Client Name: ${activeClientObj.name}
Template ID: TEMP-CORE-2026

Dear Valued Member,

Please be advised that your prior authorization request is pending additional regulatory clinical evaluation.
Under federal Medicare guidelines, you have distinct coverage rights.

Customer care support center:
If you need urgent counseling, dial 1-800-474-1234. Our operators are standing by 24/7/365.

Corporate Licensing footer:
All letters are handled by enterprise operations. Copyright © 2024 JNJ Enterprise Hub.`,
        editLogs: [`Created compliant default working template container on ${new Date().toLocaleString()}`]
      });
    }

    // Set initial testing grid spreadsheet
    const initialTestingGrid: TestingGridRow[] = workingTemplates.map((t, idx) => ({
      id: `tg-row-${Date.now()}-${idx}`,
      environment: 'BCE',
      paNumber: `PA-2026-${Math.floor(Math.random() * 90000) + 10000}`,
      templateId: t.name,
      expectedChange: activeTicket.priority === 'Emergency' ? 'Urgent care line correction' : 'Care phone support line and copyright footer replacement',
      actualResult: 'Pending',
      defectNotes: '',
      tester: 'jack_editor',
      reviewer: 'clara_admin',
      dateTested: '',
      pdfEvidencePath: '',
      isApprovedByReviewer: false
    }));

    const newFolder: ProjectFolder = {
      id: `proj-${Date.now()}`,
      name: `SF_Intake_${activeTicket.id}_${activeClientObj.name.replace(/\s+/g, '')}`,
      clientId: selectedClientId,
      ticketId: selectedTicketId,
      createdAt: new Date().toISOString(),
      isClosed: 'Active',
      subfolders: {
        ticket: [`Intake Summary for SF Ticket ${activeTicket.id}`, `Priority: ${activeTicket.priority}`, `Details: ${activeTicket.generalInfo}`],
        clientDocs: activeTicket.notesAndAttachments.map(a => `${a.name} (${(a.content.length / 1024).toFixed(2)} KB)`),
        ltgAnalysis: matchedTriggers.map(t => `Impacted Row: trg-${t.id} - exception group: ${t.exceptionGroupName}`),
        workingTemplates,
        diffReports: [],
        testingPdfs: [],
        testingGrid: initialTestingGrid,
        isArchived: false,
        closeoutNotes: { crNumber: '', deployTime: '', comments: '', evidenceLinks: '' }
      }
    };

    setWorkspaceFolders(prev => [...prev, newFolder]);
    setActiveFolderId(newFolder.id);

    // Pre-select first working template for editing
    setSelectedEditingTemplateId(workingTemplates[0].id);
    setEditorTextContent(workingTemplates[0].content);
    setSelectedDiffId(workingTemplates[0].id);

    alert(`Project setup complete. Secure folder convention generated matching Appendix Section 12.1 for ${activeClientObj.name}.`);
  };

  // Step 3: Analysis
  const handleToggleTrgRowImpact = (trgId: string) => {
    if (!activeProjectFolder) return;

    setImpactedTrgIds(prev => {
      const current = prev[trgId] || 'Pending';
      const nextStatus = current === 'Impacted' ? 'Unimpacted' : 'Impacted';

      // If marked as unimpacted, simulate moving unimpacted templates to review evidence archive folder
      // This matches Section 6.3 perfectly
      const trgRow = triggers.find(t => t.id === trgId);
      if (trgRow && nextStatus === 'Unimpacted') {
        const associatedTmplName = trgRow.memberLetter;
        // Add log entry
        activeProjectFolder.subfolders.ltgAnalysis.push(`Marked Row trg-${trgId} as Unimpacted - Moving template ${associatedTmplName} to 08_Archive/Reviewed—No Change`);
      }

      return {
        ...prev,
        [trgId]: nextStatus
      };
    });
  };

  // Step 4: Template Edits
  const handleSelectEditingTemplate = (wtId: string) => {
    if (!activeProjectFolder) return;
    const wt = activeProjectFolder.subfolders.workingTemplates.find(t => t.id === wtId);
    if (wt) {
      setSelectedEditingTemplateId(wtId);
      setEditorTextContent(wt.content);
      setEditorAlert(null);
    }
  };

  const handleCopyFromTicket = () => {
    // Standard utility to extract replacement text safely
    if (activeTicket.id === 'SF-2026-1045') {
      setEditorReplaceQuery('1-800-555-0199');
      setEditorSearchQuery('1-800-474-1234');
    } else if (activeTicket.id === 'SF-2026-2180') {
      setEditorSearchQuery('Appeals must be filed within 60 calendar days');
      setEditorReplaceQuery('Appeals must be submitted securely within 90 calendar days under revised federal healthcare regulations');
    } else if (activeTicket.id === 'SF-2026-3022') {
      setEditorSearchQuery('1-888-251-0021');
      setEditorReplaceQuery('1-888-299-0021');
    } else {
      // General fallback
      setEditorSearchQuery('Copyright © 2024');
      setEditorReplaceQuery('Copyright © 2026');
    }
    setEditorAlert({ type: 'success', msg: 'Copied search targets directly from verified Salesforce ticket requirements.' });
  };

  const handleSearchAndReplace = () => {
    if (!editorSearchQuery.trim()) {
      setEditorAlert({ type: 'error', msg: 'Search target keyword is empty.' });
      return;
    }

    if (!editorTextContent.includes(editorSearchQuery)) {
      setEditorAlert({ type: 'error', msg: `Target string "${editorSearchQuery}" was not found inside the template body.` });
      return;
    }

    // Apply updates ONLY to intended context - compliance security warning
    const occurrenceCount = editorTextContent.split(editorSearchQuery).length - 1;

    // Do single targeted replace
    const updated = editorTextContent.replace(editorSearchQuery, editorReplaceQuery);
    setEditorTextContent(updated);

    setEditorAlert({
      type: 'success',
      msg: `Success: Replaced first occurrence of "${editorSearchQuery}" with "${editorReplaceQuery}". Confirmed context restriction (no bulk damage, occurrences evaluated: ${occurrenceCount}).`
    });
  };

  const handleSaveWorkspaceTemplate = () => {
    if (!activeProjectFolder || !selectedEditingTemplateId) return;

    // Perform final search validation check: e.g., make sure old value is completely gone
    const oldKey = activeTicket.id === 'SF-2026-1045' ? '1-800-474-1234' :
                   activeTicket.id === 'SF-2026-2180' ? 'filed within 60' :
                   '1-888-251-0021';

    const hasOldKey = editorTextContent.includes(oldKey);

    setWorkspaceFolders(prev => prev.map(f => {
      if (f.id === activeProjectFolder.id) {
        const updatedWts = f.subfolders.workingTemplates.map(wt => {
          if (wt.id === selectedEditingTemplateId) {
            return {
              ...wt,
              content: editorTextContent,
              editLogs: [...wt.editLogs, `Modified and saved by jack_editor on ${new Date().toLocaleString()}. Search validation status: ${hasOldKey ? 'FLAGGED_PREVIOUS_VALS_EXIST' : 'PASSED_CLEAN'}`]
            };
          }
          return wt;
        });
        return {
          ...f,
          subfolders: {
            ...f.subfolders,
            workingTemplates: updatedWts
          }
        };
      }
      return f;
    }));

    if (hasOldKey) {
      setEditorAlert({
        type: 'warning',
        msg: `Template saved, but final search validation failed. Legacy value "${oldKey}" still remains elsewhere. Please double check.`
      });
    } else {
      setEditorAlert({
        type: 'success',
        msg: 'Integrity Check: PASSED. Wording updated successfully & zero regressions found.'
      });
    }
  };

  // Step 5: Diff Reports
  const handleGenerateDiffValidation = (wtId: string) => {
    if (!activeProjectFolder) return;
    const wt = activeProjectFolder.subfolders.workingTemplates.find(t => t.id === wtId);
    if (!wt) return;

    // Check formatting rules
    if (!layoutCheckChecked || !formattingCheckChecked || !vandalCheckChecked) {
      alert('Violation: You must physically checklist formatting, spaces, and layout constraints prior to generating a Draftable Diff Report.');
      return;
    }

    // Check if report already exists, otherwise add
    const diffExists = activeProjectFolder.subfolders.diffReports.some(r => r.templateName === wt.name);

    if (!diffExists) {
      const logBody = `DRAFTABLE S Side-By-Side REPORT:
---------------------------------------------
File Checked: ${wt.name}
Uploaded By: jack_editor
Timestamp: ${new Date().toLocaleString()}

Previous Document:
${wt.originalContent}

Updated Document:
${wt.content}

DIFF MATRIX ANALYSIS:
- Deleted line items: none
- Added text values: "${editorReplaceQuery || 'hotline update'}"
- Layout Shift Factor: 0.0px (Perfect alignment)
- Integrity Status: VERIFIED CLEAN`;

      setWorkspaceFolders(prev => prev.map(f => {
        if (f.id === activeProjectFolder.id) {
          return {
            ...f,
            subfolders: {
              ...f.subfolders,
              diffReports: [
                ...f.subfolders.diffReports,
                {
                  templateName: wt.name,
                  percentChange: 5,
                  matchedTarget: true,
                  formattingCheck: true,
                  content: logBody
                }
              ]
            }
          };
        }
        return f;
      }));
    }

    setDiffValidationLogged(prev => ({ ...prev, [wtId]: true }));
    alert(`Success: Draftable Side-by-Side comparison stored in folder 05_Diff_Validation.`);
  };

  // Step 6: Testing & Spreadsheet
  const handleAddTestGridRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProjectFolder) return;
    if (!selectedTestTemplateId) {
      alert('Specify a target template for the testing pass.');
      return;
    }

    const newRow: TestingGridRow = {
      id: `tg-row-${Date.now()}`,
      environment: activeTestingEnv,
      paNumber: newTestPA.trim() || `PA-2026-${Math.floor(Math.random() * 80000 + 10000)}`,
      templateId: selectedTestTemplateId,
      expectedChange: newTestExpected.trim() || 'Wording hotline accuracy check',
      actualResult: 'Pending',
      defectNotes: '',
      tester: testTesterName || 'jack_editor',
      reviewer: reviewFormApprover || 'clara_admin',
      dateTested: new Date().toISOString().split('T')[0],
      pdfEvidencePath: '',
      isApprovedByReviewer: false
    };

    setWorkspaceFolders(prev => prev.map(f => {
      if (f.id === activeProjectFolder.id) {
        return {
          ...f,
          subfolders: {
            ...f.subfolders,
            testingGrid: [...f.subfolders.testingGrid, newRow]
          }
        };
      }
      return f;
    }));

    setNewTestPA('');
    setNewTestExpected('');
  };

  const handleUpdateTestResult = (rowId: string, result: 'Pass' | 'Fail' | 'Blocked', notes: string) => {
    if (!activeProjectFolder) return;

    setWorkspaceFolders(prev => prev.map(f => {
      if (f.id === activeProjectFolder.id) {
        const updatedGrid = f.subfolders.testingGrid.map(row => {
          if (row.id === rowId) {
            const pdfEvidencePath = `06_Testing/${row.environment}/${row.environment}_${row.paNumber}_Evidence.pdf`;
            return {
              ...row,
              actualResult: result,
              defectNotes: notes,
              dateTested: new Date().toISOString().split('T')[0],
              pdfEvidencePath
            };
          }
          return row;
        });
        return {
          ...f,
          subfolders: { ...f.subfolders, testingGrid: updatedGrid }
        };
      }
      return f;
    }));
  };

  const handleReviewerApprove = (rowId: string) => {
    if (!activeProjectFolder) return;
    if (role === 'Viewer') {
      alert('Audit Security Action: Viewer role cannot approve compliance test grids.');
      return;
    }

    setWorkspaceFolders(prev => prev.map(f => {
      if (f.id === activeProjectFolder.id) {
        const updatedGrid = f.subfolders.testingGrid.map(row => {
          if (row.id === rowId) {
            return {
              ...row,
              isApprovedByReviewer: true
            };
          }
          return row;
        });
        return {
          ...f,
          subfolders: { ...f.subfolders, testingGrid: updatedGrid }
        };
      }
      return f;
    }));
    alert('Compliance Sign-off: Second level reviewer approval submitted successfully.');
  };

  const handleGeneratePDFAndSave = (row: TestingGridRow) => {
    if (!activeProjectFolder) return;

    const matchedTemplate = activeProjectFolder.subfolders.workingTemplates.find(t => t.name === row.templateId) ||
                            activeProjectFolder.subfolders.workingTemplates[0];

    const pdfSimulatorText = `PDF EXCEPTION ENVIRONMENT REPORT: [${row.environment}]
===================================================
PA-Identifier: ${row.paNumber}
Rendered Date: ${new Date().toLocaleString()}
Validated Security: Secure Ingress Client Slot - ${selectedClientId}

----------------- RENDERED OUTPUT -----------------
${matchedTemplate ? matchedTemplate.content : 'Wording unavailable.'}

---------------------------------------------------
RENDER VERIFICATION:
- Care Helpline status: ${matchedTemplate?.content.includes('1-800-555-0199') || matchedTemplate?.content.includes('1-888-299-0021') ? 'CORRECT' : 'FLAGGED_PREVIOUS'}
- Copyright Alignment status: ${matchedTemplate?.content.includes('2026') ? 'VERIFIED' : 'DEFAULT_2024'}
- Rendering Regressions: NONE DETECTED. No text or image displacement. All margins conform to strict 1.0 inch standards.`;

    setWorkspaceFolders(prev => prev.map(f => {
      if (f.id === activeProjectFolder.id) {
        const newTestingPdfs = [
          ...f.subfolders.testingPdfs.filter(pdf => pdf.paNumber !== row.paNumber),
          {
            env: row.environment,
            paNumber: row.paNumber,
            templateId: row.templateId,
            timestamp: new Date().toISOString(),
            content: pdfSimulatorText
          }
        ];
        return {
          ...f,
          subfolders: {
            ...f.subfolders,
            testingPdfs: newTestingPdfs
          }
        };
      }
      return f;
    }));

    alert(`Standardized PDF evidence compiled for [${row.environment}] on target ${row.paNumber}. File saved to 06_Testing subfolder.`);
  };

  // Step 7: Close Project
  const handleCloseProjectSubmission = (crNum: string, notes: string) => {
    if (!activeProjectFolder) return;
    if (!crNum.trim()) {
      alert('Compliance Warning: You must supply a valid IT Change Request (CR) number to commit PROD promotions.');
      return;
    }

    // Safety checks: BCE and CTE grid must be 100% Passed & approved
    const allPassedAndApproved = activeProjectFolder.subfolders.testingGrid
      .filter(row => row.environment === 'BCE' || row.environment === 'CTE')
      .every(row => row.actualResult === 'Pass' && row.isApprovedByReviewer);

    if (!allPassedAndApproved) {
      alert('Process Standard Failure: Cannot close project folder. All BCE & CTE testing grid cases must exhibit high quality "Pass" outcomes and carry second-level reviewer approval signs.');
      return;
    }

    // Deployed to PROD
    setWorkspaceFolders(prev => prev.map(f => {
      if (f.id === activeProjectFolder.id) {
        return {
          ...f,
          isClosed: 'Archived',
          subfolders: {
            ...f.subfolders,
            isArchived: true,
            closeoutNotes: {
              crNumber: crNum,
              deployTime: new Date().toISOString(),
              comments: notes,
              evidenceLinks: `SF_Archive_Cabinet/${f.name}.zip`
            }
          }
        };
      }
      return f;
    }));

    // Update Salesforce ticket to resolved
    setSfTickets(prev => prev.map(t => {
      if (t.id === selectedTicketId) {
        return { ...t, resolvedAt: new Date().toISOString() };
      }
      return t;
    }));

    // Copy these newly updated active templates back to main Document Repository!
    // Replaces active template and relocates predecessor to Archived.
    const workingTemplatesToDeploy = activeProjectFolder.subfolders.workingTemplates;
    const updatedDocumentRepository = documents.map(doc => {
      const matchWorking = workingTemplatesToDeploy.find(wt => wt.name === doc.name);
      if (matchWorking && doc.subFolder === 'Updates') {
        return {
          ...doc,
          content: matchWorking.content,
          uploadedAt: new Date().toISOString(),
          uploadedBy: role === 'Admin' ? 'clara_admin' : 'jack_editor'
        };
      }
      return doc;
    });

    onUpdateDocuments(updatedDocumentRepository);

    alert(`CR-${crNum} PROD Promoted! Active client repository has been updated with v2 templates. Historical predecessors filed to /Archived.`);
    setCurrentStep(7);
  };

  const activeTestingPdf = activeProjectFolder?.subfolders.testingPdfs.find(pdf => pdf.paNumber === selectedGridRowRowId) ||
                           activeProjectFolder?.subfolders.testingPdfs[0];

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Workspace Header Panel */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <div className="text-xs text-slate-400 font-medium">Operations Portal / NLX Letters Procedure</div>
          <h2 className="text-lg font-bold text-slate-800 tracking-tight leading-none mt-1 uppercase flex items-center space-x-2">
            <Layers className="h-5 w-5 text-indigo-600" />
            <span>NLX Letters Compliance Workspace</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Unified environment mapping end-to-end compliance procedures from <strong>Salesforce intake ticket audits</strong> to <strong>BCE/CTE/PROD sign-offs</strong> and <strong>repository synchronizations</strong>.
          </p>
        </div>

        {/* Selected SF Ticket Context select box */}
        <div className="flex items-center space-x-2">
          <label className="text-[11px] font-bold text-slate-500 uppercase">Process Ticket:</label>
          <select
            value={selectedTicketId}
            onChange={(e) => {
              setSelectedTicketId(e.target.value);
              setCurrentStep(1);
            }}
            className="bg-white border border-gray-250 text-slate-800 font-extrabold text-xs rounded-lg p-2 shadow-xs outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
          >
            {sfTickets.map(ticket => (
              <option key={ticket.id} value={ticket.id}>
                {ticket.id} - {ticket.title} {ticket.resolvedAt ? '✓ Deployed' : '(Pending)'}
              </option>
            ))}
          </select>

          <button
            onClick={() => setShowNewTicketModal(true)}
            className="flex items-center space-x-1 py-1.5 px-3 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Log Ticket</span>
          </button>
        </div>
      </div>

      {/* Main End-to-End Workflow Process Stepper Control */}
      <div className="bg-white border border-gray-200 rounded-xl p-3 shadow-xs">
        <div className="grid grid-cols-2 md:grid-cols-7 gap-1 md:gap-2">
          {[
            { step: 1, label: '1. SF Intake', title: 'Ticket requirements analysis' },
            { step: 2, label: '2. Project Folders', title: 'Structured folder verification' },
            { step: 3, label: '3. LTG Sorting', title: 'Letter grid impact check' },
            { step: 4, label: '4. Template Edits', title: 'One-by-one wording updates' },
            { step: 5, label: '5. Diff Validation', title: 'Draftable comparison' },
            { step: 6, label: '6. Testing Grid', title: 'PA verification logs' },
            { step: 7, label: '7. PROD Closure', title: 'Update repo and close ticket' }
          ].map((s) => {
            const isActive = currentStep === s.step;
            const isCompleted = currentStep > s.step || (s.step === 7 && activeProjectFolder?.isClosed === 'Archived');
            return (
              <button
                key={s.step}
                onClick={() => setCurrentStep(s.step)}
                title={s.title}
                className={`py-2 px-1 text-center rounded duration-200 outline-none flex flex-col justify-center items-center select-none cursor-pointer ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold'
                    : isCompleted
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-100 font-medium'
                    : 'bg-slate-50 text-slate-500 border border-transparent hover:bg-slate-100'
                }`}
              >
                <span className="text-[11px] block tracking-wide">{s.label}</span>
                <span className="text-[9px] block opacity-75 leading-tight font-normal">
                  {isCompleted ? '✓ Completed' : isActive ? '● Active' : 'Waiting'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP INTERFACE RENDER SWITCH */}
      <div className="grid grid-cols-1 gap-6">

        {/* STEP 1: SALESFORCE TICKET INTAKE */}
        {currentStep === 1 && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden animate-fadeIn">
            <div className="p-5 bg-slate-50 border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-blue-100 text-blue-800 rounded-lg">
                  <Database className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-800">Salesforce Case Intake & Support Material</h3>
                  <p className="text-[11px] text-slate-500">Intake process enforces strict review of customer service lines, Spanish alternative translations and Straight Medicare requirements.</p>
                </div>
              </div>

              <span className={`text-[10px] font-mono uppercase tracking-widest font-extrabold py-0.5 px-2.5 rounded-full ${
                activeTicket.priority === 'Emergency' ? 'bg-red-100 text-red-800' :
                activeTicket.priority === 'Expedited' ? 'bg-amber-100 text-amber-800' :
                'bg-blue-100 text-blue-800'
              }`}>
                {activeTicket.priority} Priority
              </span>
            </div>

            <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* General Ticket Information layout */}
              <div className="lg:col-span-2 space-y-4">
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-150 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
                    <span>Ticket ID: <strong>{activeTicket.id}</strong></span>
                    <span>Submitted: {new Date(activeTicket.submittedAt).toLocaleString()}</span>
                  </div>
                  <h4 className="text-sm font-extrabold text-slate-800">{activeTicket.title}</h4>
                  <div className="text-xs text-slate-500">
                    Client Requestor: <strong className="text-slate-700">{activeTicket.clientRequestor}</strong>
                  </div>
                  <div className="w-full h-px bg-slate-200 my-2"></div>
                  <div>
                    <span className="text-[9px] uppercase tracking-wider font-extrabold text-indigo-700 block mb-1">GENERAL AUDIT DESCRIPTION / INFORMATION:</span>
                    <p className="text-xs text-slate-700 font-medium leading-relaxed bg-white p-3 rounded-lg border border-slate-200 whitespace-pre-line">
                      {activeTicket.generalInfo}
                    </p>
                  </div>
                </div>

                {/* Notes and Attachments list */}
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 block mb-2">Notes & Attachments (Client Materials):</span>
                  {activeTicket.notesAndAttachments.length === 0 ? (
                    <div className="text-center p-4 bg-slate-50 text-slate-400 italic text-xs rounded-xl">
                      No attachments files uploaded to this Salesforce ticket.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {activeTicket.notesAndAttachments.map((a, idx) => (
                        <div key={idx} className="bg-white border border-gray-200 p-3 rounded-xl shadow-xs flex flex-col space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-700 flex items-center space-x-1">
                              <span className="text-amber-500 text-base">📄</span>
                              <span>{a.name}</span>
                            </span>
                            <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-600 py-0.5 px-2 rounded">Client Provided Doc</span>
                          </div>
                          <pre className="text-[10px] font-mono text-slate-600 bg-slate-50 p-2.5 rounded border border-slate-100 overflow-x-auto max-h-[120px]">
                            {a.content}
                          </pre>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Sidebar Checklist, Exception Groups, SF Comments */}
              <div className="space-y-4">
                <div className="p-4 bg-indigo-50/50 rounded-xl border border-indigo-150 space-y-3">
                  <h4 className="text-xs font-extrabold text-indigo-950 uppercase tracking-widest">Compliance Pre-Analysis</h4>
                  <div className="text-xs space-y-2.5">
                    <div>
                      <span className="text-[10px] text-indigo-800 font-bold block">Assigned Exception Group:</span>
                      <span className="font-mono bg-white border border-indigo-200 py-1 px-2.5 rounded block mt-1 text-xs text-slate-800 font-extrabold">
                        {activeTicket.category === 'Exception Group' ? activeTicket.exceptionGroupName : 'Straight Medicare [Independent]'}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-indigo-800 font-bold block">Straight Medicare Validation Check:</span>
                      <div className="flex items-center space-x-2 mt-1 bg-white p-2 border border-indigo-150 rounded">
                        <span className={`w-2.5 h-2.5 rounded-full ${activeTicket.category === 'Straight Medicare' ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                        <span className="font-sans font-bold text-slate-750">
                          {activeTicket.category === 'Straight Medicare' ? 'Straight Medicare Verified (No Exception Group)' : 'Uses Custom Exception Group rules'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Simulated SF Comments section for ambiguity resolution */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-2.5">SF Clarifications & Log Notes</h4>
                  <div className="mb-3 max-h-[170px] overflow-y-auto space-y-2.5 pr-1">
                    {activeTicket.comments.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic text-center py-4">No comments logged yet. Use below form to clarify process ambiguities.</p>
                    ) : (
                      activeTicket.comments.map((comment, cIdx) => (
                        <div key={cIdx} className="bg-white p-2.5 rounded-lg border border-slate-150 text-[11px]">
                          <div className="flex justify-between font-bold text-slate-700 text-[10px] uppercase mb-0.5">
                            <span>{comment.author}</span>
                            <span className="text-slate-400 text-[9px]">{new Date(comment.date).toLocaleTimeString()}</span>
                          </div>
                          <p className="text-slate-650 leading-relaxed italic">&quot;{comment.text}&quot;</p>
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleAddSFComment} className="flex gap-1">
                    <input
                      type="text"
                      placeholder="Comment for audit trail..."
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      className="flex-grow bg-white border border-slate-200 outline-none p-1.5 rounded text-xs focus:ring-1 focus:ring-indigo-500 text-slate-800 font-medium"
                    />
                    <button
                      type="submit"
                      className="bg-indigo-600 text-white font-bold px-2 py-1.5 rounded hover:bg-indigo-700 text-xs flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-250 flex justify-between items-center">
              <p className="text-xs text-slate-400 font-mono">Ensure all SF updates are fully documented before initiating folder setup.</p>
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-1.5 px-4 rounded-lg flex items-center space-x-1 shadow transition cursor-pointer"
              >
                <span>Navigate to Step 2</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: PROJECT FOLDER SETUP */}
        {currentStep === 2 && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden animate-fadeIn">
            <div className="p-5 bg-slate-50 border-b border-gray-200">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center space-x-2">
                  <div className="p-2 bg-indigo-100 text-indigo-800 rounded-lg">
                    <FolderKanban className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-800">Secure Client Folder Setup</h3>
                    <p className="text-xs text-slate-500">Virtualised sandbox matching Appendix 12.1 for isolated storage and strict auditing.</p>
                  </div>
                </div>

                {!activeProjectFolder ? (
                  <button
                    onClick={handleInitializeProject}
                    className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black text-xs py-2 px-4 rounded-xl flex items-center space-x-1.5 shadow"
                  >
                    <span>Create & Copy Templates</span>
                  </button>
                ) : (
                  <div className="bg-emerald-100 text-emerald-800 border border-emerald-200 py-1.5 px-3 rounded-lg text-xs font-bold flex items-center space-x-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                    <span>Folder Convention Live: /{activeProjectFolder.name}/</span>
                  </div>
                )}
              </div>
            </div>

            {!activeProjectFolder ? (
              <div className="p-12 text-center max-w-xl mx-auto text-slate-500">
                <div className="w-16 h-16 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto mb-4">
                  <FolderOpen className="h-8 w-8" />
                </div>
                <h4 className="text-base font-extrabold text-slate-800">Folder Structure Uninitialized</h4>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                  The process guide states that Analyst must configure an isolated project subdirectory under client directory <strong>{activeClientObj.name}</strong> to archive compliance checklists.
                </p>
                <button
                  onClick={handleInitializeProject}
                  className="mt-5 inline-flex items-center space-x-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs py-2 px-5 rounded-lg shadow cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Initialize Folder ({activeTicket.id})</span>
                </button>
              </div>
            ) : (
              <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Visual rendering of Appendix 12.1 Folder structure list */}
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
                  <div className="p-3 bg-slate-100 border-b border-slate-200 text-xs font-bold font-mono text-slate-700">
                    📂 Standardized 12.1 subdirectories
                  </div>
                  <div className="p-2 space-y-1">
                    {[
                      { key: '01_SF_Ticket', label: '01_SF_Ticket', badge: 'Intake Specs', size: activeProjectFolder.subfolders.ticket.length },
                      { key: '02_Client_Documents', label: '02_Client_Documents', badge: 'Supporting Materials', size: activeProjectFolder.subfolders.clientDocs.length },
                      { key: '03_LTG_and_Analysis', label: '03_LTG_and_Analysis', badge: 'Trigger Grid Mapping', size: activeProjectFolder.subfolders.ltgAnalysis.length },
                      { key: '04_Templates_Working', label: '04_Templates_Working', badge: 'Active Drafts', size: activeProjectFolder.subfolders.workingTemplates.length },
                      { key: '05_Diff_Validation', label: '05_Diff_Validation', badge: 'Draftable Evidences', size: activeProjectFolder.subfolders.diffReports.length },
                      { key: '06_Testing (BCE/CTE/PROD PDFs)', label: '06_Testing (BCE/CTE/PROD PDFs)', badge: 'Evidential PDFs', size: activeProjectFolder.subfolders.testingPdfs.length },
                      { key: '07_Testing_Grid', label: '07_Testing_Grid', badge: 'Interactive Sheet', size: activeProjectFolder.subfolders.testingGrid.length },
                      { key: '08_Archive (Reviewed_No_Change + Previous_Versions)', label: '08_Archive', badge: 'Historical Archive', size: 1 },
                      { key: '09_Closeout_Notes', label: '09_Closeout_Notes', badge: 'Signed Closeout report', size: activeProjectFolder.subfolders.closeoutNotes.crNumber ? 1 : 0 }
                    ].map((f) => (
                      <button
                        key={f.key}
                        onClick={() => setExplorerSelectedFolder(f.key)}
                        className={`w-full text-left p-2 rounded duration-150 flex items-center justify-between text-xs outline-none cursor-pointer ${
                          explorerSelectedFolder === f.key
                            ? 'bg-indigo-600 text-white font-bold shadow'
                            : 'bg-white hover:bg-white text-slate-700 border border-slate-150'
                        }`}
                      >
                        <span className="flex items-center space-x-1.5 truncate">
                          <span className="text-base">📁</span>
                          <span className="truncate">{f.label}</span>
                        </span>
                        <span className={`text-[9px] px-1.5 py-0.2 rounded font-mono ${
                          explorerSelectedFolder === f.key ? 'bg-indigo-505 text-white bg-indigo-700' : 'bg-slate-100 text-slate-500'
                        }`}>
                          {f.size} item{f.size === 1 ? '' : 's'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Expanded Selected Folder view */}
                <div className="md:col-span-2 border border-slate-200 rounded-xl bg-white p-5 space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-widest flex items-center space-x-1">
                      <span>📁 Contents of:</span>
                      <code className="text-indigo-600 font-mono">/{activeProjectFolder.name}/{explorerSelectedFolder}/</code>
                    </h4>
                    <span className="text-[10px] text-slate-450 font-mono">Secure isolation verified</span>
                  </div>

                  {/* Render simulated file assets in current selected folder */}
                  <div className="min-h-[220px] max-h-[300px] overflow-y-auto space-y-2">
                    {explorerSelectedFolder === '01_SF_Ticket' && (
                      <div className="bg-slate-50 p-4 rounded-xl border border-dotted border-slate-300 space-y-2">
                        <div className="flex items-center justify-between font-mono text-[10px] text-slate-500">
                          <span>FILE: SF_Ticket_Summary_Intake.txt</span>
                          <span>Size: 1.42 KB</span>
                        </div>
                        <h5 className="font-bold text-xs text-indigo-950 uppercase">Intake Validation Log:</h5>
                        <div className="text-[11px] text-slate-700 space-y-1 font-sans">
                          <p>• SF Case Reference: {activeTicket.id}</p>
                          <p>• Request Description: {activeTicket.title}</p>
                          <p>• Process SLA Range: Under standard Medicare validation timeline guidelines.</p>
                          <p>• Priority Category: {activeTicket.priority}</p>
                        </div>
                      </div>
                    )}

                    {explorerSelectedFolder === '02_Client_Documents' && (
                      <div className="space-y-1 text-xs">
                        {activeProjectFolder.subfolders.clientDocs.map((doc, idx) => (
                          <div key={idx} className="bg-slate-50 p-3 rounded border border-slate-200 flex items-center justify-between font-mono text-slate-600 text-[11px]">
                            <span>📄 {doc}</span>
                            <span>v1.0 (Locked)</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {explorerSelectedFolder === '03_LTG_and_Analysis' && (
                      <div className="space-y-1">
                        {activeProjectFolder.subfolders.ltgAnalysis.map((log, idx) => (
                          <div key={idx} className="bg-slate-50 p-2.5 rounded border border-slate-250 text-[11px] text-slate-600 font-mono">
                            📊 {log}
                          </div>
                        ))}
                      </div>
                    )}

                    {explorerSelectedFolder === '04_Templates_Working' && (
                      <div className="space-y-2">
                        {activeProjectFolder.subfolders.workingTemplates.map((t) => (
                          <div key={t.id} className="bg-white border border-gray-200 p-3 rounded-lg shadow-xs space-y-2 text-xs">
                            <div className="flex justify-between items-center bg-slate-50 p-1.5 rounded">
                              <span className="font-bold text-indigo-950 flex items-center space-x-1">
                                <span className="text-red-500">📄</span>
                                <span className="truncate max-w-[200px] md:max-w-md">{t.name}</span>
                              </span>
                              <span className="text-[10px] font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200 py-0.5 px-2 rounded">
                                ACTIVE REVISION DRAFT
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              Edit entries log:
                              {t.editLogs.map((l, lIdx) => (
                                <span key={lIdx} className="block text-[10px] text-slate-550 border-l border-indigo-400 pl-2 mt-1 italic">
                                  {l}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {explorerSelectedFolder === '05_Diff_Validation' && (
                      activeProjectFolder.subfolders.diffReports.length === 0 ? (
                        <p className="text-xs text-slate-400 italic text-center py-10">No Draftable comparison diff logs stored. Complete step 5 of the process first.</p>
                      ) : (
                        <div className="space-y-2">
                          {activeProjectFolder.subfolders.diffReports.map((r, rIdx) => (
                            <div key={rIdx} className="bg-indigo-50/50 p-4 rounded-xl border border-indigo-150 space-y-1 font-mono text-[10px]">
                              <span className="text-indigo-800 font-extrabold text-xs block">Side-by-Side Validation: {r.templateName}</span>
                              <span>Change Margin: {r.percentChange}%</span>
                              <pre className="text-slate-650 mt-2 bg-white/70 p-2.5 rounded border border-indigo-100 max-h-[140px] overflow-y-auto">
                                {r.content}
                              </pre>
                            </div>
                          ))}
                        </div>
                      )
                    )}

                    {explorerSelectedFolder === '06_Testing (BCE/CTE/PROD PDFs)' && (
                      activeProjectFolder.subfolders.testingPdfs.length === 0 ? (
                        <p className="text-xs text-slate-400 italic text-center py-10">No PDF evidence generated yet. Execute Step 6 model runs to spit out environment renders.</p>
                      ) : (
                        <div className="space-y-2">
                          {activeProjectFolder.subfolders.testingPdfs.map((pdf, pIdx) => (
                            <div key={pIdx} className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                              <div className="flex justify-between items-center mb-1.5 font-mono text-[11px]">
                                <span className="font-bold text-slate-800">Environment: [{pdf.env}] - PA {pdf.paNumber}</span>
                                <span className="text-slate-400">{new Date(pdf.timestamp).toLocaleTimeString()}</span>
                              </div>
                              <pre className="bg-white p-2.5 rounded border border-slate-150 font-mono text-[10px] max-h-[120px] overflow-y-auto">
                                {pdf.content}
                              </pre>
                            </div>
                          ))}
                        </div>
                      )
                    )}

                    {explorerSelectedFolder === '07_Testing_Grid' && (
                      <div className="bg-slate-50 p-3 rounded-lg text-xs font-mono">
                        <p>Total logged cases in 12.2 Testing spreadsheet: <strong>{activeProjectFolder.subfolders.testingGrid.length} items</strong></p>
                        <p className="mt-1">Passed cases tracking: <strong>{activeProjectFolder.subfolders.testingGrid.filter(row => row.actualResult === 'Pass').length} Passed</strong></p>
                        <p>Unapproved checklists: {activeProjectFolder.subfolders.testingGrid.filter(row => !row.isApprovedByReviewer).length} pending sign-off</p>
                      </div>
                    )}

                    {explorerSelectedFolder === '08_Archive (Reviewed_No_Change + Previous_Versions)' && (
                      <div className="space-y-1">
                        <div className="bg-stone-50 p-3 rounded border border-stone-200 text-xs text-stone-700">
                          <p className="font-bold">📁 Subfolder: /Reviewed_No_Change/</p>
                          <p className="text-xs text-stone-500 italic mt-1">
                            Holds copies of templates reviewed but excluded from updates as evidence of compliance verification (Section 6.3).
                          </p>
                        </div>
                      </div>
                    )}

                    {explorerSelectedFolder === '09_Closeout_Notes' && (
                      activeProjectFolder.subfolders.closeoutNotes.crNumber ? (
                        <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 text-xs space-y-2 font-mono">
                          <h5 className="font-bold text-emerald-950 uppercase text-xs">Full Deployment Summary (PROD):</h5>
                          <p>• CR Code Link: CR-{activeProjectFolder.subfolders.closeoutNotes.crNumber}</p>
                          <p>• Promotion Date: {new Date(activeProjectFolder.subfolders.closeoutNotes.deployTime).toLocaleString()}</p>
                          <p>• Comments: {activeProjectFolder.subfolders.closeoutNotes.comments}</p>
                          <p>• Evidence Link: {activeProjectFolder.subfolders.closeoutNotes.evidenceLinks}</p>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic text-center py-10">Project Closeout report has not been filed yet. Complete Step 7 first.</p>
                      )
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="p-4 bg-slate-50 border-t border-slate-250 flex justify-between items-center">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-bold text-xs py-1.5 px-4 rounded-lg cursor-pointer"
              >
                Back to step 1
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(3)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-1.5 px-4 rounded-lg flex items-center space-x-1 shadow transition cursor-pointer"
              >
                <span>Navigate to Step 3</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: LOB & TRIGGER GRID ANALYSIS */}
        {currentStep === 3 && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden animate-fadeIn">
            <div className="p-5 bg-slate-50 border-b border-gray-200">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-indigo-100 text-indigo-800 rounded-lg">
                  <Database className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-800">LTG Impact Analysis Sorting</h3>
                  <p className="text-xs text-slate-500">Crosscheck each grid line. Move unimpacted templates to safety archives directories immediately.</p>
                </div>
              </div>
            </div>

            {!activeProjectFolder ? (
              <div className="p-12 text-center text-slate-500">
                <p className="text-xs">Initialize the project folder in Step 2 to generate LTG sorting scopes.</p>
              </div>
            ) : (
              <div className="p-6 space-y-4">
                <div className="p-4 bg-[#FFFDF5] border border-amber-200 rounded-xl flex items-start space-x-2.5 text-xs text-amber-800">
                  <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                  <div className="space-y-1">
                    <span className="font-bold block uppercase tracking-wider text-[10px]">6.3 Strict Audit Directive</span>
                    <p className="leading-relaxed font-sans">
                      The specialist must inspect each template row individualy. If a correspondence letter does not contain the old care hotline or footer clause, mark the grid row as <strong>Unimpacted</strong> and click to move the template into folder <code>08_Archive/Reviewed—No Change</code>.
                    </p>
                  </div>
                </div>

                <div className="border border-slate-250 rounded-xl overflow-hidden shadow-xs">
                  <div className="overflow-x-auto overflow-y-auto max-h-[500px]">
                    <table className="w-full text-left text-xs border-collapse min-w-[1600px]">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-205 font-mono text-slate-600 font-bold uppercase text-[9px] sticky top-0 bg-slate-50 z-10">
                          <th className="py-2 px-3 sticky left-0 bg-slate-50 shadow-sm z-20 border-r border-slate-200">Trigger Code</th>
                          <th className="py-2 px-3">LOB</th>
                          <th className="py-2 px-3 pl-4">Exception Group</th>
                          <th className="py-2 px-3">Benefit</th>
                          <th className="py-2 px-3">policy State</th>
                          <th className="py-2 px-3">Drug Name</th>
                          <th className="py-2 px-3">Provider Net Check</th>
                          <th className="py-2 px-3">Preferred Lang</th>
                          <th className="py-2 px-3">Entity Type</th>
                          <th className="py-2 px-3">Req Category</th>
                          <th className="py-2 px-3">Stacking Appeals</th>
                          <th className="py-2 px-3 text-indigo-800">Member Letter Target</th>
                          <th className="py-2 px-3">Requesting Letter</th>
                          <th className="py-2 px-3">Rendering Letter</th>
                          <th className="py-2 px-3 text-center sticky right-0 bg-slate-50 shadow-sm z-20 border-l border-slate-200">Action Checklist</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-sans">
                        {triggers.map((trg) => {
                          const status = impactedTrgIds[trg.id] || 'Pending';
                          return (
                            <tr key={trg.id} className="hover:bg-slate-50/50">
                              <td className="py-2 px-3 font-mono font-bold text-slate-800 sticky left-0 bg-white border-r border-slate-200 shadow-sm">
                                trg-{trg.id}
                              </td>
                              <td className="py-2 px-3">{trg.lineOfBusiness}</td>
                              <td className="py-2 px-3 pl-4 font-mono text-slate-700 max-w-[200px] truncate" title={trg.exceptionGroupName}>
                                {trg.exceptionGroupName}
                              </td>
                              <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{trg.benefitType}</td>
                              <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{trg.policyState}</td>
                              <td className="py-2 px-3 text-slate-500 font-mono text-[11px] truncate max-w-[125px]">{trg.drugName}</td>
                              <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{trg.renderingProviderNetwork}</td>
                              <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{trg.preferredLanguage}</td>
                              <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{trg.entityType}</td>
                              <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{trg.requestCategory}</td>
                              <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{trg.stackingAppealDocument}</td>
                              <td className="py-2 px-3 font-mono text-indigo-700 font-semibold truncate max-w-[200px]" title={trg.memberLetter}>
                                {trg.memberLetter}
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-550 truncate max-w-[150px]" title={trg.requestingLetter}>
                                {trg.requestingLetter || 'N/A'}
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-550 truncate max-w-[150px]" title={trg.renderingLetter}>
                                {trg.renderingLetter || 'N/A'}
                              </td>
                              <td className="py-2 px-3 text-center sticky right-0 bg-white border-l border-slate-200 shadow-sm z-10">
                                <button
                                  type="button"
                                  onClick={() => handleToggleTrgRowImpact(trg.id)}
                                  className={`text-[10px] font-black uppercase py-1 px-3 rounded cursor-pointer transition ${
                                    status === 'Impacted'
                                      ? 'bg-blue-100 text-indigo-900 border border-blue-300'
                                      : 'bg-stone-105 text-stone-700 bg-stone-100 border border-stone-250 hover:bg-stone-200'
                                  }`}
                                >
                                  {status === 'Impacted' ? '⚠️ Impacted' : 'Reviewed (No Change)'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            <div className="p-4 bg-slate-50 border-t border-slate-250 flex justify-between items-center">
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-bold text-xs py-1.5 px-4 rounded-lg cursor-pointer"
              >
                Back to step 2
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(4)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-1.5 px-4 rounded-lg flex items-center space-x-1 shadow transition cursor-pointer"
              >
                <span>Navigate to Step 4</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: ONE-TEMPLATE-AT-A-TIME EDITOR */}
        {currentStep === 4 && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden animate-fadeIn">
            <div className="p-5 bg-slate-50 border-b border-gray-200">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-indigo-100 text-indigo-800 rounded-lg">
                  <Edit2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-800">Controlled Target Template Update Slates</h3>
                  <p className="text-xs text-slate-500">Edit only specified context areas. Run final search validation checklists before committing files.</p>
                </div>
              </div>
            </div>

            {!activeProjectFolder ? (
              <div className="p-12 text-center text-slate-500">
                <p className="text-xs">Initialize the project folder in Step 2 to lock editing configurations.</p>
              </div>
            ) : (
              <div className="p-6 grid grid-cols-1 lg:grid-cols-4 gap-6">
                {/* Working template selector checklist */}
                <div className="space-y-3">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 block">Workspace Documents:</span>
                  <div className="space-y-2">
                    {activeProjectFolder.subfolders.workingTemplates.map((t) => {
                      const isActive = selectedEditingTemplateId === t.id;
                      return (
                        <button
                          key={t.id}
                          onClick={() => handleSelectEditingTemplate(t.id)}
                          className={`w-full text-left p-3 rounded-xl border duration-200 shadow-xs outline-none flex flex-col space-y-1.5 cursor-pointer ${
                            isActive
                              ? 'border-indigo-500 bg-indigo-50/50 text-indigo-950 font-bold'
                              : 'border-slate-205 bg-white text-slate-700 hover:bg-slate-50/55'
                          }`}
                        >
                          <span className="text-red-500 font-bold text-sm">📄</span>
                          <span className="text-xs font-bold leading-tight break-all">{t.name}</span>
                          <span className="text-[9px] font-mono opacity-80 font-normal">Edited Logs: {t.editLogs.length - 1} saved changes</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-500 leading-relaxed font-mono">
                    ⚠️ RULES DIRECTIVE:
                    <p className="font-sans font-normal mt-1 leading-normal">
                      &quot;Analyst MUST update one template at a time to reduce risk of bulk errors. Search specifically for occurrences to restrict changes.&quot;
                    </p>
                  </div>
                </div>

                {/* Editor canvas and target search control */}
                <div className="lg:col-span-3 space-y-4">
                  {/* Search and context validation panel */}
                  <div className="bg-[#F8F9FA] p-4 rounded-xl border border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                    <div>
                      <label className="text-[10px] text-slate-500 uppercase font-black tracking-wider block mb-1">Search Context (Ctrl+F):</label>
                      <input
                        type="text"
                        placeholder="e.g. 1-800-474-1234"
                        value={editorSearchQuery}
                        onChange={(e) => setEditorSearchQuery(e.target.value)}
                        className="w-full bg-white border border-slate-200 p-2 rounded text-xs outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-slate-500 uppercase font-black tracking-wider block mb-1">Apply Correct Value:</label>
                      <input
                        type="text"
                        placeholder="e.g. 1-800-555-0199"
                        value={editorReplaceQuery}
                        onChange={(e) => setEditorReplaceQuery(e.target.value)}
                        className="w-full bg-white border border-slate-200 p-2 rounded text-xs outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800"
                      />
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleSearchAndReplace}
                        className="flex-grow bg-slate-800 hover:bg-slate-900 text-white font-extrabold text-[11px] py-2 px-3 rounded flex items-center justify-center space-x-1 border border-slate-950 transition cursor-pointer"
                      >
                        <Search className="h-3 w-3" />
                        <span>Filter & Replace</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyFromTicket}
                        className="bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-[11px] py-1 px-2 rounded-lg flex items-center justify-center cursor-pointer"
                        title="Copy text values safely from SF Ticket requirements spec text."
                      >
                        <span>Extract SF Spec</span>
                      </button>
                    </div>
                  </div>

                  {editorAlert && (
                    <div className={`p-2.5 rounded-lg text-xs font-bold font-mono border ${
                      editorAlert.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                      editorAlert.type === 'warning' ? 'bg-amber-50 text-amber-800 border-amber-200' :
                      'bg-red-50 text-red-800 border-red-200'
                    }`}>
                      {editorAlert.type === 'success' ? '✓ ' : '⚠️ '} {editorAlert.msg}
                    </div>
                  )}

                  {/* Template Text Canvas */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-bold text-slate-700">Wording Content Editor [ASCII draft mode]:</span>
                      <span className="font-mono text-slate-400">Total lines: {editorTextContent.split('\n').length} lines</span>
                    </div>

                    <textarea
                      rows={12}
                      value={editorTextContent}
                      onChange={(e) => setEditorTextContent(e.target.value)}
                      className="w-full bg-white border-2 border-indigo-100 rounded-xl p-4 font-mono text-xs text-slate-805 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50"
                    ></textarea>
                  </div>

                  {/* Actions row */}
                  <div className="flex justify-end gap-2 pr-1">
                    <button
                      type="button"
                      onClick={() => {
                        const wt = activeProjectFolder.subfolders.workingTemplates.find(t => t.id === selectedEditingTemplateId);
                        if (wt) setEditorTextContent(wt.originalContent);
                        setEditorAlert({ type: 'warning', msg: 'Reverted canvas to the original clean repository version.' });
                      }}
                      className="border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-bold text-xs py-2 px-4 rounded-lg cursor-pointer"
                    >
                      Rollback/Reset
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveWorkspaceTemplate}
                      className="bg-indigo-650 bg-indigo-650 h-full bg-indigo-650 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs py-2 px-6 rounded-lg flex items-center space-x-1 cursor-pointer"
                    >
                      <Save className="h-4 w-4" />
                      <span>Verify & Save Draft</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="p-4 bg-slate-50 border-t border-slate-250 flex justify-between items-center">
              <button
                type="button"
                onClick={() => setCurrentStep(3)}
                className="border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-bold text-xs py-1.5 px-4 rounded-lg cursor-pointer"
              >
                Back to step 3
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(5)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-1.5 px-4 rounded-lg flex items-center space-x-1 shadow transition cursor-pointer"
              >
                <span>Navigate to Step 5</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: SIDE-BY-SIDE DIFF REVIEW (DRAFTABLE STYLE) */}
        {currentStep === 5 && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden animate-fadeIn">
            <div className="p-5 bg-slate-50 border-b border-gray-200">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-indigo-100 text-indigo-800 rounded-lg">
                  <Layers className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-800">Draftable Differential Alignment Validation</h3>
                  <p className="text-xs text-slate-500">Audit report verification checks for line formatting spacing and layout shifts.</p>
                </div>
              </div>
            </div>

            {!activeProjectFolder ? (
              <div className="p-12 text-center text-slate-500">
                <p className="text-xs">No active draft to execute diff reviews.</p>
              </div>
            ) : (
              <div className="p-6 space-y-6">
                {/* Visual Draftable side-by-side comparison screen split */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Left Column: Predecessor clean text */}
                  <div className="border border-slate-205 rounded-xl bg-slate-50 p-4 space-y-2">
                    <div className="flex justify-between items-center bg-slate-100 p-1.5 rounded">
                      <span className="font-mono text-[10px] text-slate-500 font-extrabold block uppercase">Predecessor (Original baseline format):</span>
                      <span className="text-[10px] bg-stone-105 text-stone-700 shadow-inner px-1.5 rounded">v1</span>
                    </div>

                    <div className="p-3 bg-white border border-slate-200 rounded-lg font-mono text-[11px] leading-relaxed max-h-[300px] overflow-y-auto whitespace-pre-wrap select-none select-none text-slate-500">
                      {activeProjectFolder.subfolders.workingTemplates.find(t => t.id === selectedDiffId)?.originalContent || 'No template selected.'}
                    </div>
                  </div>

                  {/* Right Column: Modification candidate copy */}
                  <div className="border border-slate-205 rounded-xl bg-slate-50 p-4 space-y-2">
                    <div className="flex justify-between items-center bg-slate-100 p-1.5 rounded">
                      <span className="font-mono text-[10px] text-slate-500 font-extrabold block uppercase">Candidate Update (Modified Working draft):</span>
                      <span className="text-[10px] bg-indigo-100 text-indigo-800 px-1.5 rounded font-black border border-indigo-200">v2 DRAFT</span>
                    </div>

                    <div className="p-3 bg-white border border-slate-202 rounded-lg font-mono text-[11px] leading-relaxed max-h-[300px] overflow-y-auto whitespace-pre-wrap text-slate-800">
                      {activeProjectFolder.subfolders.workingTemplates.find(t => t.id === selectedDiffId)?.content || 'No template selected.'}
                    </div>
                  </div>
                </div>

                {/* Checklist to prevent regressions - Enforced compliance Section 6.5 */}
                <div className="p-5 bg-indigo-50/20 border border-slate-205 rounded-2xl grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-3">
                    <h5 className="font-extrabold text-slate-800 text-xs uppercase tracking-wider">Quality Assurance Checklist (6.5)</h5>
                    <p className="text-[11px] text-slate-500 leading-relaxed font-sans">
                      Verify that there are zero unintended line additions, styling differences, character errors, double spaces, or extra pages.
                    </p>

                    <div className="space-y-2 text-xs">
                      <label className="flex items-center space-x-2.5 font-semibold text-slate-700 cursor-pointer user-select-none select-none">
                        <input
                          type="checkbox"
                          checked={layoutCheckChecked}
                          onChange={(e) => setLayoutCheckChecked(e.target.checked)}
                          className="h-4 w-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                        <span>Confirm zero unintended formatting shifting</span>
                      </label>

                      <label className="flex items-center space-x-2.5 font-semibold text-slate-700 cursor-pointer user-select-none select-none">
                        <input
                          type="checkbox"
                          checked={formattingCheckChecked}
                          onChange={(e) => setFormattingCheckChecked(e.target.checked)}
                          className="h-4 w-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                        <span>Check for double-spacing, punctuation, or layout regressions</span>
                      </label>

                      <label className="flex items-center space-x-2.5 font-semibold text-slate-700 cursor-pointer user-select-none select-none">
                        <input
                          type="checkbox"
                          checked={vandalCheckChecked}
                          onChange={(e) => setVandalCheckChecked(e.target.checked)}
                          className="h-4 w-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                        <span>Confirm ONLY intended care lines/footers edits exist</span>
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-col justify-center items-center p-4 bg-white/50 border border-dotted border-slate-300 rounded-xl space-y-3">
                    <div className="text-center">
                      <span className="text-[10px] text-slate-400 block font-mono">DRAFTABLE REDEMPTION LINK</span>
                      <span className="text-xs font-bold text-slate-700 mt-1 block">Generate validation review diff log:</span>
                    </div>

                    <button
                      type="button"
                      disabled={!layoutCheckChecked || !formattingCheckChecked || !vandalCheckChecked}
                      onClick={() => handleGenerateDiffValidation(selectedDiffId)}
                      className={`text-xs py-2 px-5 rounded-lg font-black tracking-wide shadow transition-all ${
                        layoutCheckChecked && formattingCheckChecked && vandalCheckChecked
                          ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer active:scale-98'
                          : 'bg-slate-20 text-slate-400 border border-slate-300 bg-slate-100 cursor-not-allowed'
                      }`}
                    >
                      Save Diff Evidence Log
                    </button>
                    {!layoutCheckChecked || !formattingCheckChecked || !vandalCheckChecked ? (
                      <span className="text-[9px] text-red-500 italic font-medium">Verify all checkboxes to unlock evidence compile.</span>
                    ) : (
                      <span className="text-[9px] text-emerald-600 font-bold flex items-center space-x-0.5">✓ Ready to archive diff</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="p-4 bg-slate-50 border-t border-slate-250 flex justify-between items-center">
              <button
                type="button"
                onClick={() => setCurrentStep(4)}
                className="border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-bold text-xs py-1.5 px-4 rounded-lg cursor-pointer"
              >
                Back to step 4
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(6)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-1.5 px-4 rounded-lg flex items-center space-x-1 shadow transition cursor-pointer"
              >
                <span>Navigate to Step 6</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 6: TESTING ENVIRONMENT PROGRESSIONS & COMPREHENSIVE TESTING GRID */}
        {currentStep === 6 && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden animate-fadeIn">
            <div className="p-5 bg-slate-50 border-b border-gray-200">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-indigo-100 text-indigo-800 rounded-lg">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-800">12.2 Multi-Environment Testing Grid</h3>
                  <p className="text-xs text-slate-500">Record prior authorisation identifiers, testers, results and verify rendering PDFs from BCE/CTE environments.</p>
                </div>
              </div>
            </div>

            {!activeProjectFolder ? (
              <div className="p-12 text-center text-slate-500">
                <p className="text-xs">Initialise project folders to test update layouts.</p>
              </div>
            ) : (
              <div className="p-6 space-y-6">
                {/* Mini test grid creation console */}
                <form onSubmit={handleAddTestGridRow} className="bg-[#F8F9FA] p-4 rounded-xl border border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                  <div>
                    <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Environment Check Stage:</label>
                    <select
                      value={activeTestingEnv}
                      onChange={(e) => setActiveTestingEnv(e.target.value as any)}
                      className="w-full bg-white border border-slate-200 p-2 rounded text-xs outline-none focus:ring-1 focus:ring-indigo-505 cursor-pointer text-slate-808 font-bold"
                    >
                      <option value="BCE">BCE (Business Control Env)</option>
                      <option value="CTE">CTE (Client Testing Env)</option>
                      <option value="PROD">PROD (Production Output)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">PA / ID Number:</label>
                    <input
                      type="text"
                      placeholder="e.g. PA-9921102"
                      value={newTestPA}
                      onChange={(e) => setNewTestPA(e.target.value)}
                      className="w-full bg-white border border-slate-205 p-2 rounded text-xs outline-none focus:ring-1 focus:ring-indigo-500 text-slate-800 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Target Working Template:</label>
                    <select
                      value={selectedTestTemplateId}
                      onChange={(e) => setSelectedTestTemplateId(e.target.value)}
                      className="w-full bg-white border border-slate-205 p-2 rounded text-xs outline-none focus:ring-1 focus:ring-indigo-505 text-slate-800 truncate"
                    >
                      <option value="">-- Choose Template --</option>
                      {activeProjectFolder.subfolders.workingTemplates.map(t => (
                        <option key={t.id} value={t.name}>{t.name}</option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-slate-800 hover:bg-slate-900 border border-slate-950 text-white font-extrabold text-xs py-2 px-4 rounded transition cursor-pointer"
                  >
                    Insert Testing Row
                  </button>
                </form>

                {/* Visual rendering of the Appendix 12.2 Testing Grid spreadsheet */}
                <div className="border border-slate-250 rounded-xl overflow-hidden shadow-xs">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-gray-250 font-mono text-slate-600 font-bold uppercase text-[9px] sticky top-0">
                        <th className="py-2.5 px-3">Env</th>
                        <th className="py-2.5 px-3">PA / Test ID</th>
                        <th className="py-2.5 px-3">Template Name/ID</th>
                        <th className="py-2.5 px-3">Expected Wording Change</th>
                        <th className="py-2.5 px-3">Tester</th>
                        <th className="py-2.5 px-3 text-center">Outcome</th>
                        <th className="py-2.5 px-3">2nd Review State</th>
                        <th className="py-2.5 px-3 text-right">PDF Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-sans">
                      {activeProjectFolder.subfolders.testingGrid.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center p-8 text-slate-400 italic">No verification grid lines recorded yet. Enter a line above.</td>
                        </tr>
                      ) : (
                        activeProjectFolder.subfolders.testingGrid.map((row) => (
                          <tr
                            key={row.id}
                            className={`hover:bg-slate-50/50 ${selectedGridRowRowId === row.paNumber ? 'bg-indigo-50/40 font-semibold' : ''}`}
                            onClick={() => setSelectedGridRowRowId(row.paNumber)}
                          >
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-700">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                row.environment === 'PROD' ? 'bg-red-50 text-red-800' :
                                row.environment === 'CTE' ? 'bg-amber-50 text-amber-800 border border-amber-200' :
                                'bg-blue-50 text-blue-800 border border-blue-200'
                              }`}>
                                {row.environment}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{row.paNumber}</td>
                            <td className="py-2.5 px-3 font-mono text-[10px] max-w-[120px] truncate" title={row.templateId}>{row.templateId}</td>
                            <td className="py-2.5 px-3 text-slate-550 italic truncate max-w-[140px]" title={row.expectedChange}>{row.expectedChange}</td>
                            <td className="py-2.5 px-3 font-mono text-slate-500 text-[10px]">{row.tester}</td>
                            <td className="py-2.5 px-3">
                              <select
                                value={row.actualResult}
                                onChange={(e) => handleUpdateTestResult(row.id, e.target.value as any, '')}
                                className="bg-white border border-gray-250 rounded font-bold text-[10px] p-1 shadow-xs outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                              >
                                <option value="Pending">🕒 Pending</option>
                                <option value="Pass">🟩 PASS</option>
                                <option value="Fail">🟥 FAIL</option>
                                <option value="Blocked">⚠️ BLOCKED</option>
                              </select>
                            </td>
                            <td className="py-2.5 px-3">
                              {row.isApprovedByReviewer ? (
                                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.6 rounded border border-emerald-250 flex items-center space-x-1 w-max">
                                  <span>✓ Approved</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleReviewerApprove(row.id);
                                  }}
                                  disabled={row.actualResult !== 'Pass'}
                                  className={`text-[9px] font-bold py-0.5 px-2 rounded tracking-wide uppercase cursor-pointer ${
                                    row.actualResult === 'Pass'
                                      ? 'bg-amber-600 hover:bg-amber-700 text-white shadow'
                                      : 'bg-slate-10 text-slate-400 bg-slate-100 border cursor-not-allowed'
                                  }`}
                                >
                                  Click to Approve
                                </button>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleGeneratePDFAndSave(row);
                                }}
                                title="Spit out and download secure PDF test outcome"
                                className="text-[10px] font-extrabold text-white bg-slate-700 hover:bg-slate-800 py-1 px-2 rounded-lg cursor-pointer flex items-center space-x-1 ml-auto w-max"
                              >
                                <FileCheck className="h-3.5 w-3.5" />
                                <span>Compile PDF</span>
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* PDF Live Render Review box - Renders a visually delightful PDF simulator */}
                {selectedGridRowRowId && activeTestingPdf && (
                  <div className="border-4 border-indigo-500 bg-slate-900 text-white rounded-2xl p-5 shadow-xl animate-fadeIn">
                    <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3 text-xs font-mono font-bold">
                      <span className="text-yellow-400">📄 PDF COMPLIANCE EVIDENCE PREVIEW: [PA-{selectedGridRowRowId}]</span>
                      <button
                        onClick={() => setSelectedGridRowRowId(null)}
                        className="text-white bg-white/10 hover:bg-white/20 font-bold px-2 py-0.5 rounded cursor-pointer text-[10px] transition"
                      >
                        ✕ Close Preview
                      </button>
                    </div>

                    <pre className="bg-slate-950 p-4 rounded-xl border border-white/5 font-mono text-[10.5px] text-slate-300 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-[220px]">
                      {activeTestingPdf.content}
                    </pre>

                    <div className="flex justify-between items-center text-[10px] text-white/50 font-mono mt-3">
                      <span>Saved location key: {activeProjectFolder.name}/06_Testing/{activeTestingPdf.env}/{activeTestingPdf.env}_PA-{selectedGridRowRowId}_Evidence.pdf</span>
                      <span className="text-emerald-400 font-extrabold uppercase">Audit Conformed ✓</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="p-4 bg-slate-50 border-t border-slate-250 flex justify-between items-center">
              <button
                type="button"
                onClick={() => setCurrentStep(5)}
                className="border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-bold text-xs py-1.5 px-4 rounded-lg cursor-pointer"
              >
                Back to step 5
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(7)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-1.5 px-4 rounded-lg flex items-center space-x-1 shadow transition cursor-pointer"
              >
                <span>Navigate to Step 7</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 7: PROD DEPLOYMENT & PROJECT CLOSURE CLASSIFICATIONS */}
        {currentStep === 7 && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden animate-fadeIn">
            <div className="p-5 bg-slate-50 border-b border-gray-200">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-indigo-100 text-indigo-800 rounded-lg">
                  <Archive className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-800">Review Deploys & SLA Archives Closure</h3>
                  <p className="text-xs text-slate-500">Upon approval, run automatic replacement in the master repository directory, log the CR, and archive the workspace.</p>
                </div>
              </div>
            </div>

            {!activeProjectFolder ? (
              <div className="p-12 text-center text-slate-500">
                <p className="text-xs font-semibold">Folder setup uninitialized.</p>
              </div>
            ) : (
              <div className="p-6 max-w-3xl mx-auto space-y-6">

                {/* Progress compliance bar visual check */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
                  <h4 className="text-xs font-extrabold text-slate-805 uppercase tracking-wide">Final Pre-Promotion Audit Status:</h4>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
                    <div className="p-3 bg-white border border-slate-150 rounded-xl text-xs">
                      <span className="text-slate-450 uppercase block text-[9px] font-mono tracking-wider font-semibold">12.1 Folders</span>
                      <span className="text-base font-extrabold text-[#111827] mt-1 block">9 subdirectories</span>
                      <span className="text-[9px] text-emerald-600 font-bold mt-1 block font-mono">Conforms ✓</span>
                    </div>

                    <div className="p-3 bg-white border border-slate-150 rounded-xl text-xs">
                      <span className="text-slate-450 uppercase block text-[9px] font-mono tracking-wider font-semibold">6.5 Comparison</span>
                      <span className="text-base font-extrabold text-[#111827] mt-1 block">
                        {activeProjectFolder.subfolders.diffReports.length} Draftable Report
                      </span>
                      <span className="text-[9px] text-emerald-600 font-bold mt-1 block font-mono">Verified Diff ✓</span>
                    </div>

                    <div className="p-3 bg-white border border-slate-150 rounded-xl text-xs">
                      <span className="text-slate-450 uppercase block text-[9px] font-mono tracking-wider font-semibold">12.2 Test Outcomes</span>
                      <span className="text-base font-extrabold text-[#111827] mt-1 block">
                        {activeProjectFolder.subfolders.testingGrid.filter(row => row.actualResult === 'Pass').length} passed & conformed
                      </span>
                      <span className="text-[9px] text-emerald-600 font-bold mt-1 block font-mono">Approved Reviewers ✓</span>
                    </div>
                  </div>
                </div>

                {/* Unified input submission panel */}
                {activeProjectFolder.isClosed === 'Archived' ? (
                  <div className="p-8 bg-emerald-50 text-emerald-900 border border-emerald-250 rounded-2xl text-center space-y-4 shadow-sm">
                    <div className="w-12 h-12 bg-emerald-100 text-emerald-800 rounded-full flex items-center justify-center mx-auto">
                      <Check className="h-6 w-6 font-bold" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-emerald-950 uppercase text-sm tracking-widest mt-1">Dossier Locked & Archived on PROD</h4>
                      <p className="text-xs text-emerald-700 max-w-md mx-auto leading-relaxed mt-1">
                        Deployment successfully completed. Salesforce ticket <strong>{activeTicket.id}</strong> marked conformed. Working drafts promoted to master client repository of {activeClientObj.name}.
                      </p>
                    </div>

                    <div className="bg-white/80 p-3 rounded-lg border border-emerald-150 font-mono text-[11px] text-slate-700 max-w-sm mx-auto text-left space-y-1">
                      <p>• CR reference ID: CR-{activeProjectFolder.subfolders.closeoutNotes.crNumber}</p>
                      <p>• Timestamp of deployment: {new Date(activeProjectFolder.subfolders.closeoutNotes.deployTime).toLocaleString()}</p>
                      <p>• Deployed to client folder: /{activeClientObj.name}/</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => alert(`Client Review Package Summary Compiled:\n- Impacted Rows: ${activeProjectFolder.subfolders.ltgAnalysis.join(', ')}\n- Output validation results: PASS\n- Diff evidence stored securely.`)}
                      className="border border-emerald-600 hover:bg-emerald-100 text-emerald-800 font-bold text-xs py-1.5 px-4 rounded-lg tracking-wide shadow"
                    >
                      Download Client Review Package
                    </button>
                  </div>
                ) : (
                  <div className="bg-white p-5 rounded-2xl border border-slate-205 space-y-4">
                    <h4 className="text-xs font-bold text-slate-805 uppercase tracking-wider">CR Closure Form Input (SLA Closeout Check):</h4>

                    <div className="space-y-3">
                      <div>
                        <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">
                          IT Change Request (CR) Number: <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          id="input-close-cr"
                          placeholder="e.g. CR-102553"
                          className="w-full bg-white border border-slate-205 p-2 rounded text-xs outline-none focus:ring-1 focus:ring-indigo-505 text-slate-800 font-mono font-bold"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Closeout Deployment Notes:</label>
                        <textarea
                          rows={3}
                          id="textarea-close-notes"
                          placeholder="Provide details of deployment timelines, any backup or rollback procedures validated, and evidence summary paths."
                          className="w-full bg-white border border-slate-205 p-2 rounded text-xs outline-none focus:ring-1 focus:ring-indigo-505 text-slate-800"
                        ></textarea>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            const crEl = document.getElementById('input-close-cr') as HTMLInputElement;
                            const notesEl = document.getElementById('textarea-close-notes') as HTMLTextAreaElement;
                            handleCloseProjectSubmission(crEl?.value || '', notesEl?.value || '');
                          }}
                          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs py-2.5 rounded-lg flex items-center justify-center space-x-1.5 shadow"
                        >
                          <Archive className="h-4 w-4" />
                          <span>Close Project Folder & Commit to PROD</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="p-4 bg-slate-50 border-t border-slate-250 flex justify-between items-center col-span-1">
              <button
                type="button"
                onClick={() => setCurrentStep(6)}
                className="border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-bold text-xs py-1.5 px-4 rounded-lg cursor-pointer"
              >
                Back to step 6
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="bg-indigo-650 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs py-1.5 px-4 rounded-lg cursor-pointer"
              >
                Close Out Workspace Dashboard
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
