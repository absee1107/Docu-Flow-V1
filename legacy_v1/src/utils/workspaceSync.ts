import JSZip from 'jszip';

interface WorkspaceDocumentSummary {
  rootFolder: string;
  subFolder: string;
  name: string;
  content?: string;
}


function sanitizeFileName(value: string): string {
  return (value || 'workspace')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim() || 'workspace';
}

function ensureDirectoryHandle(dirHandle: any, name: string): Promise<any> {
  return dirHandle.getDirectoryHandle(name, { create: true });
}

function getStandardSubfolders(rootFolder: string): string[] {
  if (rootFolder === 'Letters') return ['Updates', 'Archived'];
  if (rootFolder === 'Templates') return ['Live', 'Drafts'];
  if (rootFolder === 'Fax Forms') return ['Pending', 'Approved'];
  return ['General'];
}

export function generateTriggerCSV(triggers: readonly any[]): string {
  const headers = [
    'Line of Business',
    'Exception Group Name',
    'Benefit Type',
    'Policy State',
    'Drug Name',
    'Rendering Provider Network',
    'Preferred Language',
    'Entity Type',
    'Request Category',
    'Stacking Appeal Document',
    'Member Letter',
    'Requesting Letter',
    'Rendering Letter',
  ];

  const escapeCell = (value: string | number | undefined) => {
    const text = `${value ?? ''}`.replace(/"/g, '""');
    return /[",\n]/.test(text) ? `"${text}"` : text;
  };

  const lines = [headers.map(escapeCell).join(',')];

  triggers.forEach((row) => {
    const values = headers.map((header) => {
      const key = header.toLowerCase().replace(/[^a-z0-9]+(.)/g, (_, char) => char.toUpperCase());
      return escapeCell((row as any)[key]);
    });
    lines.push(values.join(','));
  });

  return `${lines.join('\n')}\n`;
}

export async function downloadWorkspaceZIP(
  documents: WorkspaceDocumentSummary[],
  triggers: readonly any[],
  clients: Array<{ name?: string }>,
  workspaceName = 'workspace'
): Promise<void> {
  const zip = new JSZip();

  zip.file('trigger_compliance_matrix.csv', generateTriggerCSV(triggers));
  zip.file('manifest.json', JSON.stringify({
    generatedAt: new Date().toISOString(),
    clientCount: clients.length,
    documentCount: documents.length,
  }, null, 2));

  documents.forEach((doc) => {
    const relativePath = `${sanitizeFileName(doc.rootFolder)}/${sanitizeFileName(doc.subFolder)}/${sanitizeFileName(doc.name)}`;
    zip.file(`documents/${relativePath}`, doc.content || '');
  });

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeFileName(workspaceName)}.zip`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function initializeClientDirectoryOnFS(
  rootHandle: any,
  clientName: string,
  customFolders: string[] = []
): Promise<void> {
  if (!rootHandle?.getDirectoryHandle) {
    throw new Error('A native directory handle is required to initialize the workspace structure.');
  }

  const clientFolder = await ensureDirectoryHandle(rootHandle, sanitizeFileName(clientName));
  const standardFolders = ['Letters', 'Templates', 'Fax Forms'];

  for (const folder of [...standardFolders, ...customFolders]) {
    const rootFolder = await ensureDirectoryHandle(clientFolder, sanitizeFileName(folder));
    for (const subFolder of getStandardSubfolders(folder)) {
      await ensureDirectoryHandle(rootFolder, sanitizeFileName(subFolder));
    }
  }
}

export async function writeTriggerCSVToFS(rootHandle: any, triggers: readonly any[]): Promise<void> {
  if (!rootHandle?.getFileHandle) {
    throw new Error('A native directory handle is required for file writes.');
  }

  const fileHandle = await rootHandle.getFileHandle('trigger_compliance_matrix.csv', { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(generateTriggerCSV(triggers));
  await writable.close();
}

export async function writeDocumentToFS(
  rootHandle: any,
  clientName: string,
  doc: WorkspaceDocumentSummary
): Promise<void> {
  if (!rootHandle?.getDirectoryHandle) {
    throw new Error('A native directory handle is required for file writes.');
  }

  const clientFolder = await ensureDirectoryHandle(rootHandle, sanitizeFileName(clientName));
  const rootFolder = await ensureDirectoryHandle(clientFolder, sanitizeFileName(doc.rootFolder));
  const subFolder = await ensureDirectoryHandle(rootFolder, sanitizeFileName(doc.subFolder));
  const fileHandle = await subFolder.getFileHandle(sanitizeFileName(doc.name), { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(doc.content || '');
  await writable.close();
}

export async function removeDocumentFromFS(
  rootHandle: any,
  clientName: string,
  doc: WorkspaceDocumentSummary
): Promise<void> {
  if (!rootHandle?.getDirectoryHandle) {
    throw new Error('A native directory handle is required for file removals.');
  }

  const clientFolder = await rootHandle.getDirectoryHandle(sanitizeFileName(clientName), { create: false });
  const rootFolder = await clientFolder.getDirectoryHandle(sanitizeFileName(doc.rootFolder), { create: false });
  const subFolder = await rootFolder.getDirectoryHandle(sanitizeFileName(doc.subFolder), { create: false });
  await subFolder.removeEntry(sanitizeFileName(doc.name));
}
