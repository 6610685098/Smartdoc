import { IsArray, IsEnum, IsInt, IsObject, IsOptional, IsString, MaxLength, Min, ValidateIf } from 'class-validator';
import type { AstBlock, DocumentStatus, DocumentVariables, UpdateDocumentRequest } from '@smartdoc/types';

type ActiveDocumentStatus = Exclude<DocumentStatus, 'TRASH'>;
const DOCUMENT_STATUSES: ActiveDocumentStatus[] = ['DRAFT', 'FINAL', 'ARCHIVED'];

export class UpdateDocumentDto implements UpdateDocumentRequest {
  @IsOptional()
  @IsString({ message: 'ชื่อเอกสารต้องเป็นข้อความ' })
  @MaxLength(500, { message: 'ชื่อเอกสารต้องไม่เกิน 500 ตัวอักษร' })
  title?: string;

  @ValidateIf((_dto, value) => value !== undefined)
  @IsInt()
  @Min(0)
  expectedRevision?: number;

  @ValidateIf((_dto, value) => value !== undefined)
  @IsEnum(DOCUMENT_STATUSES, {
    message: 'สถานะเอกสารต้องเป็น DRAFT, FINAL หรือ ARCHIVED',
  })
  status?: ActiveDocumentStatus;

  @IsOptional()
  @IsArray({ message: 'เนื้อหาเอกสาร (content) ต้องเป็น Array ของ AST Blocks' })
  content?: AstBlock[];

  @IsOptional()
  @IsObject({ message: 'ตัวแปรเอกสาร (variables) ต้องเป็น Object ตามแบบแผน' })
  variables?: DocumentVariables;
}
