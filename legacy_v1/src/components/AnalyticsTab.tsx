import React, { useState, useMemo } from 'react';
import { AnalyticsLog, Client, TriggerRow, DocumentFile, UserRole, SubFolderType } from '../types';
import {
  computeLineDiff,
  calculatePercentChange,
  extractStructuredChanges,
  getChangedSectionsSummary,
  computeWordDiff,
} from '../utils/diff';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  TrendingUp,
  ArrowRight,
  Filter,
  CheckCircle2,
  Clock,
  ChevronDown,
  Upload,
  AlertCircle,
  FileText,
  Badge,
  Sparkles,
  Cpu,
  Printer,
} from 'lucide-react';

interface AnalyticsTabProps {
  logs: AnalyticsLog[];
  onUpdateLogs: (newLogs: AnalyticsLog[]) => void;
  clients: Client[];
  triggers: TriggerRow[];
  documents: DocumentFile[];
  onUploadDocument: (doc: Omit<DocumentFile, 'id' | 'uploadedAt' | 'uploadedBy'>) => void;
  onUpdateDocuments: (docs: DocumentFile[]) => void;
  role: UserRole;
  selectedClientId: string;
  externalSelectedLogId?: string;
  onResetExternalSelectedLogId?: () => void;
}

export default function AnalyticsTab({
  logs,
  onUpdateLogs,
  clients,
  triggers,
  documents,
  onUploadDocument,
  onUpdateDocuments,
  role,
  selectedClientId,
  externalSelectedLogId,
  onResetExternalSelectedLogId,
}: AnalyticsTabProps) {
  // Navigation & Filtering State
  const [selectedLogId, setSelectedLogId] = useState<string>(logs[0]?.id || '');

  React.useEffect(() => {
    if (externalSelectedLogId) {
      setSelectedLogId(externalSelectedLogId);
      onResetExternalSelectedLogId?.();
    }
  }, [externalSelectedLogId, onResetExternalSelectedLogId]);

  const [filterClient, setFilterClient] = useState('');
  const [filterFolder, setFilterFolder] = useState('');
  const [filterChangeRange, setFilterChangeRange] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [filterStatus, setFilterStatus] = useState<string>('');

  // Upload Changed Document Modal
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadClientId, setUploadClientId] = useState(selectedClientId || clients[0]?.id || '');
  const [uploadTargetFolder, setUploadTargetFolder] = useState<'Letters' | 'Templates' | 'Fax Forms'>('Letters');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [customText, setCustomText] = useState('');
  const [selectedTrgRowId, setSelectedTrgRowId] = useState('');
  const [errorText, setErrorText] = useState('');

  // AI Audit report states
  const [auditReportMarkdown, setAuditReportMarkdown] = useState<string>('');
  const [isGeneratingAudit, setIsGeneratingAudit] = useState<boolean>(false);
  const [showAuditModal, setShowAuditModal] = useState<boolean>(false);

  const handleGenerateAuditReport = async () => {
    setIsGeneratingAudit(true);
    setAuditReportMarkdown('');
    setShowAuditModal(true);
    try {
      // Find selected client detail
      const cl = clients.find(c => c.id === selectedClientId) || clients[0];
      const clientName = cl ? cl.name : 'Unknown Client';
      
      const clientLogs = logs.filter(l => l.clientId === selectedClientId);
      const clientDocs = documents.filter(d => d.clientId === selectedClientId);
      
      const payload = {
        clientName,
        recentLogs: clientLogs,
        clientDocuments: clientDocs
      };

      const res = await fetch('/api/audit-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      const data = await res.json();
      if (data.success) {
        setAuditReportMarkdown(data.report);
      } else {
        setAuditReportMarkdown(`### ❌ Audit Analysis Generation Error\n\n${data.error || 'The server returned an unsuccessful flag during audit interpretation.'}`);
      }
    } catch (err: any) {
      setAuditReportMarkdown(`### ❌ Communication Error\n\nFailed to post audit payload data to regulatory analysis hub: ${err.message}`);
    } finally {
      setIsGeneratingAudit(false);
    }
  };

  const handlePrintAuditReport = () => {
    if (!activeLog) return;
    
    const printWin = window.open('', '_blank');
    if (!printWin) {
      alert("Please allow popups to export printable audit reports.");
      return;
    }
    
    // Find active client entity
    const cl = clients.find(c => c.id === activeLog.clientId);
    const clientName = cl ? cl.name : 'Corporate Health Client';

    const cleanLines = diffLines.map(line => {
      const leftText = line.left ? line.left.text : '';
      const rightText = line.right ? line.right.text : '';
      return `
        <tr>
          <td style="padding: 6px; font-family: monospace; font-size: 10px; border-bottom: 1px solid #f1f5f9; width: 50%; max-width: 250px; word-break: break-all; background-color: ${line.left && line.left.type === 'deleted' ? '#fef2f2' : line.left && line.left.type === 'modified' ? '#fffbeb' : '#ffffff'}">
            ${leftText ? leftText.replace(/</g, '&lt;').replace(/>/g, '&gt;') : ''}
          </td>
          <td style="padding: 6px; font-family: monospace; font-size: 10px; border-bottom: 1px solid #f1f5f9; width: 50%; max-width: 250px; word-break: break-all; background-color: ${line.right && line.right.type === 'added' ? '#ecfdf5' : line.right && line.right.type === 'modified' ? '#fffbeb' : '#ffffff'}">
            ${rightText ? rightText.replace(/</g, '&lt;').replace(/>/g, '&gt;') : ''}
          </td>
        </tr>
      `;
    }).join('');

    const tabularItems = changeItemsList.map(itm => `
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 10px; font-weight: bold; font-family: monospace;">${itm.section}</td>
        <td style="padding: 10px; font-family: monospace; background: #faf5ff;">${(itm.oldValue || '').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</td>
        <td style="padding: 10px; font-family: monospace; background: #f0fdf4;">${(itm.newValue || '').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</td>
        <td style="padding: 10px; font-weight: bold; text-align: right; color: ${itm.type === 'Added' ? '#15803d' : itm.type === 'Removed' ? '#b91c1c' : '#b45309'}">${itm.type}</td>
      </tr>
    `).join('');

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Regulatory Audit Report: ${activeLog.documentName}</title>
        <style>
          body { font-family: system-ui, -apple-system, sans-serif; padding: 40px; color: #1e293b; background: white; line-height: 1.5; }
          .header { border-bottom: 2px solid #6366f1; padding-bottom: 20px; margin-bottom: 30px; }
          .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin-bottom: 25px; padding: 15px; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0; }
          .meta-label { font-size: 8px; text-transform: uppercase; font-weight: 800; color: #64748b; letter-spacing: 0.1em; }
          .meta-val { font-size: 11px; font-weight: bold; color: #0f172a; margin-top: 2px; }
          h2 { font-size: 16px; font-weight: 800; text-transform: uppercase; margin-bottom: 15px; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; color: #1e1b4b; }
          h1 { margin: 0; font-size: 20px; font-weight: 800; color: #0f172a; letter-spacing: -0.025em; text-transform: uppercase; }
          table { width: 100%; border-collapse: collapse; margin-block: 20px; text-align: left; font-size: 11px; }
          th { background: #f1f5f9; padding: 10px; font-weight: 700; border-bottom: 2px solid #e2e8f0; text-transform: uppercase; font-size: 9px; color: #475569; }
          .badge { border-radius: 4px; padding: 2px 6px; font-size: 9px; font-weight: bold; text-transform: uppercase; border: 1px solid currentColor; }
          .signature-area { margin-top: 50px; border-top: 1px solid #e2e8f0; padding-top: 20px; display: grid; grid-template-columns: 1fr 1fr; gap: 40px; }
          .sign-line { border-bottom: 1px solid #94a3b8; height: 35px; }
          @media print {
            body { padding: 0; }
            button { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div>
              <h1 style="margin: 0; font-size: 20px;">Comparative Performance Audit Statement</h1>
              <p style="font-size: 11px; color: #64748b; margin-top: 4px; font-weight: 500; margin-bottom: 0;">HEALTHCARE INSURANCE REGULATORY & COGNIZANT LITIGATION DOCUMENT SYSTEM</p>
            </div>
            <div style="font-weight: 900; background: #6366f1; color: white; border-radius: 6px; padding: 4px 10px; font-family: monospace; font-size: 11px; letter-spacing: 0.05em; shrink-0: 0;">
              CMS-COMPLIANT
            </div>
          </div>
        </div>

        <div class="meta-grid">
          <div>
            <div class="meta-label">Associated Legal Client</div>
            <div class="meta-val">${clientName}</div>
          </div>
          <div>
            <div class="meta-label">Audit Timestamp</div>
            <div class="meta-val">${new Date(activeLog.dateChanged).toLocaleString()}</div>
          </div>
          <div>
            <div class="meta-label">Document Identification</div>
            <div class="meta-val" style="font-family: monospace; font-size: 10px; word-break: break-all;">${activeLog.documentName}</div>
          </div>
          <div>
            <div class="meta-label">Revision Range</div>
            <div class="meta-val">${activeLog.versionOld} ➔ ${activeLog.versionNew}</div>
          </div>
          <div>
            <div class="meta-label" style="font-family: monospace;">Wording Delta Rating</div>
            <div class="meta-val" style="color: #ef4444;">${activeLog.percentChange}% Document Shift</div>
          </div>
          <div>
            <div class="meta-label">Compliance Sign-off</div>
            <div class="meta-val" style="color: ${activeLog.status === 'Reviewed' ? '#16a34a' : '#ea580c'};">
              ${activeLog.status === 'Reviewed' ? '✓ REVIEWED & ARCHIVED' : '⚠ PENDING REGULATORY CONFIRMATION'}
            </div>
          </div>
        </div>

        <h2>Section 1: Comparative Clause Analysis Table</h2>
        <table>
          <thead>
            <tr>
              <th style="width: 20%;">Section</th>
              <th style="width: 40%;">Wording (${activeLog.versionOld})</th>
              <th style="width: 40%;">Replacement Wording (${activeLog.versionNew})</th>
              <th style="text-align: right; width: 10%;">Outcome</th>
            </tr>
          </thead>
          <tbody>
            ${tabularItems || '<tr><td colspan="4" style="text-align:center; padding: 20px; color:#64748b;">No structural clause deviations detected. The document change relates to general, uniform formatting.</td></tr>'}
          </tbody>
        </table>

        <div style="page-break-before: always;"></div>

        <h2>Section 2: High Resolution Textual Diffs (Audit Ledger)</h2>
        <table style="border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden;">
          <thead>
            <tr>
              <th style="background-color: #fafafa;">Original Segment Line (${activeLog.versionOld})</th>
              <th style="background-color: #fafafa;">Amended Segment Line (${activeLog.versionNew})</th>
            </tr>
          </thead>
          <tbody>
            ${cleanLines}
          </tbody>
        </table>

        <h2>Section 3: Auditable Execution Affirmation</h2>
        <p style="font-size: 11px; color: #475569; line-height: 1.6;">
          This comparative audit log registers incremental corrections to Medicare, Medicaid, or Commercial clinical template assets. Under HIPAA segregation protocols, the modifications recorded have been subjected to double-checking and compliance scanning. Changes recorded cover appeal periods, coverage terms, and specific therapeutic definitions.
        </p>

        <div class="signature-area">
          <div>
            <div class="meta-label">Primary Inspector Signature</div>
            <div class="sign-line"></div>
            <div style="font-size: 10px; margin-top: 6px; color:#64748b;">Healthcare Compliance Officer</div>
          </div>
          <div>
            <div class="meta-label">Validation Date</div>
            <div class="sign-line"></div>
            <div style="font-size: 10px; margin-top: 6px; color:#64748b;">Corporate Signatory Seal</div>
          </div>
        </div>

        <script>
          setTimeout(() => {
            window.print();
          }, 300);
        </script>
      </body>
      </html>
    `);
    printWin.document.close();
  };

  const handleExportFullAuditLogsPDF = () => {
    const printWin = window.open('', '_blank');
    if (!printWin) {
      alert("Please allow popups to export printable audit reports.");
      return;
    }

    const activeClientName = filterClient
      ? (clients.find(c => c.id === filterClient)?.name || 'Filtered Client')
      : 'All Corporate Clients';

    const logRows = filteredLogs.map((log, idx) => {
      const clientName = clients.find(c => c.id === log.clientId)?.name || 'J&J';
      const statusColor = log.status === 'Reviewed' ? '#16a34a' : '#ea580c';
      const statusText = log.status === 'Reviewed' ? '✓ Reviewed' : '⚠ Pending';

      return `
        <tr style="border-bottom: 1px solid #e2e8f0; font-size: 11px;">
          <td style="padding: 10px 8px; font-weight: bold; color: #1e293b;">${idx + 1}</td>
          <td style="padding: 10px 8px; font-weight: bold; color: #0f172a;">${clientName}</td>
          <td style="padding: 10px 8px; font-family: monospace; word-break: break-all; color: #475569;">${log.documentName}</td>
          <td style="padding: 10px 8px; font-family: monospace; color: #64748b;">${log.versionOld} ➔ ${log.versionNew}</td>
          <td style="padding: 10px 8px; font-weight: bold; color: #ef4444; font-family: monospace;">${log.percentChange}% Shift</td>
          <td style="padding: 10px 8px; color: ${statusColor}; font-weight: bold;">${statusText}</td>
          <td style="padding: 10px 8px; color: #64748b; font-size: 10px;">${new Date(log.dateChanged).toLocaleDateString()}</td>
        </tr>
      `;
    }).join('');

    printWin.document.write(`
      <html>
        <head>
          <title>Export PDF - Compliance Change Audit Ledger</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; padding: 40px; color: #1e293b; background-color: #fff; line-height: 1.5; }
            .header-container { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #6366f1; padding-bottom: 18px; margin-bottom: 24px; }
            .title { font-size: 18px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #1e293b; margin: 0; }
            .subtitle { font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; color: #64748b; margin-top: 4px; }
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
          <div style="max-width: 950px; margin: 0 auto;">
            <div class="header-container">
              <div>
                <h1 class="title">Compliance Change Audit Ledger</h1>
                <div class="subtitle">System Audit Report Manifest</div>
              </div>
              <div style="text-align: right; font-family: monospace; font-size: 10px; color: #475569; line-height: 1.4;">
                <div>STATUS: REGISTERED COMPLIANCE AUDIT</div>
                <div>GENERATED: \${new Date().toISOString().split('T')[0]}</div>
              </div>
            </div>

            <div class="meta-section">
              <div>
                <div class="meta-item">
                  <span class="meta-label">Selected Client Scope</span>
                  <span class="meta-value">\${activeClientName}</span>
                </div>
                <div class="meta-item">
                  <span class="meta-label">Active Filter Scope</span>
                  <span class="meta-value">\${filterFolder ? \`/\${filterFolder}\` : 'All Folders'}</span>
                </div>
              </div>
              <div>
                <div class="meta-item">
                  <span class="meta-label">Export Date</span>
                  <span class="meta-value">\${new Date().toLocaleString()}</span>
                </div>
                <div class="meta-item">
                  <span class="meta-label">Total Log Items Included</span>
                  <span class="meta-value">\${filteredLogs.length} matching entries</span>
                </div>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th style="width: 35px;">#</th>
                  <th style="width: 140px;">Client</th>
                  <th>Document File Name</th>
                  <th style="width: 110px;">Version History</th>
                  <th style="width: 110px;">% Wording shift</th>
                  <th style="width: 110px;">Audit Status</th>
                  <th style="width: 110px;">Date Logged</th>
                </tr>
              </thead>
              <tbody>
                \${logRows || '<tr><td colspan="7" style="text-align: center; padding: 24px; color: #64748b; font-style: italic;">No audit ledger entries match your filter coordinates.</td></tr>'}
              </tbody>
            </table>

            <div class="footer">
              This digital ledger report acts as an official internal validation audit trail. Generated in accordance with regulatory enforcer mechanisms.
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
    printWin.document.close();
  };

  const activeLog = logs.find(l => l.id === selectedLogId) || logs[0];

  // Filters analytics logs
  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      // Client
      if (filterClient && log.clientId !== filterClient) return false;
      // Folder Path
      if (filterFolder && !log.folderPath.includes(filterFolder)) return false;
      // Percent change range
      if (filterChangeRange !== 'all') {
        if (filterChangeRange === 'high' && log.percentChange < 30) return false;
        if (filterChangeRange === 'medium' && (log.percentChange < 10 || log.percentChange >= 30)) return false;
        if (filterChangeRange === 'low' && log.percentChange >= 10) return false;
      }
      // Status
      if (filterStatus && log.status !== filterStatus) return false;
      return true;
    });
  }, [logs, filterClient, filterFolder, filterChangeRange, filterStatus]);

  // Compute chronologically sorted chart data for modification distribution
  const chartData = useMemo(() => {
    return [...filteredLogs]
      .sort((a, b) => new Date(a.dateChanged).getTime() - new Date(b.dateChanged).getTime())
      .map(log => ({
        ...log,
        formattedDate: new Date(log.dateChanged).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        }),
      }));
  }, [filteredLogs]);

  // Compute text line diffs
  const diffLines = useMemo(() => {
    if (!activeLog) return [];
    return computeLineDiff(activeLog.oldContent, activeLog.newContent);
  }, [activeLog]);

  const changeItemsList = useMemo(() => {
    if (!activeLog) return [];
    return extractStructuredChanges(activeLog.oldContent, activeLog.newContent);
  }, [activeLog]);

  // Handle local status switch for checked logs
  const toggleLogStatus = (logId: string) => {
    if (role === 'Viewer') return;
    const updated = logs.map(l => {
      if (l.id === logId) {
        return {
          ...l,
          status: (l.status === 'Reviewed' ? 'Pending Review' : 'Reviewed') as 'Reviewed' | 'Pending Review',
        };
      }
      return l;
    });
    onUpdateLogs(updated);
  };

  const handleUploadFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 50 * 1024 * 1024) {
        setErrorText('Compliance failure: File exceeds legal size limit of 50 MB.');
        return;
      }
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (!['pdf', 'doc', 'docx', 'rtf'].includes(ext || '')) {
        setErrorText('Invalid format. Permitted standard assets: .pdf, .doc, .docx, .rtf');
        return;
      }
      setUploadFile(file);
      setErrorText('');

      const reader = new FileReader();
      reader.onload = (event) => {
        setCustomText((event.target?.result as string) || '');
      };
      reader.readAsText(file);
    }
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setErrorText('Attach a valid legal file first.');
      return;
    }
    if (!selectedTrgRowId) {
      setErrorText('Trigger compliance pairing: You must link a Grid Rule Row in order to compute dynamic naming.');
      return;
    }

    const row = triggers.find(t => t.id === selectedTrgRowId);
    if (!row) {
      setErrorText('Trigger row not found.');
      return;
    }

    let searchCol = '';
    let targetCellName = '';

    if (uploadTargetFolder === 'Letters') {
      searchCol = 'Member Letter';
      targetCellName = row.memberLetter;
    } else if (uploadTargetFolder === 'Templates') {
      searchCol = 'Requesting Letter';
      targetCellName = row.requestingLetter;
    } else if (uploadTargetFolder === 'Fax Forms') {
      searchCol = 'Rendering Letter';
      targetCellName = row.renderingLetter;
    }

    if (!targetCellName || targetCellName === 'N/A' || targetCellName.trim() === '') {
      setErrorText(`Naming violation: Target column "${searchCol}" is empty for folder type "${uploadTargetFolder}". Try another row.`);
      return;
    }

    const cleanLOB = row.lineOfBusiness.replace(/\s+/g, '');
    const cleanGroup = row.exceptionGroupName.replace(/\s+/g, '');
    const cleanBenefit = row.benefitType.replace(/\s+/g, '');
    const baseDocumentName = `${cleanLOB}_${cleanGroup}_${cleanBenefit}_${searchCol}_${targetCellName.trim()}`;

    // Look up previous documents to handle relocations & increment versioning
    const relevantDocs = documents.filter(doc =>
      doc.clientId === uploadClientId &&
      doc.rootFolder === uploadTargetFolder &&
      doc.baseName === baseDocumentName
    );

    let nextVer = 1;
    let oldDoc: DocumentFile | null = null;

    if (relevantDocs.length > 0) {
      const currentHighest = Math.max(...relevantDocs.map(d => d.version));
      nextVer = currentHighest + 1;
      const actv = relevantDocs.find(d => d.subFolder === 'Updates');
      if (actv) {
        oldDoc = actv;
      }
    }

    const ext = uploadFile.name.split('.').pop()?.toLowerCase() as 'pdf' | 'doc' | 'docx' | 'rtf';
    const finalNameStr = `${baseDocumentName}_v${nextVer}.${ext}`;

    const parsedContent = customText.trim() || `MVP Document Summary Log
Version: v${nextVer}
Date: ${new Date().toISOString().split('T')[0]}

Member Address:
999 Medical Plaza Ave
Syracuse, NY 13202

Denial Reason:
Alternative treatments verified. The clinical request does not conform to state regulations.

Effective Date:
${new Date().toISOString().split('T')[0]}

Coverage Terms:
Coverage reviewed per rule ID trg-${row.id}.`;

    // 1. Upload File
    onUploadDocument({
      clientId: uploadClientId,
      name: finalNameStr,
      baseName: baseDocumentName,
      originalName: uploadFile.name,
      version: nextVer,
      rootFolder: uploadTargetFolder,
      subFolder: 'Updates',
      sizeBytes: uploadFile.size || 18450,
      content: parsedContent,
      extension: ext,
    });

    // 2. Relocate previous document
    if (oldDoc) {
      const movedList = documents.map(doc => {
        if (doc.id === oldDoc.id) {
          const oldE = doc.name.split('.').pop();
          return {
            ...doc,
            subFolder: 'Archived' as SubFolderType,
            name: `${doc.baseName}_v${doc.version}.${oldE}`,
          };
        }
        return doc;
      });
      onUpdateDocuments(movedList);

      // 3. Create active Comparison log
      const logPercentage = calculatePercentChange(oldDoc.content, parsedContent);
      const logChangesSummary = getChangedSectionsSummary(oldDoc.content, parsedContent);
      const structuredListChanges = extractStructuredChanges(oldDoc.content, parsedContent);

      const newLogObj: AnalyticsLog = {
        id: `log-${Date.now()}`,
        documentName: baseDocumentName,
        versionOld: `v${oldDoc.version}`,
        versionNew: `v${nextVer}`,
        dateChanged: new Date().toISOString(),
        folderPath: `${uploadTargetFolder}/Updates`,
        percentChange: logPercentage,
        sectionsChanged: logChangesSummary || 'General details',
        status: 'Pending Review',
        clientId: uploadClientId,
        oldContent: oldDoc.content,
        newContent: parsedContent,
        changes: structuredListChanges,
      };

      onUpdateLogs([newLogObj, ...logs]);
      setSelectedLogId(newLogObj.id);
    } else {
      // Just alert that a first version has been uploaded, but requires page 1 historical files to compute diff logs.
      alert(`Successfully uploaded "${finalNameStr}". Since this is version 1, comparison logs will automatically compute once you upload an incremental v2!`);
    }

    // Reset modals
    setIsUploadOpen(false);
    setUploadFile(null);
    setCustomText('');
    setSelectedTrgRowId('');
    setErrorText('');
  };

  return (
    <div id="analytics-module" className="space-y-4">
      {/* Page Header card */}
      <div className="bg-white border border-slate-200 rounded p-3.5 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center space-x-1.5">
              <TrendingUp className="h-4 w-4 text-blue-600" />
              <span>Document Version Analytics & Diff Viewer</span>
            </h3>
            <p className="text-slate-500 text-[11px] mt-0.5">
              Audit modifications between historical document versions, inspect color-coded side-by-side textual diffs, and review changes on specific clauses.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              onClick={handleGenerateAuditReport}
              className="py-1 px-3 bg-indigo-900 hover:bg-indigo-950 text-white rounded text-xs font-extrabold shadow flex items-center justify-center space-x-1.5 transition cursor-pointer border border-indigo-700"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300 animate-pulse" />
              <span>Generate Audit Report</span>
            </button>

            <button
              type="button"
              onClick={handleExportFullAuditLogsPDF}
              className="py-1 px-3 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-extrabold shadow flex items-center justify-center space-x-1.5 transition cursor-pointer border border-red-500"
              title="Export printable compliance audit log list to PDF"
              id="btn-export-audit-logs"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span>Export Audit Logs</span>
            </button>

            {role !== 'Viewer' ? (
              <button
                type="button"
                onClick={() => {
                  setUploadFile(null);
                  setErrorText('');
                  setIsUploadOpen(true);
                }}
                className="py-1 px-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-bold shadow flex items-center justify-center space-x-1.5 transition cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Changed Document</span>
              </button>
            ) : (
              <button
                disabled
                className="py-1 px-2.5 bg-slate-100 text-slate-400 border border-slate-200 rounded text-xs font-semibold flex items-center justify-center space-x-1.5 opacity-65 cursor-not-allowed"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload (Disabled)</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filter Options Panel */}
      <div className="bg-slate-50 border border-slate-200 rounded p-3 grid grid-cols-1 sm:grid-cols-4 gap-2.5 shadow-sm text-xs font-medium">
        <div>
          <label className="block text-[9px] uppercase font-bold text-slate-500 mb-0.5">Filter Client</label>
          <select
            value={filterClient}
            onChange={e => setFilterClient(e.target.value)}
            className="w-full border border-slate-300 rounded p-1 bg-white text-[11px] text-slate-800 cursor-pointer"
          >
            <option value="">(All Clients)</option>
            {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[9px] uppercase font-bold text-slate-500 mb-0.5">Filter Path (Letters/Templates)</label>
          <select
            value={filterFolder}
            onChange={e => setFilterFolder(e.target.value)}
            className="w-full border border-slate-300 rounded p-1 bg-white text-[11px] text-slate-800 cursor-pointer"
          >
            <option value="">(All Folder Groups)</option>
            <option value="Letters">Letters</option>
            <option value="Templates">Templates</option>
            <option value="Fax Forms">Fax Forms</option>
          </select>
        </div>

        <div>
          <label className="block text-[9px] uppercase font-bold text-slate-500 mb-0.5">Percent Change Range</label>
          <select
            value={filterChangeRange}
            onChange={e => setFilterChangeRange(e.target.value as any)}
            className="w-full border border-slate-300 rounded p-1 bg-white text-[11px] text-slate-800 cursor-pointer"
          >
            <option value="all">All % Changes</option>
            <option value="high">High (&gt; 30%)</option>
            <option value="medium">Medium (10% - 30%)</option>
            <option value="low">Low (&lt; 10%)</option>
          </select>
        </div>

        <div>
          <label className="block text-[9px] uppercase font-bold text-slate-500 mb-0.5">Audit Status</label>
          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value)}
            className="w-full border border-slate-300 rounded p-1 bg-white text-[11px] text-slate-800 cursor-pointer"
          >
            <option value="">(All Statuses)</option>
            <option value="Reviewed">Reviewed</option>
            <option value="Pending Review">Pending Review</option>
          </select>
        </div>
      </div>

      {/* Recharts Percent Change Distribution Chart Over Time */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 mb-4 gap-2">
          <div className="flex items-center space-x-1.5">
            <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                Document Modification Percentages over Time
              </h4>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Chronological representation of version deltas. Bars are color-coded by magnitude (Red &ge; 30%, Amber 10-30%, Blue &lt; 10%).
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-3 text-[9px] font-mono uppercase tracking-wider text-slate-500">
            <span className="flex items-center space-x-1">
              <span className="h-2 w-2 rounded-full bg-rose-500"></span>
              <span>High (&ge;30%)</span>
            </span>
            <span className="flex items-center space-x-1">
              <span className="h-2 w-2 rounded-full bg-amber-500"></span>
              <span>Med (10-30%)</span>
            </span>
            <span className="flex items-center space-x-1">
              <span className="h-2 w-2 rounded-full bg-blue-500"></span>
              <span>Low (&lt;10%)</span>
            </span>
          </div>
        </div>

        {chartData.length === 0 ? (
          <div className="py-10 text-center text-slate-400 italic text-xs">
            No matching version change records found to plot distribution. Try adjusting filters.
          </div>
        ) : (
          <div className="w-full h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis 
                  dataKey="formattedDate" 
                  tick={{ fill: '#64748b', fontSize: 9, fontFamily: 'monospace' }}
                  tickLine={{ stroke: '#cbd5e1' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis 
                  tick={{ fill: '#64748b', fontSize: 9, fontFamily: 'monospace' }}
                  tickFormatter={(val) => `${val}%`}
                  tickLine={{ stroke: '#cbd5e1' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  domain={[0, 100]}
                />
                <Tooltip 
                  cursor={{ fill: 'rgba(241, 245, 249, 0.5)' }}
                  content={({ active, payload }: any) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      const clientName = clients.find(c => c.id === data.clientId)?.name || 'Client';
                      return (
                        <div className="bg-slate-900 border border-slate-800 text-slate-200 p-3 rounded-lg shadow-xl text-[10px] space-y-1 my-0.5 font-sans max-w-[240px]">
                          <div className="font-extrabold text-[11px] border-b border-slate-850 pb-1 text-white truncate text-left">
                            {data.documentName}
                          </div>
                          <div className="text-left mt-1.5">
                            <span className="text-slate-400">Client:</span> <span className="font-bold text-slate-200">{clientName}</span>
                          </div>
                          <div className="text-left">
                            <span className="text-slate-400">Changed On:</span> <span className="text-slate-300">{new Date(data.dateChanged).toLocaleDateString()}</span>
                          </div>
                          <div className="flex items-center space-x-1.5 text-left">
                            <span className="text-slate-400">Version Shift:</span>
                            <span className="bg-slate-800 text-indigo-300 px-1 py-0.2 rounded font-mono font-bold text-[9px]">
                              {data.versionOld} ➔ {data.versionNew}
                            </span>
                          </div>
                          <div className="flex items-center justify-between pt-1.5 border-t border-slate-850 text-left">
                            <span className="text-slate-305 font-medium">Percent Delta:</span>
                            <span className={`font-mono font-black ${
                              data.percentChange >= 30 ? 'text-rose-400' :
                              data.percentChange >= 10 ? 'text-amber-400' :
                              'text-sky-400'
                            }`}>
                              {data.percentChange}%
                            </span>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar 
                  dataKey="percentChange" 
                  radius={[3, 3, 0, 0]} 
                  barSize={20}
                  minPointSize={2}
                >
                  {chartData.map((entry, index) => {
                    const color = entry.percentChange >= 30 ? '#ef4444' :
                                  entry.percentChange >= 10 ? '#f59e0b' :
                                  '#3b82f6';
                    return <Cell key={`cell-${index}`} fill={color} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Grid: 1. Logging Table, 2. Interactive Comparison Visualizer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left Side: Changelog List (1 col) */}
        <div className="lg:col-span-1 space-y-3">
          <div className="bg-white border border-slate-200 rounded p-3 shadow-sm text-xs">
            <h4 className="text-[10px] font-bold text-slate-800 uppercase tracking-wider mb-2.5 border-b border-slate-100 pb-1.5 flex items-center justify-between">
              <span>Auditable Version Shifts</span>
              <span className="p-0.5 px-1.5 text-[9px] rounded-full bg-slate-100 text-slate-600 font-mono font-bold">
                {filteredLogs.length} logged
              </span>
            </h4>

            {filteredLogs.length === 0 ? (
              <div className="text-center py-6 text-slate-405">
                No matching change logs available.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-0.5">
                {filteredLogs.map((log) => {
                  const isActive = log.id === selectedLogId;
                  const clientName = clients.find(c => c.id === log.clientId)?.name || 'J&J';
                  const isReviewed = log.status === 'Reviewed';

                  return (
                    <div
                      key={log.id}
                      onClick={() => setSelectedLogId(log.id)}
                      className={`p-2.5 rounded border text-left transition cursor-pointer text-[11px] ${
                        isActive
                          ? 'border-blue-600 bg-blue-50/50 shadow-xs'
                          : 'border-slate-200 hover:bg-slate-50 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[9px] font-mono text-blue-700 bg-blue-100 px-1 py-0.2 rounded font-black max-w-[125px] truncate">
                          {clientName}
                        </span>
                        <div className="flex items-center space-x-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleLogStatus(log.id);
                            }}
                            className={`text-[8px] px-1.5 py-0.2 rounded font-bold cursor-pointer transition ${
                              isReviewed
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                            }`}
                          >
                            {log.status}
                          </button>
                        </div>
                      </div>

                      <div className="font-bold text-slate-800 line-clamp-1 leading-normal" title={log.documentName}>
                        {log.documentName}
                      </div>

                      <div className="flex items-center justify-between mt-1.5 text-[10px] font-medium text-slate-500">
                        <span className="font-mono bg-slate-100 text-slate-600 rounded px-1">
                          {log.versionOld} ➔ {log.versionNew}
                        </span>
                        <span>{new Date(log.dateChanged).toLocaleDateString()}</span>
                        <span className="text-red-600 font-bold font-mono">
                          {log.percentChange}% Delta
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Detailed Comparer (2 cols) */}
        <div id="side-by-side-pane" className="lg:col-span-2 space-y-3">
          {activeLog ? (
            <div className="bg-white border border-slate-200 rounded shadow-sm overflow-hidden text-xs">
              {/* Diff Header */}
              <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <h4 className="font-bold text-slate-800 flex items-center space-x-1.5 text-xs">
                    <span className="text-blue-600">⚖</span>
                    <span>Version Comparison Visualizer</span>
                  </h4>
                  <p className="text-slate-500 text-[10px] mt-0.5 truncate max-w-sm" title={activeLog.documentName}>
                    {activeLog.documentName}
                  </p>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={handlePrintAuditReport}
                    className="py-1 px-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 hover:text-slate-900 rounded font-bold shadow-xs flex items-center space-x-1.5 transition cursor-pointer text-[10px]"
                    title="Export professional comparative compliance logs to printable audited PDF"
                  >
                    <Printer className="h-3 w-3 text-indigo-605" />
                    <span>Export Audit PDF</span>
                  </button>
                  <div className="flex items-center space-x-0.5 font-mono text-[9px]">
                    <span className="px-1.5 py-0.5 bg-red-105 text-red-800 border border-red-200 font-bold rounded">
                      {activeLog.versionOld} (Old)
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-405" />
                    <span className="px-1.5 py-0.5 bg-emerald-105 text-emerald-800 border border-emerald-200 font-bold rounded">
                      {activeLog.versionNew} (New)
                    </span>
                  </div>
                </div>
              </div>

              {/* Side-by-Side Scrolling Display */}
              <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-900 overflow-x-auto text-[10px] h-[300px] overflow-y-auto">
                {/* Left Pane - Old Document */}
                <div className="space-y-1 bg-slate-950 border border-slate-850 rounded p-2.5">
                  <div className="text-[9px] font-bold text-rose-400 uppercase pb-1 border-b border-slate-800 font-mono tracking-wider">
                    Historical Record ({activeLog.versionOld})
                  </div>
                  <pre className="mt-1.5 font-mono text-slate-400 whitespace-pre-wrap leading-relaxed space-y-0.5 text-[9px]">
                    {diffLines.map((line, idx) => {
                      if (!line.left) return null; // Skip added on this side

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
                          key={`left-${idx}`}
                          className={`py-0.5 px-1 rounded flex transition-colors ${
                            isDeleted ? 'bg-red-950/40 text-rose-350 border-l-2 border-red-500 font-semibold' :
                            isModified ? 'bg-amber-950/30 text-amber-305 border-l-2 border-amber-500 font-semibold' : ''
                          }`}
                        >
                          <span className="text-[9px] text-slate-650 w-5 pr-1 select-none font-mono text-right shrink-0">{line.left.lineNum}</span>
                          <span className="break-all">{contentElement || ' '}</span>
                        </div>
                      );
                    })}
                  </pre>
                </div>

                {/* Right Pane - New Document */}
                <div className="space-y-1 bg-slate-950 border border-slate-850 rounded p-2.5">
                  <div className="text-[9px] font-bold text-emerald-400 uppercase pb-1 border-b border-slate-800 font-mono tracking-wider">
                    Modified Active Version ({activeLog.versionNew})
                  </div>
                  <pre className="mt-1.5 font-mono text-slate-400 whitespace-pre-wrap leading-relaxed space-y-0.5 text-[9px]">
                    {diffLines.map((line, idx) => {
                      if (!line.right) return null; // Skip deleted on this side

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
                          key={`right-${idx}`}
                          className={`py-0.5 px-1 rounded flex transition-colors ${
                            isAdded ? 'bg-emerald-950/40 text-emerald-355 border-l-2 border-emerald-500 font-semibold' :
                            isModified ? 'bg-amber-950/30 text-amber-305 border-l-2 border-amber-500 font-semibold' : ''
                          }`}
                        >
                          <span className="text-[9px] text-slate-650 w-5 pr-1 select-none font-mono text-right shrink-0">{line.right.lineNum}</span>
                          <span className="break-all">{contentElement || ' '}</span>
                        </div>
                      );
                    })}
                  </pre>
                </div>
              </div>

              {/* Legends */}
              <div className="p-2.5 bg-slate-50 border-y border-slate-100 flex items-center justify-start space-x-3 text-[9px] font-mono text-slate-500">
                <span className="flex items-center space-x-1">
                  <span className="h-2 w-2.5 bg-red-200 border border-red-400 rounded inline-block"></span>
                  <span>Deleted element</span>
                </span>
                <span className="flex items-center space-x-1">
                  <span className="h-2 w-2.5 bg-emerald-200 border border-emerald-400 rounded inline-block"></span>
                  <span>Added element</span>
                </span>
                <span className="flex items-center space-x-1">
                  <span className="h-2 w-2.5 bg-amber-200 border border-amber-400 rounded inline-block"></span>
                  <span>Modified paragraph</span>
                </span>
              </div>

              {/* Tabular Change Summary Section beneath side-by-side (3.3) */}
              <div className="p-3.5 space-y-2">
                <h4 className="text-[10px] font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1">
                  <span>📋 Tabular Clause Change Audit Summary</span>
                </h4>

                {changeItemsList.length === 0 ? (
                  <div className="p-3 bg-slate-50 rounded text-[11px] text-slate-600 border border-dashed text-center">
                    No structural clause shifts detected. Diff is strictly cosmetic spacing edits.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded">
                    <table className="w-full text-left font-sans text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold font-mono text-[10px]">
                          <th className="p-2 pl-3">Section Name</th>
                          <th className="p-2">Historical Wording ({activeLog.versionOld})</th>
                          <th className="p-2">Revised Active Wording ({activeLog.versionNew})</th>
                          <th className="p-2 pr-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {changeItemsList.map((itm) => (
                          <tr key={itm.id} className="hover:bg-slate-50/50 transition">
                            <td className="p-2 pl-3 font-semibold text-slate-850 font-mono align-top max-w-[100px] truncate">
                              {itm.section}
                            </td>
                            <td className="p-2 text-slate-600 font-mono text-[9px] max-w-[180px] break-words whitespace-pre-wrap align-top">
                              {itm.oldValue}
                            </td>
                            <td className="p-2 text-slate-600 font-mono text-[9px] max-w-[180px] break-words whitespace-pre-wrap align-top">
                              {itm.newValue}
                            </td>
                            <td className="p-2 pr-3 text-right align-top">
                              <span className={`inline-flex px-1.5 py-0.2 text-[8px] font-bold rounded uppercase leading-none ${
                                itm.type === 'Added' ? 'bg-emerald-100 text-emerald-800' :
                                itm.type === 'Removed' ? 'bg-red-100 text-red-800' :
                                'bg-amber-100 text-amber-800'
                              }`}>
                                {itm.type}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded p-8 text-center text-xs">
              <FileText className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="font-bold text-slate-600">Select a version log row on the left</p>
              <p className="text-slate-500 mt-0.5">
                This display renders line-by-line colored diffs comparing parent histories against active Updates formats.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Upload Changed Document Modal */}
      {isUploadOpen && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-3 z-50 overflow-y-auto text-xs">
          <div className="bg-white rounded shadow-xl w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col">
            <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-800 flex items-center space-x-1.5 text-xs">
                  <span className="text-blue-600">✍</span>
                  <span>Upload & Audit Changed Document Version</span>
                </h3>
                <p className="text-[10px] text-slate-500">Auto-increment next index and relocate previous file to Archived</p>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadOpen(false)}
                className="text-slate-405 hover:text-slate-610 font-bold pr-1 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="overflow-y-auto p-4 space-y-3">
              {/* Client & folder settings */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Target Client</label>
                  <select
                    value={uploadClientId}
                    onChange={e => setUploadClientId(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded p-1.5 bg-slate-55 text-slate-800 cursor-pointer font-bold font-sans"
                  >
                    {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Target Folder Group</label>
                  <select
                    value={uploadTargetFolder}
                    onChange={e => setUploadTargetFolder(e.target.value as any)}
                    className="w-full text-xs border border-slate-300 rounded p-1.5 bg-slate-55 text-slate-800 cursor-pointer font-bold font-sans"
                  >
                    <option value="Letters">Letters (updates Member Letter)</option>
                    <option value="Templates">Templates (updates Requesting Letter)</option>
                    <option value="Fax Forms">Fax Forms (updates Rendering Letter)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Folder Destination</label>
                  <input
                    type="text"
                    value={`/${uploadTargetFolder}/Updates (Auto-Enforced)`}
                    disabled
                    className="w-full text-xs border border-slate-200 rounded p-1.5 bg-slate-100 text-slate-500 font-semibold"
                  />
                </div>
              </div>

              {/* Upload file section */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="border-2 border-dashed border-slate-200 hover:border-blue-400 rounded p-4 flex flex-col items-center justify-center text-center transition bg-slate-50/50">
                  <Upload className="h-6 w-6 text-slate-400 mb-1" />
                  <p className="text-[11px] font-bold text-slate-700">Drag & Drop or click to attach modified document</p>
                  <p className="text-[9px] text-slate-400 mt-0.5 mb-2">Allowed standard extensions: PDF, DOC, DOCX, RTF (Max 50MB)</p>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.rtf"
                    onChange={handleUploadFileChange}
                    className="text-[10px] file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-[10px] file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                  />
                  {uploadFile && (
                    <div className="mt-2 p-1.5 bg-emerald-50 text-emerald-800 rounded border border-emerald-100 text-[10px] w-full flex items-center justify-between font-mono">
                      <span className="truncate pr-1.5">{uploadFile.name} ({(uploadFile.size / 1024).toFixed(1)} KB)</span>
                      <span className="text-emerald-600 font-bold shrink-0">✓ Attached</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
                    Simulate Document Text (Provide changes to compare side-by-side)
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Wording in this textarea represents the newly revised file text. Place modifications on Member Address, Denial Reason, or Effective dates to trigger red/green highlights!"
                    value={customText}
                    onChange={e => setCustomText(e.target.value)}
                    className="w-full text-[11px] border border-slate-300 rounded p-1.5 font-mono text-slate-700 focus:ring-1 focus:ring-blue-500 focus:outline-none"
                  ></textarea>
                </div>
              </div>

              {/* Pair Trigger row */}
              <div>
                <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wider mb-1">
                  Bind Compliance Validation Grid Row (Pairs filename rules)
                </label>
                <div className="border border-slate-200 rounded overflow-x-auto max-h-[120px]">
                  <table className="w-full text-left text-[11px] text-slate-600 border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold sticky top-0 text-[10px]">
                        <th className="p-1 px-2">Link</th>
                        <th className="p-1 px-2">LOB</th>
                        <th className="p-1 px-2">Exception Group</th>
                        <th className="p-1 px-2">Benefit</th>
                        <th className="p-1 px-2 bg-blue-50/70 text-blue-900 border-x border-blue-200 font-bold">
                          Selected Column target Cell ({uploadTargetFolder === 'Letters' ? 'Letters' : uploadTargetFolder === 'Templates' ? 'Templates' : 'Fax Forms'})
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {triggers.map((trg) => {
                        const targetCell = uploadTargetFolder === 'Letters' ? trg.memberLetter :
                                           uploadTargetFolder === 'Templates' ? trg.requestingLetter :
                                           trg.renderingLetter;
                        const isInvalidVal = !targetCell || targetCell === 'N/A' || targetCell.trim() === '';
                        const isSelected = selectedTrgRowId === trg.id;

                        return (
                          <tr
                            key={trg.id}
                            onClick={() => {
                              if (!isInvalidVal) {
                                setSelectedTrgRowId(trg.id);
                                setErrorText('');
                              }
                            }}
                            className={`hover:bg-slate-50 cursor-pointer ${
                              isSelected ? 'bg-blue-50/70 font-semibold text-blue-900' : ''
                            } ${isInvalidVal ? 'opacity-40 hover:bg-white cursor-not-allowed' : ''}`}
                          >
                            <td className="p-1 px-2">
                              <input
                                type="radio"
                                name="uploadTrgRow"
                                checked={isSelected}
                                disabled={isInvalidVal}
                                readOnly
                                className="h-3 w-3 text-blue-600 focus:ring-blue-500 cursor-pointer"
                              />
                            </td>
                            <td className="p-1 px-2 font-mono text-[10px]">{trg.lineOfBusiness}</td>
                            <td className="p-1 px-2 font-mono text-[10px]">{trg.exceptionGroupName}</td>
                            <td className="p-1 px-2 font-mono text-[10px]">{trg.benefitType}</td>
                            <td className={`p-1 px-2 font-mono font-semibold text-[10px] relative ${
                              isInvalidVal ? 'text-red-500 font-bold' : 'text-blue-700'
                            }`}>
                              {isInvalidVal ? '❌ MISSING CORRESPONDING MAP' : targetCell}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {errorText && (
                <div className="p-2 bg-red-50 text-red-700 font-bold border border-red-200 rounded flex items-center space-x-1.5 text-[11px]">
                  <AlertCircle className="h-4 w-4 text-red-600" />
                  <span>{errorText}</span>
                </div>
              )}

              {/* Preview pattern */}
              {selectedTrgRowId && (
                <div className="bg-blue-50/50 rounded p-2.5 border border-blue-200 font-mono text-[11px]">
                  <span className="text-blue-800 font-bold block mb-0.5">💡 Custom Compliance Version Naming Preview:</span>
                  <div className="text-slate-700 font-semibold bg-white/70 p-1.5 rounded border border-blue-100 break-all text-[10px]">
                    {(() => {
                      const trg = triggers.find(t => t.id === selectedTrgRowId);
                      if (!trg) return '';
                      const cleanL = trg.lineOfBusiness.replace(/\s+/g, '');
                      const cleanG = trg.exceptionGroupName.replace(/\s+/g, '');
                      const cleanB = trg.benefitType.replace(/\s+/g, '');
                      const searchCol = uploadTargetFolder === 'Letters' ? 'Member Letter' :
                                        uploadTargetFolder === 'Templates' ? 'Requesting Letter' :
                                        'Rendering Letter';
                      const cellVal = uploadTargetFolder === 'Letters' ? trg.memberLetter :
                                      uploadTargetFolder === 'Templates' ? trg.requestingLetter :
                                      trg.renderingLetter;
                      return `${cleanL}_${cleanG}_${cleanB}_${searchCol}_${cellVal}_v[INDEX].${uploadFile?.name.split('.').pop() || 'pdf'}`;
                    })()}
                  </div>
                </div>
              )}

              <div className="p-3 bg-slate-100 border-t border-slate-200 flex justify-end space-x-1.5 rounded-b">
                <button
                  type="button"
                  onClick={() => setIsUploadOpen(false)}
                  className="px-3 py-1 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded text-xs shadow transition cursor-pointer"
                >
                  Analyze & Upload Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Executive AI Compliance Audit Report Modal */}
      {showAuditModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden animate-scaleUp">
            <div className="p-4 bg-indigo-950 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Cpu className="h-4.5 w-4.5 text-indigo-400 animate-pulse" />
                <h3 className="font-mono text-xs font-black uppercase tracking-widest text-indigo-200">
                  Compliance Executive Audit Report (AI-Powered)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAuditModal(false)}
                className="text-indigo-200 hover:text-white font-extrabold text-sm"
              >
                ✕
              </button>
            </div>

            <div className="p-5 bg-slate-50 border-b border-indigo-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center space-x-2.5">
                <Sparkles className="h-5 w-5 text-indigo-650 shrink-0 animate-bounce" />
                <div>
                  <p className="font-extrabold text-slate-800">
                    Live Audit Summary for: <span className="bg-indigo-100 text-indigo-800 px-1.5 py-0.2 rounded font-mono font-bold">{clients.find(c => c.id === selectedClientId)?.name || 'Elevance'}</span>
                  </p>
                  <p className="text-slate-500 text-[10px] mt-0.5">
                    Analyzed with modern regulatory guidelines of CMS Health Insurance.
                  </p>
                </div>
              </div>
              {!isGeneratingAudit && auditReportMarkdown && (
                <button
                  type="button"
                  onClick={() => {
                    const printArea = window.open('', '_blank');
                    if (printArea) {
                      printArea.document.write(`
                        <html>
                          <head>
                            <title>Executive Compliance Audit Sheet: AI generated</title>
                            <style>
                              body { font-family: system-ui, sans-serif; padding: 40px; color: #1e293b; background: white; max-width: 800px; margin: auto; }
                              hr { border: 0; border-top: 1px solid #cbd5e1; margin-block: 20px; }
                              h2 { color: #1e1b4b; border-bottom: 2px solid #6366f1; padding-bottom: 4px; font-size: 14px; text-transform: uppercase; }
                              h3 { color: #312e81; margin-top: 25px; font-size: 13px; }
                              ul { padding-left: 20px; }
                              li { margin-bottom: 6px; }
                              strong { color: #0f172a; }
                            </style>
                          </head>
                          <body>
                            <h1>AI-POWERED CORPORATE COMPLIANCE DECREE</h1>
                            <p style="font-size: 11px; color: #64748b; font-weight: bold;">TIMESTAMP: ${new Date().toLocaleString()}</p>
                            <hr />
                            <div>${auditReportMarkdown.replace(/\n\n/g, '<p></p>').replace(/\n/g, '<br />')}</div>
                          </body>
                        </html>
                      `);
                      printArea.document.close();
                      setTimeout(() => {
                        printArea.print();
                      }, 500);
                    }
                  }}
                  className="py-1 px-3 bg-white hover:bg-slate-50 text-indigo-950 font-bold border border-slate-300 rounded text-[11px] shadow-xs cursor-pointer flex items-center space-x-1"
                >
                  <Printer className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Print Executive Summary</span>
                </button>
              )}
            </div>

            <div className="p-6 overflow-y-auto flex-1 bg-white">
              {isGeneratingAudit ? (
                <div className="py-24 text-center flex flex-col items-center justify-center space-y-4">
                  <div className="h-8 w-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs text-slate-500 font-medium animate-pulse">
                    Synthesizing current repository assets, version timelines, and folder logs. Please wait...
                  </p>
                </div>
              ) : (
                <QuickMarkdown content={auditReportMarkdown} />
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAuditModal(false)}
                className="px-5 py-1.5 bg-indigo-900 hover:bg-indigo-950 text-white font-extrabold rounded-lg text-xs"
              >
                Close Report Link
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Custom formatted live parsing component for senior auditor compliance output
function QuickMarkdown({ content }: { content: string }) {
  if (!content) return null;
  const lines = content.split('\n');
  return (
    <div className="space-y-2.5 text-xs text-slate-800 leading-relaxed font-sans">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('####')) {
          return (
            <h5 key={idx} className="font-extrabold text-slate-900 border-b border-slate-100 pb-1 mt-4 text-[11px] uppercase font-mono tracking-wider">
              {trimmed.replace(/^####\s*/, '')}
            </h5>
          );
        }
        if (trimmed.startsWith('###')) {
          return (
            <h4 key={idx} className="font-black text-indigo-950 text-xs mt-5 border-l-4 border-indigo-500 pl-2 uppercase font-mono tracking-wide">
              {trimmed.replace(/^###\s*/, '')}
            </h4>
          );
        }
        if (trimmed.startsWith('##')) {
          return (
            <h3 key={idx} className="font-extrabold text-indigo-900 text-sm mt-6 pb-0.5 border-b border-indigo-100">
              {trimmed.replace(/^##\s*/, '')}
            </h3>
          );
        }
        if (trimmed.startsWith('#')) {
          return (
            <h2 key={idx} className="font-black text-slate-900 text-base pb-1 mt-7 border-b-2 border-indigo-600 font-mono tracking-tight flex items-center">
              {trimmed.replace(/^#\s*/, '')}
            </h2>
          );
        }
        if (trimmed.startsWith('-') || trimmed.startsWith('*')) {
          const text = trimmed.replace(/^[-*]\s*/, '');
          const parts = text.split('**');
          return (
            <div key={idx} className="flex items-start space-x-2 pl-4 text-slate-700 py-0.5">
              <span className="text-indigo-550 font-bold shrink-0 mt-0.5">•</span>
              <span className="flex-1">
                {parts.map((p, pIdx) => pIdx % 2 === 1 ? <strong key={pIdx} className="font-black text-slate-950">{p}</strong> : p)}
              </span>
            </div>
          );
        }
        if (trimmed === '') return <div key={idx} className="h-1.5" />;
        
        const parts = line.split('**');
        return (
          <p key={idx} className="text-slate-700 leading-relaxed">
            {parts.map((p, pIdx) => pIdx % 2 === 1 ? <strong key={pIdx} className="font-black text-slate-950">{p}</strong> : p)}
          </p>
        );
      })}
    </div>
  );
}
