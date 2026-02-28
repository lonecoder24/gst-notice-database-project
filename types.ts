
export enum NoticeStatus {
  RECEIVED = 'Received',
  ASSIGNED = 'Assigned',
  DRAFTING = 'Drafting',
  FILED = 'Reply Filed',
  HEARING = 'Hearing Scheduled',
  CLOSED = 'Closed',
  APPEAL = 'Appeal'
}

export enum RiskLevel {
  LOW = 'Low',
  MEDIUM = 'Medium',
  HIGH = 'High',
  CRITICAL = 'Critical'
}

export enum HearingStatus {
  SCHEDULED = 'Scheduled',
  ADJOURNED = 'Adjourned',
  HEARD = 'Heard - Order Reserved',
  CONCLUDED = 'Concluded',
  CANCELLED = 'Cancelled'
}

export enum UserRole {
  ADMIN = 'Admin',
  PARTNER = 'Partner',
  SENIOR_ASSOCIATE = 'Senior Associate',
  JUNIOR_ASSOCIATE = 'Junior Associate'
}

export type PermissionType = 'view_notices' | 'create_notices' | 'edit_notices' | 'delete_notices' | 'manage_users' | 'export_data' | 'manage_lan' | 'view_reports';

export const ALL_PERMISSIONS: PermissionType[] = [
  'view_notices',
  'create_notices',
  'edit_notices',
  'delete_notices',
  'manage_users',
  'export_data',
  'manage_lan',
  'view_reports'
];

export const DEFAULT_ROLE_PERMISSIONS: Record<string, PermissionType[]> = {
  [UserRole.ADMIN]: ['view_notices', 'create_notices', 'edit_notices', 'delete_notices', 'manage_users', 'export_data', 'manage_lan', 'view_reports'],
  [UserRole.PARTNER]: ['view_notices', 'create_notices', 'edit_notices', 'delete_notices', 'manage_users', 'export_data', 'view_reports'],
  [UserRole.SENIOR_ASSOCIATE]: ['view_notices', 'create_notices', 'edit_notices', 'export_data', 'view_reports'],
  [UserRole.JUNIOR_ASSOCIATE]: ['view_notices'] // Can view, but edits go to approval
};

export interface WorkflowStage {
  id: string;
  name: string;
  color: 'slate' | 'blue' | 'green' | 'red' | 'amber' | 'purple' | 'indigo' | 'cyan';
  type: 'Open' | 'Closed'; // Determines if overdue logic applies
  allowedNext: string[]; // IDs/Names of stages allowed to transition to
}

export interface User {
  id?: number;
  username: string;
  passwordHash: string; // SHA-256(salt:password) hex string
  salt: string;         // 16-byte random hex, unique per user
  fullName: string;
  role: string;
  email: string;
  isActive: boolean;
}


export interface Notification {
  id?: number;
  userId?: number; // If null, system-wide
  title: string;
  message: string;
  type: 'info' | 'warning' | 'critical';
  link?: string;
  isRead: boolean;
  createdAt: string;
}

export interface AppConfig {
  id?: number;
  key: string; // 'notice_types', 'notice_statuses', 'user_roles', 'perm:<role>', 'api_config'
  value: any; // Changed from string[] to any to support objects (like API config)
}

export interface Taxpayer {
  id?: number;
  gstin: string;
  tradeName: string;
  legalName: string;
  mobile: string;
  email: string;
  registeredAddress: string;
  stateCode: string;
  // Jurisdictional Details
  stateCircle?: string; // e.g. Pune Zone 1
  centralRange?: string; // e.g. Range 5 Division 2
  status?: string; // e.g. Active, Dormant
  lastReviewedDate?: string; // Date string for Status Tracker SLA
  incharge?: string; // Colleague or client contact managing this taxpayer
  updatedAt?: string; // ISO timestamp for delta LAN sync
}

export interface NoticeReference {
  refNo: string;
  date: string;
  type: string;
}

