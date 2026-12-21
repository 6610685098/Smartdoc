// ====================================================
// ENUMS (Matching Prisma Schema & Domain Specs)
// ====================================================

export type UserRole = 'SYSTEM_ADMIN' | 'USER';

export type DocumentStatus = 'DRAFT' | 'FINAL' | 'ARCHIVED' | 'TRASH';

export type SharePermission = 'VIEWER' | 'COMMENTER' | 'EDITOR';

export type MessageRole = 'USER' | 'ASSISTANT' | 'SYSTEM';

export type AiActionType =
  | 'GENERAL_CHAT'
  | 'INITIAL_GENERATION'
  | 'INLINE_EXPAND'
  | 'INLINE_SHORTEN'
  | 'INLINE_REWRITE'
  | 'FORMAL_GOVERNMENT_POLISH'
  | 'GRAMMAR_CHECK';

export type AiExecutionStatus = 'SUCCESS' | 'FAILED' | 'PENDING';

export type SuggestionStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

// ====================================================
// AST BLOCK SPECIFICATIONS (docx-editor.dev & Gemini)
// ====================================================

export type BlockType =
  | 'heading'
  | 'paragraph'
  | 'table'
  | 'image'
  | 'list_item'
  | 'signature'
  | 'divider';

export interface BlockAttributes {
  level?: number;
  align?: 'left' | 'center' | 'right' | 'justify';
  fontFamily?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  indent?: number;
  rows?: number;
  cols?: number;
  borders?: boolean;
  [key: string]: unknown;
}

export interface TableCell {
  id: string;
  content: string;
  attributes?: BlockAttributes;
}

export interface AstBlock {
  id: string; // Persistent client-generated UUID / nanoid
  type: BlockType;
  content: string | TableCell[][];
  attributes?: BlockAttributes;
}

// ====================================================
// DYNAMIC FORM VARIABLES (Snapshot Pattern)
// ====================================================

export type VariableDataType =
  | 'STRING'
  | 'TEXT'
  | 'NUMBER'
  | 'DATE'
  | 'DATETIME'
  | 'BOOLEAN'
  | 'SELECT';

export interface VariableDefinition {
  key: string;
  label: string;
  type: VariableDataType;
  required: boolean;
  defaultValue?: string | number | boolean;
  placeholder?: string;
  options?: string[]; // For SELECT type
}

export interface DocumentVariables {
  definitions: VariableDefinition[];
  values: Record<string, string | number | boolean | AnnouncementDateValue | null>;
}

// ====================================================
// AUTHENTICATION & USER CONTRACTS (FR-ACC-01)
// ====================================================

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  avatarUrl?: string | null;
  createdAt: string;
}

export interface RegisterDto {
  email: string;
  password: string;
  fullName: string;
}

export interface LoginDto {
  email: string;
  password: string;
}

export interface AuthResponse {
  message: string;
  user: AuthUser;
}

export interface CurrentUserResponse {
  user: AuthUser;
}

export interface LogoutResponse {
  message: string;
}

// ====================================================
// DOCUMENT & ACCESS CONTRACTS (FR-ACC-01)
// ====================================================

export interface DocumentTypeDto {
  id: string;
  code: string;
  nameTh: string;
  nameEn?: string | null;
  description?: string | null;
  icon?: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface TemplateSummaryDto {
  id: string;
  title: string;
  description?: string | null;
  thumbnailUrl?: string | null;
}

export type AnnouncementDateValue = {
  /** Gregorian year. A null day represents a month and year with a handwritten day slot. */
  year: number;
  month: number;
  day: number | null;
};

export interface CreateAnnouncementRequest {
  agency: string;
  subject: string;
  body?: string;
  date?: AnnouncementDateValue;
  signerName?: string;
  position?: string;
}

export type DraftAnnouncementRequest = Pick<CreateAnnouncementRequest, 'agency' | 'subject' | 'body'>;

export interface AnnouncementTemplateDto extends TemplateSummaryDto {
  draftingAvailable?: boolean;
  documentType: Pick<DocumentTypeDto, 'code' | 'nameTh'>;
  variableDefinitions: VariableDefinition[];
}

export interface DocumentDto {
  id: string;
  userId: string;
  documentTypeId: string;
  templateId?: string | null;
  title: string;
  status: DocumentStatus;
  content: AstBlock[];
  variables: DocumentVariables;
  currentVersionNumber: number;
  editorRevision: number;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  documentType?: DocumentTypeDto;
  template?: TemplateSummaryDto | null;
}

export interface CreateDocumentRequest {
  documentTypeId: string;
  templateId?: string;
  title?: string;
  content?: AstBlock[];
  variables?: DocumentVariables;
}

export interface UpdateDocumentRequest {
  title?: string;
  status?: Exclude<DocumentStatus, 'TRASH'>;
  content?: AstBlock[];
  variables?: DocumentVariables;
}

export interface DocumentListQuery {
  status?: DocumentStatus;
  search?: string;
}

// Font files shared by the browser editor and PDF converter.
const sarabunPsk = 'TH Sarabun PSK';
const sarabunFamilies = {
  'TH SarabunIT๙': 'th-sarabun-it9',
  [sarabunPsk]: 'th-sarabun-psk',
  'TH Sarabun New': 'th-sarabun-new',
};
const sarabunVariants = [
  { file: 'regular.ttf', weight: 400, style: 'normal' },
  { file: 'bold.ttf', weight: 700, style: 'normal' },
  { file: 'italic.ttf', weight: 400, style: 'italic' },
  { file: 'bold-italic.ttf', weight: 700, style: 'italic' },
] as const;

export const sarabunFontFiles = Object.entries(sarabunFamilies).flatMap(([family, folder]) =>
  sarabunVariants.map(({ file, weight, style }) => ({ family, weight, style, path: `${folder}/${file}` })),
);

// Some Word files use the unspaced name from the original PSK font.
export const sarabunFontSubstitutions = sarabunVariants.map(({ weight, style }) => ({
  from: { family: 'TH SarabunPSK', weight, style },
  to: { family: sarabunPsk, weight, style },
}));
