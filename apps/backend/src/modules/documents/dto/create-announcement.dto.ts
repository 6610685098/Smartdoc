import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import type { CreateAnnouncementRequest } from '@smartdoc/types';

// eslint-disable-next-line no-control-regex -- XML 1.0 rejects these characters.
const docxText = /^[^\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]*$/u;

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