export interface Notice {
  id?: number;
  gstin: string; // Foreign key to Taxpayer
  arn?: string; // Application Reference Number (Parent grouping)
  noticeNumber: string; // Specific Reference Number (DIN/Notice No)
  noticeType: string; // Configurable Dropdown (e.g., SCN, ASMT-10)
  caseType?: string; // NEW: Track/Category (e.g., Assessment, Demand, Rectification)
  section: string; // e.g., ASMT-10, DRC-01
  period: string; // FY 2022-23
  dateOfIssue: string; // ISO Date
  dueDate: string; // ISO Date
  extendedDueDate?: string;
  receivedDate: string;
  issuingAuthority: string; // Officer Name/Designation (Moved from Taxpayer)
  demandAmount: number; // Total cache
  riskLevel: RiskLevel;
  status: string; // Now a string to support configurable statuses
  description?: string;
  assignedTo?: string; // Team member name (username)
  tags?: string[];
  isOverdue?: boolean; // Computed
  lastCheckedDate?: string; // ISO Date - Last time the professional reviewed this case
  linkedCaseId?: string; // NEW: To link ASMT->DRC or Appeal chains manually
  budgetedHours?: number; // NEW: Time Planning
  additionalReferences?: NoticeReference[]; // NEW: For multiple reference numbers
  isNonBillable?: boolean; // NEW: Flag to exclude from billing queue
  amountWaived?: number; // NEW: Amount of demand successfully waived or deleted
  updatedAt?: string; // ISO timestamp — stamped on every create/update for delta LAN sync
  relatedNoticeIds?: number[]; // NEW: Many-to-many case linking

  // Legacy fields (kept for migration safety, but UI will use hearings table)
  hearingDate?: string;
  hearingTime?: string;
  hearingVenue?: string;
  hearingOutcome?: string;
}

export interface Hearing {
  id?: number;
  noticeId: number;
  date: string;
  time: string;
  venue: string;
  type: 'Personal Hearing' | 'Virtual Hearing' | 'Adjournment' | 'Final Hearing';
  attendees?: string; // Who attended (Staff/Client)
  officerName?: string; // Officer conducting the hearing
  status: HearingStatus;
  minutes?: string; // Outcome/Notes
}

export interface NoticeReply {
  id?: number;
  noticeId: number;
  filingDate: string;
  acknowledgementNumber: string; // ARN or Reference No
  notes?: string;
  createdBy: string;
}

export interface TaxHeadValues {
  tax: number;
  interest: number;
  penalty: number;
  lateFee: number;
  others: number;
}

export interface NoticeDefect {
  id?: number;
  noticeId: number;
  defectType: string; // e.g., 'ITC Mismatch', 'GSTR-3B vs 2A'
  section?: string; // Specific section for this defect
  description?: string;

  // Detailed Breakdown
  igst: TaxHeadValues;
  cgst: TaxHeadValues;
  sgst: TaxHeadValues;
  cess: TaxHeadValues;

  // Computed Totals (kept for backward compatibility and quick querying)
  taxDemand: number;
  interestDemand: number;
  penaltyDemand: number;

  // Waiver Status
  status?: 'Open' | 'Waived';
  waiverDate?: string;
  waiverReason?: string;
  interestStartDate?: string; // ISO Date for interest calculation start
}

export type MajorTaxHead = 'IGST' | 'CGST' | 'SGST' | 'Cess';
export type MinorTaxHead = 'Tax' | 'Interest' | 'Penalty' | 'Late Fee' | 'Others' | 'Deposit';

export interface PaymentLog {
  id?: number;
  noticeId: number;
  defectId?: number; // Optional link to specific defect

  // New granular structure
  majorHead: MajorTaxHead;
  minorHead: MinorTaxHead;

  amount: number;
  challanNumber: string; // CIN/ARN
  paymentReferenceNumber?: string; // NEFT UTR, Cheque No
  cin?: string;
  paymentDate: string;
  bankName: string;
  notes?: string;
  updatedAt?: string; // ISO timestamp for delta LAN sync
}

export interface AuditLog {
  id?: number;
  entityType: 'Notice' | 'Payment' | 'Taxpayer' | 'System' | 'Auth' | 'Defect' | 'Reconciliation' | 'Document' | 'Hearing' | 'Return' | 'TimeSheet' | 'Invoice' | 'Reply' | 'ChangeRequest';
  entityId: number | string;
  action: 'Create' | 'Update' | 'Delete' | 'StatusChange' | 'Login' | 'Approve' | 'Reject';
  timestamp: string;
  user: string;
  details: string; // JSON string of changes
}

