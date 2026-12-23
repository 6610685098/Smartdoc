import { createFixedMeasurer, layoutSemanticDocument } from '@docx-editor.dev/core/layout';
import { readOoxmlPart } from '@docx-editor.dev/core/store';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { renderLegacyDocx } from './working-docx.js';

function layoutParagraph(xml: string) {
  const parsed = readOoxmlPart(xml, { name: '/word/document.xml', contentType: 'application/xml' });
  if (!parsed.ok) throw new Error(parsed.reason);
  const layout = layoutSemanticDocument(parsed.part, 0, { measurer: createFixedMeasurer(6, 14) });
  const paragraph = layout.pages[0].fragments[0];
  if (paragraph.kind !== 'paragraph') throw new Error('Expected a paragraph');
  return { paragraph, contentBox: layout.pages[0].contentBox };
}

function layoutLines(xml: string) {
  const { paragraph } = layoutParagraph(xml);
  return paragraph.lines.map((line) => line.spans.map((span) => span.text).join(''));
}

async function exportTextXml(text: string) {
  const bytes = await renderLegacyDocx([{ id: 'p1', type: 'paragraph', content: text }]);
  return strFromU8(unzipSync(bytes)['word/document.xml']);
}

describe('Thai wrapping in DOCX layout', () => {
  it('fills the remaining space with an oversized Thai word without writing hard breaks', async () => {
    const text = `ภาคเหตุ  ${'ก'.repeat(160)}`;
    const xml = await exportTextXml(text);
    const lines = layoutLines(xml);
    expect(lines[0]).toMatch(/^ภาคเหตุ  ก+/);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe(text);
    expect(xml).not.toContain('<w:br');
  });

  it('fits whole Thai words before wrapping continuous Thai text', async () => {
    const prefix = `${'abc '.repeat(15)}ภาคเหตุ `;
    const text = prefix + 'ทดสอบการจัดทำเอกสารราชการ';
    const xml = await exportTextXml(text);

    expect(layoutLines(xml)).toEqual([prefix + 'ทดสอบการจัดทำ', 'เอกสารราชการ']);
    expect(xml).not.toMatch(/<w:br\b|\u200b/);
  });

  it('uses Thai word boundaries across formatting runs', async () => {
    const prefix = `${'abc '.repeat(15)}ภาคเหตุ `;
    const first = prefix + 'ทดสอบการจัดทำ';
    const last = 'เอกสารราชการ';
    const xml = await exportTextXml(first + last);

    for (const splitAt of [first.length, first.length + 2]) {
      const text = first + last;
      const splitXml = xml.replace(
        text,
        `${text.slice(0, splitAt)}</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>${text.slice(splitAt)}`,
      );
      expect(splitXml).not.toBe(xml);
      expect(layoutLines(splitXml)).toEqual([first, last]);
    }
  });

  it('fills both edges for Thai Distributed without stretching the final line', async () => {
    const text = 'กิจกรรมส่งเสริมสุขภาพและคุณภาพชีวิต'.repeat(3);
    const xml = (await exportTextXml(text)).replace(
      /(<w:p\b[^>]*>)(<w:pPr>)?/,
      (_, paragraph: string, properties?: string) =>
        paragraph + (properties ?? '<w:pPr>') + '<w:jc w:val="thaiDistribute"/>' + (properties ? '' : '</w:pPr>'),
    );
    const { paragraph, contentBox } = layoutParagraph(xml);
    const lineEdges = paragraph.lines.map((line) =>
      Math.max(...line.spans.map((span) => span.box.x + span.box.width)),
    );

    expect(lineEdges.length).toBeGreaterThan(1);
    expect(lineEdges[0]).toBeCloseTo(contentBox.width, 1);
    expect(lineEdges.at(-1)).toBeLessThan(contentBox.width - 1);
    expect(layoutLines(xml).join('')).toBe(text);
  });
});
