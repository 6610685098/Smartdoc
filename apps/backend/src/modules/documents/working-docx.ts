import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { CreateAnnouncementRequest } from '@smartdoc/types';
import { DOMParser, XMLSerializer, type Element } from '@xmldom/xmldom';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  type IParagraphOptions,
} from 'docx';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { AstBlock } from '@smartdoc/types';

const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const word14 = 'http://schemas.microsoft.com/office/word/2010/wordml';
const bodyPath = 'word/document.xml';
export const WORKING_DOCX_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const MAX_WORKING_DOCX_BYTES = 20 * 1024 * 1024;
export const announcementParagraphBreak = /\r\n|\r|\n/;

export class AnnouncementDocxTooLargeError extends Error {}

function readBody(bytes: Uint8Array) {
  const parts = unzipSync(bytes, {
    filter: ({ name, originalSize }) =>
      name === bodyPath && originalSize <= MAX_WORKING_DOCX_BYTES,
  });
  if (!parts[bodyPath]) throw new Error('Missing or oversized DOCX body');
  const xml = strFromU8(parts[bodyPath]);
  if (/<!DOCTYPE/i.test(xml)) throw new Error('Invalid DOCX XML');
  const parsed = new DOMParser({
    onError: () => {
      throw new Error('Invalid DOCX XML');
    },
  }).parseFromString(xml, 'application/xml');
  const body = parsed.getElementsByTagNameNS(word, 'body').item(0);
  if (!body) throw new Error('Missing DOCX body');
  return { parsed, body };
}

function children(element: Element, name?: string): Element[] {
  return Array.from(element.childNodes).filter(
    (child): child is Element =>
      child.nodeType === 1 &&
      (!name || (child.namespaceURI === word && child.localName === name)),
  );
}

const thaiMonth = new Intl.DateTimeFormat('th-TH', { month: 'long', timeZone: 'UTC' });
const handwrittenDaySpace = '\u00a0'.repeat(8);

export async function renderAnnouncementDocx({ agency, subject, body, date, signerName, position }: CreateAnnouncementRequest) {
  const bytes = await readFile(new URL('./announcement.docx', import.meta.url));
  const { parsed, body: wordBody } = readBody(bytes);
  const paragraphs = new Map(
    children(wordBody, 'p').map((paragraph) => [paragraph.getAttributeNS(word14, 'paraId'), paragraph]),
  );
  // Word paragraph IDs identify the slots in the supplied Announcement asset.
  function paragraph(id: string) {
    const element = paragraphs.get(id);
    if (!element) throw new Error(`Missing Announcement DOCX paragraph ${id}`);
    return element;
  }
  function replacePlaceholder(id: string, marker: string, value: string) {
    const text = Array.from(paragraph(id).getElementsByTagNameNS(word, 't'))
      .find((node) => node.textContent?.includes(marker));
    if (!text) throw new Error(`Missing Announcement DOCX placeholder in ${id}`);
    text.textContent = value;
  }

  replacePlaceholder('1FCE9990', '…', agency);
  replacePlaceholder('53E5DE23', '…', subject);

  if (body?.trim()) {
    const slots = ['56F97B82', '3C03FF32', '0061FA42'].map(paragraph);
    const [firstSlot, continuationSlot] = slots;

    let nextIndex = 0;
    for (const [index, text] of body.split(announcementParagraphBreak).entries()) {
      const editable = (index === 0 ? firstSlot : continuationSlot).cloneNode(true) as Element;
      const runs = children(editable, 'r');
      const run = runs[runs.length - 1];
      if (index === 0) editable.removeChild(runs[0]);
      let id: string;
      do {
        id = legacyParaId(nextIndex++);
      } while (paragraphs.has(id));
      editable.setAttributeNS(word14, 'w14:paraId', id);
      const textNode = children(run, 't')[0];
      run.removeChild(textNode);
      text.split('\t').forEach((segment, index) => {
        if (index) run.appendChild(parsed.createElementNS(word, 'w:tab'));
        const node = textNode.cloneNode(false) as Element;
        node.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
        node.textContent = segment;
        run.appendChild(node);
      });
      wordBody.insertBefore(editable, firstSlot);
    }
    for (const slot of slots) wordBody.removeChild(slot);
  }

  if (date) {
    const monthAndYear = `${thaiMonth.format(Date.UTC(2000, date.month - 1, 1))} ${date.year + 543}`;
    const day = date.day === null ? handwrittenDaySpace : ` ${date.day} `;
    replacePlaceholder('49CA6854', '…', day + monthAndYear);
  }
  if (signerName) replacePlaceholder('14CF1F26', '…', signerName);
  if (position) replacePlaceholder('68EA9E9D', '(ตำแหน่ง)', ` ${position}`);

  const xmlBytes = strToU8(new XMLSerializer().serializeToString(parsed));
  if (xmlBytes.byteLength > MAX_WORKING_DOCX_BYTES) {
    throw new AnnouncementDocxTooLargeError('Generated Announcement DOCX body exceeds the size limit');
  }
  const parts = unzipSync(bytes);
  parts[bodyPath] = xmlBytes;
  return zipSync(parts);
}