export interface ChangeRequest {
  id?: number;
  entityType: 'Notice' | 'Defect' | 'Taxpayer'; // Limited scope for now
  entityId?: number; // If updating existing
  action: 'Create' | 'Update';
  payload: any; // The proposed data
  requestedBy: string;
  timestamp: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  summary: string; // Short desc for list view
}

export interface TeamTimeSheet {
  id?: number;
  noticeId: number;
  defectId?: number;
  teamMember: string;
  hoursSpent: number;
  date: string;
  description: string;
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
}

export interface DocumentMeta {
  id?: number;
  noticeId: number;
  fileName: string;
  fileType: string;
  category: 'Notice Scan' | 'Evidence' | 'Reconciliation' | 'Ledger' | 'Other';
  uploadDate: string;
  size?: number; // File size in bytes
  fileSize?: number; // Alternative field name for compatibility
  fileData?: Blob | string; // Storing the file content for offline access (Blob or base64 string)
  ocrText?: string; // Extracted text for searchability
  uploadedBy?: string; // User who uploaded
  description?: string; // Optional description
}

// Reconciliation Worksheet Types
export interface ReconciliationRow {
  period: string; // "April", "May", "Q1", etc.
  sourceA: number; // e.g., GSTR-1 Value
  sourceB: number; // e.g., Books Value
  diff: number; // Computed or manual override
  remarks: string;
  // Updated status to include Pending to match usage
  status?: 'Matched' | 'Mismatch' | 'Explained' | 'Pending'; // New Tracking
  isLocked?: boolean; // Prevent accidental edits
}

export interface ReconciliationRecord {
  id?: number;
  gstin: string;
  noticeId?: number; // Link to specific notice if applicable
  type: 'Turnover (GSTR-1 vs Books)' | 'Tax Liability (GSTR-3B vs Books)' | 'ITC (GSTR-2B vs Books)' | 'E-Way Bill vs GSTR-1' | 'Custom';
  financialYear: string;
  rows: ReconciliationRow[];
  updatedAt: string;
  lastModifiedBy: string;
}

// Returns & Analysis
export type GSTReturnType = 'GSTR-1' | 'GSTR-3B' | 'GSTR-9' | 'GSTR-2A' | 'GSTR-2B';

export interface ReturnRecord {
  id?: number;
  gstin: string;
  returnType: GSTReturnType;
  period: string; // MM-YYYY
  financialYear: string;
  filingDate: string;
  arn?: string;

  // Summary Values
  taxableValue: number;
  taxLiability: number; // For GSTR-1/3B
  itcAvailable: number; // For GSTR-2B/3B
  cashPaid: number;

  status: 'Filed' | 'Not Filed' | 'Submitted';
  sourceFile?: string; // Filename if imported
}

// BILLING & INVOICING
export enum InvoiceStatus {
  DRAFT = 'Draft',
  PENDING = 'Pending',
  SENT = 'Sent',
  PAID = 'Paid',
  CANCELLED = 'Cancelled'
}

export interface InvoiceItem {
  description: string;
  amount: number;
  hsnCode?: string;
  noticeId?: number; // Link specific line item to a notice work
  arn?: string; // Link to Case ID
}

export interface Invoice {
  id?: number;
  invoiceNumber: string;
  date: string;
  dueDate: string;
  paymentDate?: string; // New field for tracking
  gstin: string; // Linked Taxpayer
  taxpayerName: string; // Snapshot in case trade name changes
  status: InvoiceStatus;
  items: InvoiceItem[];
  subTotal: number;
  taxAmount: number; // 18%
  totalAmount: number;
  notes?: string;
  createdBy: string;
}

// ============================================
// ENHANCED REFERENCE LIBRARY - Phase 3
// ============================================

// Acts (e.g., CGST Act, IGST Act, GST Compensation Cess Act)
export interface Act {
  id?: number;
  name: string; // "CGST Act, 2017"
  shortName: string; // "CGST Act"
  description: string;
  effectiveDate: string; // ISO Date
  tags: string[];
  createdAt: string;
  updatedBy?: string;
}

