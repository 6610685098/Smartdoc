import { createFixedMeasurer, layoutSemanticDocument } from '@docx-editor.dev/core/layout';
import { readOoxmlPart } from '@docx-editor.dev/core/store';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { renderLegacyDocx } from './working-docx.js';

async function layoutExportedText(text: string) {
  const bytes = await renderLegacyDocx([{ id: 'p1', type: 'paragraph', content: text }]);
  const xml = strFromU8(unzipSync(bytes)['word/document.xml']);
  const parsed = readOoxmlPart(xml, { name: '/word/document.xml', contentType: 'application/xml' });
  if (!parsed.ok) throw new Error(parsed.reason);
  const layout = layoutSemanticDocument(parsed.part, 0, { measurer: createFixedMeasurer(6, 14) });
  const paragraph = layout.pages[0].fragments[0];
  if (paragraph.kind !== 'paragraph') throw new Error('Expected a paragraph');
  return { xml, lines: paragraph.lines.map((line) => line.spans.map((span) => span.text).join('')) };
}

describe('Thai wrapping in DOCX layout', () => {
  it('fills the remaining space with an oversized Thai word without writing hard breaks', async () => {
    const text = `ภาคเหตุ  ${'ก'.repeat(160)}`;
    const { xml, lines } = await layoutExportedText(text);
    expect(lines[0]).toMatch(/^ภาคเหตุ  ก+/);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe(text);
    expect(xml).not.toContain('<w:br');
  });

  it('moves a word that fits on a full line as a unit', async () => {
    const prefix = `${'abc '.repeat(15)}ภาคเหตุ `;
    const word = 'ทดสอบการจัดทำเอกสารราชการ';
    const { lines } = await layoutExportedText(prefix + word);
    expect(lines).toEqual([prefix, word]);
  });
});
