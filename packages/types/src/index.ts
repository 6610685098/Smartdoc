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
  values: Record<string, string | number | boolean | null>;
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
  status?: DocumentStatus;
  content?: AstBlock[];
  variables?: DocumentVariables;
}

export interface DocumentListQuery {
  status?: DocumentStatus;
  search?: string;
}

