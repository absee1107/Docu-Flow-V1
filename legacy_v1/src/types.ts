export type UserRole = 'Admin' | 'Editor' | 'Viewer';

export type StorageType = 'ftp' | 's3' | 'local' | 'azure';

export interface StorageCredentials {
  type: StorageType;
  host: string;
  port?: string;
  bucketName?: string;
  rootPath: string;
  username: string;
  token?: string;
  apiKey?: string;
  isConnected: boolean;
}

export interface Client {
  id: string;
  name: string;
}

export type RootFolderType = 'Letters' | 'Templates' | 'Fax Forms';
export type SubFolderType = 'Updates' | 'Archived' | 'Format';

export interface DocumentFile {
  id: string;
  clientId: string;
  name: string; // E.g., 'Commercial_HPH_Medical_Member Letter_MVP ADL Pre-Service Denial Mem_v2.pdf'
  baseName: string; // The generated part before version, e.g. 'Commercial_HPH_Medical_Member Letter_MVP ADL Pre-Service Denial Mem'
  originalName: string; // E.g. 'MVP ADL Pre-Service Denial Mem.pdf'
  version: number; // E.g., 1, 2, 3
  rootFolder: RootFolderType;
  subFolder: SubFolderType;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
  content: string; // Raw text contents for diff and comparison
  extension: 'pdf' | 'doc' | 'docx' | 'rtf';
  status?: 'Pending' | 'Approved' | 'Flagged';
}

export interface TriggerRow {
  id: string;
  lineOfBusiness: string;
  exceptionGroupName: string;
  benefitType: string;
  policyState: string;
  drugName: string;
  renderingProviderNetwork: string;
  preferredLanguage: string;
  entityType: string;
  requestCategory: string;
  stackingAppealDocument: string;
  memberLetter: string;
  requestingLetter: string;
  renderingLetter: string;
}

export interface TemplateOperationalRow {
  id: string;
  mvpLetterName: string;
  lineOfBusiness: string;
  recipientVersion: string;
  letterTypeStatus: string;
  triggerRequired: string;
  language: string;
  state: string;
  keywordRule: string;
  dropdownReasons: string;
  notes: string;
}

export interface ChangeItem {
  id: string;
  section: string;
  oldValue: string;
  newValue: string;
  type: 'Added' | 'Removed' | 'Modified';
}

export interface AnalyticsLog {
  id: string;
  documentName: string;
  versionOld: string;
  versionNew: string;
  dateChanged: string;
  folderPath: string;
  percentChange: number;
  sectionsChanged: string; // E.g., 'Coverage terms, Effective date, Denial reason'
  status: 'Reviewed' | 'Pending Review';
  clientId: string;
  oldContent: string;
  newContent: string;
  changes: ChangeItem[];
}
