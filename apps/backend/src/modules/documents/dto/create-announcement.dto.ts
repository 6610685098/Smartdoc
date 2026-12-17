import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import type { CreateAnnouncementRequest } from '@smartdoc/types';

// Match a single line of XML text without characters normalized by the DOCX parser.
// The Unicode flag keeps valid supplementary characters outside the surrogate range.
// eslint-disable-next-line no-control-regex -- Control characters are intentionally rejected.
const docxText = /^[^\u0000-\u001F\u0085\u2028\u2029\uD800-\uDFFF\uFFFD-\uFFFF]*$/u;

export class CreateAnnouncementDto implements CreateAnnouncementRequest {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'กรุณากรอกหน่วยงานผู้ออกประกาศ' })
  @IsNotEmpty({ message: 'กรุณากรอกหน่วยงานผู้ออกประกาศ' })
  @Matches(docxText, { message: 'หน่วยงานผู้ออกประกาศมีอักขระที่ไม่รองรับ' })
  @MaxLength(500, { message: 'หน่วยงานผู้ออกประกาศต้องไม่เกิน 500 ตัวอักษร' })
  agency!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'กรุณากรอกเรื่อง' })
  @IsNotEmpty({ message: 'กรุณากรอกเรื่อง' })
  @Matches(docxText, { message: 'เรื่องมีอักขระที่ไม่รองรับ' })
  @MaxLength(500, { message: 'เรื่องต้องไม่เกิน 500 ตัวอักษร' })
  subject!: string;
}
