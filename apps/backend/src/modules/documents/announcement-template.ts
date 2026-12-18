import type { VariableDefinition } from '@smartdoc/types';

export const ANNOUNCEMENT_CODE = 'ANNOUNCEMENT';
export const ANNOUNCEMENT_TEMPLATE_ID = '57649711-78d5-4cf8-a96b-f344a80077fd';
export const announcementVariables = [
  { key: 'agency', label: 'ประกาศ', type: 'STRING', required: true },
  { key: 'subject', label: 'เรื่อง', type: 'STRING', required: true },
  { key: 'body', label: 'ข้อความ', type: 'STRING', required: false },
  { key: 'date', label: 'วันที่', type: 'DATE', required: false },
  { key: 'signerName', label: 'ชื่อจริง', type: 'STRING', required: false },
  { key: 'position', label: 'ตำแหน่ง', type: 'STRING', required: false },
] satisfies VariableDefinition[];

export function matchesAnnouncementVariables(definitions: unknown): boolean {
  return Array.isArray(definitions)
    && definitions.length === announcementVariables.length
    && announcementVariables.every((expected) => definitions.some((definition) =>
      definition?.key === expected.key
      && definition.type === expected.type
      && definition.required === expected.required
      && typeof definition.label === 'string'
      && definition.label.trim().length > 0,
    ));
}
