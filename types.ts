
export interface RawRow {
  [key: string]: any;
}

export interface DisputeComment {
  id: string;
  user: string;
  role: UserRole;
  message: string;
  timestamp: number;
  replyToId?: string;
  replyToUser?: string;
  replyToSnippet?: string;
}

export interface Notification {
  id: string;
  fromEmail: string;
  caseReference: string;
  reportId: string;
  snippet: string;
  timestamp: number;
  isRead: boolean;
}

export interface DisputeRecord {
  cycle: string;
  merchant: string;
  dueDate: string;
  caseReference: string;
  reasonCode: string;
  reasonCategory: string;
  transactionDate: string;
  transactionAmount: number | string;
  
  datePost?: string;
  disputeAmount?: number | string;

  cardLast4: string;
  opayoMatch: 'MATCH' | 'NO_MATCH' | 'N/A';
  
  opayoReference?: string; 
  bookingAddress?: string;
  transAddress?: string;

  penairMatch?: 'MATCH' | 'NO_MATCH' | 'N/A';
  folderNumber?: string;
  travelDate?: string;
  origin?: string;
  destination?: string;
  airlineCode?: string;
  invoiceDate?: string;
  returnDate?: string;
  emailId?: string;

  scam?: 'Scam' | 'No Scam';
  chargebackRemarks?: string;
  evidenceFile?: {
    name: string;
    data: string;
    type: string;
  };

  comments?: DisputeComment[];

  internalSlaStatus?: 'ACCEPTED' | 'DISMISSED';
  futureTravelStatus?: 'ACCEPTED' | 'DISMISSED'; 

  currentLock?: {
    user: string;
    timestamp: number;
  } | null;

  rfiStatus?: 'PENDING' | 'RESOLVED';
  rfiMessage?: string;
  rfiAttachment?: {
    name: string;
    data: string;
    type: string;
  };

  bookingStatus?: string;
  scheduleChange?: string;
  noShow?: string;
  cancellationPenalty?: string;
  ticketingRemarks?: string; 

  refundStatus?: string;
  remarks?: string;

  originalRow?: RawRow; 
  importDate?: string;
  sourceReport?: string;
  reportId?: string; 
  _ts?: number; 
}

export interface OpayoRow {
  amount: number;
  last4: string;
  reference: string;
  bookingAddress: string;
  transAddress: string;
}

export interface PenairRow {
  inetRef: string;
  folderNumber: string;
  travelDate: string;
  origin: string;
  destination: string;
  airlineCode: string;
  invoiceDate: string;
  returnDate: string;
  emailId: string;
}

export type UserRole = 'ADMIN' | 'TICKETING' | 'REFUNDS' | 'ANALYST';

export interface PortalUser {
  id: string;
  email: string;
  role: UserRole;
  status: 'ACTIVE' | 'SUSPENDED';
  lastLogin?: number;
  lastLoginMethod?: 'MFA' | 'BYPASS';
  createdAt: number;
  notifications?: Notification[];
}

export interface ChatGroup {
  id: string;
  name: string;
  creator_email: string;
  is_dm: boolean;
  created_at: string;
  members?: string[]; // Array of emails
}

export interface FileData {
  name: string;
  data: RawRow[];
}

export interface SavedReport {
  id: string;
  timestamp: number;
  name: string;
  baseFileName: string;
  newFileName: string;
  anomalies: DisputeRecord[];
  aiAnalysis: string | null;
  summaryStats: {
    count: number;
    totalValue: number;
  };
  isTruncated?: boolean;
  isDeleted?: boolean;
}

export interface CloudConfig {
  url: string;
  key: string;
  tableName: string;
  enabled: boolean;
  isSystemConfig?: boolean;
}

export interface DriveConfig {
  baseFileId: string;
  autoSync: boolean;
  autoProcess: boolean;
  
  lastBaseTimestamp?: number;

  opayoBridgeUrl: string;
  opayoFolderName: string;
  lastOpayoTimestamp?: number;

  batchBridgeUrl: string;
  batchFolderName: string;
  lastBatchTimestamp?: number;

  penairBridgeUrl: string;
  penairFolderName: string;
  lastPenairTimestamp?: number;

  evidenceBridgeUrl: string;
  evidenceFolderName: string;
  lastEvidenceTimestamp?: number;
}

export interface EmailConfig {
  serviceId: string;
  templateId: string;
  publicKey: string;
  enabled: boolean;
}

export enum AnalysisStatus {
  IDLE,
  ANALYZING,
  COMPLETE,
  ERROR
}