function paragraphText(element: Element): string {
  return children(element)
    .map((child) => {
      if (child.namespaceURI !== word) return '';
      switch (child.localName) {
        case 't':
          return child.textContent ?? '';
        case 'tab':
          return '\t';
        case 'br':
        case 'cr':
          return '\n';
        case 'drawing':
        case 'del':
        case 'p':
          return '';
        default:
          return paragraphText(child);
      }
    })
    .join('');
}

function legacyParaId(index: number): string {
  return (index + 1).toString(16).padStart(8, '0').toUpperCase();
}

export function projectWorkingDocx(
  bytes: Uint8Array,
  previous: AstBlock[],
  fromLegacy: boolean,
): AstBlock[] {
  const { body } = readBody(bytes);
  const oldBlocks = new Map(
    previous.flatMap((block, index) => {
      const paraId = fromLegacy
        ? legacyParaId(index)
        : block.attributes?.docxParaId;
      return typeof paraId === 'string' ? [[paraId, block] as const] : [];
    }),
  );
  const ids = new Set<string>();
  const blocks: AstBlock[] = [];

  function identity(paragraph: Element | null) {
    const paraId = paragraph?.getAttributeNS(word14, 'paraId');
    if (!paraId || !/^[\da-f]{8}$/i.test(paraId) || ids.has(paraId)) {
      throw new Error('Missing or duplicate DOCX paragraph ID');
    }
    ids.add(paraId);
    return { paraId, id: oldBlocks.get(paraId)?.id ?? randomUUID() };
  }

  for (const element of children(body)) {
    if (element.namespaceURI !== word) continue;
    if (element.localName === 'p') {
      const { id, paraId } = identity(element);
      const properties = children(element, 'pPr')[0];
      const style =
        properties &&
        children(properties, 'pStyle')[0]?.getAttributeNS(word, 'val');
      const heading = /^Heading([1-6])$/i.exec(style ?? '');
      blocks.push({
        id,
        type: heading
          ? 'heading'
          : properties && children(properties, 'numPr').length
            ? 'list_item'
            : 'paragraph',
        content: paragraphText(element),
        attributes: {
          docxParaId: paraId,
          ...(heading && { level: Number(heading[1]) }),
        },
      });
    } else if (element.localName === 'tbl') {
      const first = element.getElementsByTagNameNS(word, 'p').item(0);
      const { id, paraId } = identity(first);
      const content = children(element, 'tr').map((row) =>
        children(row, 'tc').map((cell) => {
          const paragraphs = children(cell, 'p');
          const cellParaId = paragraphs[0]?.getAttributeNS(word14, 'paraId');
          if (!cellParaId)
            throw new Error('Missing DOCX table cell paragraph ID');
          return {
            id: cellParaId,
            content: paragraphs.map(paragraphText).join('\n'),
          };
        }),
      );
      blocks.push({
        id,
        type: 'table',
        content,
        attributes: { docxParaId: paraId },
      });
    }
  }

  return blocks;
}

function legacyParagraph(block: AstBlock): Paragraph {
  if (typeof block.content !== 'string' || block.type === 'image') {
    throw new Error('Unsupported legacy AST block');
  }
  const attributes = block.attributes;
  const heading =
    block.type === 'heading' &&
    attributes?.level &&
    attributes.level >= 1 &&
    attributes.level <= 6
      ? HeadingLevel[`HEADING_${attributes.level}` as keyof typeof HeadingLevel]
      : undefined;
  const options: IParagraphOptions = {
    heading,
    alignment:
      attributes?.align === 'justify'
        ? AlignmentType.JUSTIFIED
        : attributes?.align,
    bullet: block.type === 'list_item' ? { level: 0 } : undefined,
    children: block.content.split('\n').map(
      (text, index) =>
        new TextRun({
          text,
          break: index ? 1 : undefined,
          bold: attributes?.bold,
          italics: attributes?.italic,
          underline: attributes?.underline ? {} : undefined,
          font: attributes?.fontFamily,
          size: attributes?.fontSize ? attributes.fontSize * 2 : undefined,
        }),
    ),
  };
  return new Paragraph(options);
}

export async function renderLegacyDocx(
  blocks: AstBlock[],
): Promise<Uint8Array> {
  const content = blocks.map((block) => {
    if (block.type !== 'table' || !Array.isArray(block.content))
      return legacyParagraph(block);
    return new Table({
      rows: block.content.map(
        (row) =>
          new TableRow({
            children: row.map(
              (cell) =>
                new TableCell({
                  children: [new Paragraph(cell.content)],
                }),
            ),
          }),
      ),
    });
  });
  if (!content.length) content.push(new Paragraph(''));
  const bytes = await Packer.toBuffer(
    new Document({ sections: [{ children: content }] }),
  );
  const { parsed, body } = readBody(bytes);
  const paragraphs = children(body).filter(
    (node) =>
      node.namespaceURI === word &&
      (node.localName === 'p' || node.localName === 'tbl'),
  );
  paragraphs.forEach((block, index) => {
    const anchor =
      block.localName === 'p'
        ? block
        : block.getElementsByTagNameNS(word, 'p').item(0);
    anchor?.setAttributeNS(word14, 'w14:paraId', legacyParaId(index));
  });
  const parts = unzipSync(bytes);
  parts[bodyPath] = strToU8(new XMLSerializer().serializeToString(parsed));
  return zipSync(parts);
}
