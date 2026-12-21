import { Transform, Type } from 'class-transformer';
import {
  IsInt, IsNotEmpty, IsObject, IsString, Matches, Max, MaxLength, Min,
  ValidateBy, ValidateIf, ValidateNested,
} from 'class-validator';
import type { AnnouncementDateValue, CreateAnnouncementRequest } from '@smartdoc/types';

// Match a single line of XML text without characters normalized by the DOCX parser.
// The Unicode flag keeps valid supplementary characters outside the surrogate range.
// eslint-disable-next-line no-control-regex -- Control characters are intentionally rejected.
const docxText = /^[^\u0000-\u001F\u0085\u2028\u2029\uD800-\uDFFF\uFFFD-\uFFFF]*$/u;

// Allow CR, LF and tabs so pasted multiline text can be represented in Word.
// eslint-disable-next-line no-control-regex -- Unsupported XML characters are intentionally rejected.
export const docxBodyText = /^[^\u0000-\u0008\u000B\u000C\u000E-\u001F\u0085\u2028\u2029\uD800-\uDFFF\uFFFD-\uFFFF]*$/u;

class AnnouncementDateDto implements AnnouncementDateValue {
  @IsInt()
  @Min(1)
  @Max(9999)
  year!: number;

  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @ValidateBy({
    name: 'validAnnouncementDay',
    validator: {
      validate(day: unknown, args) {
        if (day === null) return true;
        if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 31) return false;
        if (!args) return false;
        const { year, month } = args.object as AnnouncementDateDto;
        const date = new Date(0);
        date.setUTCFullYear(year, month - 1, day);
        return date.getUTCDate() === day && date.getUTCMonth() === month - 1;
      },
      defaultMessage: () => 'กรุณาระบุวันที่ให้ถูกต้อง',
    },
  })
  day!: number | null;
}

export class DraftAnnouncementDto implements Pick<CreateAnnouncementRequest, 'agency' | 'subject' | 'body'> {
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

  @ValidateIf((_: CreateAnnouncementDto, value: unknown) => value !== undefined)
  @IsString({ message: 'กรุณากรอกข้อความเป็นตัวอักษร' })
  @Matches(docxBodyText, { message: 'ข้อความมีอักขระที่ไม่รองรับ' })
  body?: string;
}

export class CreateAnnouncementDto extends DraftAnnouncementDto implements CreateAnnouncementRequest {
  @ValidateIf((_object, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => AnnouncementDateDto)
  date?: AnnouncementDateDto;

  @ValidateIf((_object, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'กรุณากรอกชื่อจริงเป็นข้อความ' })
  @Matches(docxText, { message: 'ชื่อจริงมีอักขระที่ไม่รองรับ' })
  @MaxLength(500, { message: 'ชื่อจริงต้องไม่เกิน 500 ตัวอักษร' })
  signerName?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'กรุณากรอกตำแหน่งเป็นข้อความ' })
  @Matches(docxText, { message: 'ตำแหน่งมีอักขระที่ไม่รองรับ' })
  @MaxLength(500, { message: 'ตำแหน่งต้องไม่เกิน 500 ตัวอักษร' })
  position?: string;
}