// Sections within Acts
export interface ContentBlock {
  type: 'text' | 'sub-section' | 'clause' | 'sub-clause' | 'proviso' | 'exception' | 'explanation';
  content: string;
}

export interface ActSection {
  id?: number;
  actId: number; // Foreign key to Act
  sectionNumber: string; // "Section 16"
  title: string; // "Eligibility and conditions for taking input tax credit"
  content: string; // Full text as fallback
  contentBlocks?: ContentBlock[]; // New structured content
  subSections?: string[]; // Deprecated, keep for migration
  provisos?: string[]; // Deprecated
  explanations?: string[]; // Deprecated
  tags: string[];
  createdAt: string;
  updatedBy?: string;
}

// Rules (e.g., CGST Rules, 2017)
export interface Rule {
  id?: number;
  actId?: number; // Optional link to parent Act
  name: string; // "CGST Rules, 2017"
  ruleNumber: string; // "Rule 86A"
  title: string; // "Conditions and restrictions for availment of input tax credit"
  content: string; // Full text or summary
  relatedSections?: number[]; // Link to ActSection IDs
  tags: string[];
  createdAt: string;
  updatedBy?: string;
}

// Notifications (Government Notifications)
export interface GSTNotification {
  id?: number;
  notificationNumber: string; // "Notification No. 02/2024-Central Tax"
  date: string; // ISO Date
  title: string;
  summary: string;
  content: string; // Full text
  category: string; // "Rate", "Exemption", "Procedure", "Amendment"
  relatedSections?: number[]; // Link to ActSection IDs
  relatedRules?: number[]; // Link to Rule IDs
  tags: string[];
  createdAt: string;
  updatedBy?: string;
}

// Circulars (CBIC Circulars)
export interface Circular {
  id?: number;
  circularNumber: string; // "Circular No. 183/15/2022-GST"
  date: string; // ISO Date
  title: string;
  summary: string;
  content: string; // Full text
  category: string; // "Clarification", "Procedure", "Compliance"
  relatedSections?: number[]; // Link to ActSection IDs
  relatedRules?: number[]; // Link to Rule IDs
  tags: string[];
  createdAt: string;
  updatedBy?: string;
}

// Case Laws (Court Judgments)
export interface CaseLaw {
  id?: number;
  caseTitle: string; // "Union of India vs. ABC Ltd."
  courtName: string; // "Supreme Court", "High Court - Delhi", "CESTAT - Mumbai"
  caseNumber: string; // "Civil Appeal No. 1234/2023"
  citation?: string; // e.g. "2022 SCC OnLine SC 123"
  judgmentDate: string; // ISO Date
  summary: string; // Brief summary of the case
  keyPoints: string[]; // Important takeaways
  fullText?: string; // Optional full judgment text
  relatedSections?: number[]; // Link to ActSection IDs
  relatedRules?: number[]; // Link to Rule IDs
  tags: string[];
  createdAt: string;
  updatedBy?: string;
}

// Notice Reference Tags (Link notices to legal references)
export interface NoticeReferenceTag {
  id?: number;
  noticeId: number; // Foreign key to Notice
  defectId?: number; // Optional: Link to specific defect
  referenceType: 'act' | 'section' | 'rule' | 'notification' | 'circular' | 'caselaw';
  referenceId: number; // ID of the referenced item
  notes?: string; // Optional notes about why this reference is relevant
  createdAt: string;
  createdBy: string;
}

export interface EmailTemplate {
  id?: number;
  name: string; // e.g., "Client Update", "Hearing Notice"
  subject: string; // e.g., "Update regarding Notice {noticeNumber}"
  body: string; // e.g., "Dear {taxpayerName}, ..."
  isDefault?: boolean;
}

export interface ClientDiscussion {
  id?: number;
  noticeId: number;
  timestamp: string; // ISO Date of the discussion/log creation
  type: 'Call' | 'Email' | 'WhatsApp' | 'Meeting';
  summary: string;
  nextSteps?: string; // Action items / What happens next
  clientPending: boolean; // "Waiting on Client" flag
  reminderDate?: string; // ISO Date for follow-up reminder
  attachments?: { fileName: string; fileType: string; size: number; fileData: Blob }[];
  createdBy: string;
}
