import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { renderLegacyDocx, WORKING_DOCX_TYPE } from '../src/modules/documents/working-docx.js';

const documentsPath = '/api/documents';

describe('Document ownership over HTTP', () => {
  let app: INestApplication<App> | undefined;
  let prisma: PrismaService | undefined;
  let documentTypeId: string | undefined;
  const fixtureEmails: string[] = [];

  beforeAll(async () => {
    const databaseUrl = process.env.TEST_DATABASE_URL;
    if (!databaseUrl || new URL(databaseUrl).pathname !== '/smartdoc_test') {
      throw new Error('Set TEST_DATABASE_URL to a dedicated smartdoc_test PostgreSQL database and apply the migrations.');
    }

    vi.stubEnv('DATABASE_URL', databaseUrl);
    vi.stubEnv('JWT_SECRET', randomUUID());
    const { AppModule } = await import('../src/app.module.js');
    const testingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = testingModule.createNestApplication<INestApplication<App>>();
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('api');
    await app.init();

    const database = app.get<PrismaService>(PrismaService);
    prisma = database;
    const documentType = await database.documentType.create({
      data: { code: `ownership-${randomUUID()}`, nameTh: 'เอกสารสำหรับทดสอบสิทธิ์' },
    });
    documentTypeId = documentType.id;
  });

  afterAll(async () => {
    try {
      if (prisma && documentTypeId) {
        await prisma.$transaction([
          // Deleting fixture users cascades to the documents they own.
          prisma.user.deleteMany({ where: { email: { in: fixtureEmails } } }),
          prisma.documentType.delete({ where: { id: documentTypeId } }),
        ]);
      }
    } finally {
      try {
        await app?.close();
      } finally {
        vi.unstubAllEnvs();
      }
    }
  });

  async function signIn() {
    if (!app) throw new Error('Expected the test application to be initialized');

    const email = `${randomUUID()}@smartdoc.test`;
    const password = `Test-${randomUUID()}`;
    fixtureEmails.push(email);
    const server = app.getHttpServer();
    await request(server).post('/api/auth/register')
      .send({ email, password, fullName: 'Document ownership test' }).expect(201);

    const client = request.agent(server);
    const { body } = await client.post('/api/auth/login').send({ email, password }).expect(200);
    return { client, id: body.user.id as string };
  }

  async function createDocument(client: ReturnType<typeof request.agent>, title: string) {
    const { body } = await client.post(documentsPath).send({ documentTypeId, title }).expect(201);
    return body.id as string;
  }

  it('creates a draft owned by the signed-in account and returns it in list and detail', async () => {
    const accountA = await signIn();
    const id = await createDocument(accountA.client, 'Draft for A');
    const expected = { id, userId: accountA.id, title: 'Draft for A', status: 'DRAFT' };

    const list = await accountA.client.get(documentsPath).expect(200);
    expect(list.body).toEqual([expect.objectContaining(expected)]);
    const detail = await accountA.client.get(`${documentsPath}/${id}`).expect(200);
    expect(detail.body).toMatchObject(expected);
  });

  it('creates a blank draft using the seeded general document type', async () => {
    const { client, id: userId } = await signIn();
    const { body } = await client.post(`${documentsPath}/blank`).expect(201);

    expect(body).toMatchObject({
      id: expect.any(String),
      userId,
      status: 'DRAFT',
      title: 'เอกสารไม่มีชื่อ',
      templateId: null,
      content: [],
      variables: { definitions: [], values: {} },
      documentType: { id: body.documentTypeId, code: 'GENERAL_DOCUMENT' },
    });
    const detail = await client.get(`${documentsPath}/${body.id}`).expect(200);
    expect(detail.body).toEqual(body);

    await client.post('/api/auth/logout').expect(200);
    await client.post(`${documentsPath}/blank`).expect(401);
  });

  it('requests a Gemini draft without creating a document, then saves only the confirmed text', async () => {
    const owner = await signIn();
    const route = `${documentsPath}/announcement-draft`;
    const draft = 'ขอแจ้งให้ทราบว่าหน่วยงานจะปิดปรับปรุงระบบ';
    const input = { agency: 'หน่วยงานจำลอง', subject: 'ปิดปรับปรุงระบบ', body: '- ปิดปรับปรุงระบบ' };
    const mockGemini = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected provider call'));
    const providerReply = (text: string, complete = true, splitAt = text.length) => {
      const first = { candidates: [{ content: { parts: [
        { text: 'hidden thought', thought: true },
        { text: text.slice(0, splitAt) },
      ] } }] };
      const last = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: text.slice(splitAt) }] } }],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 20 } };
      const frames = complete ? [first, last] : [first];
      const bytes = new TextEncoder().encode(frames.map((frame) => `data: ${JSON.stringify(frame)}\r\n\r\n`).join(''));
      // The one-byte chunks split both the SSE delimiters and Thai UTF-8 characters.
      return new Response(new ReadableStream({
        start(controller) {
          if (bytes.length < 1_000) {
            for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
          } else {
            controller.enqueue(bytes);
          }
          controller.close();
        },
      }), { headers: { 'Content-Type': 'text/event-stream' } });
    };

    vi.stubEnv('GEMINI_PILOT_ENABLED', 'false');
    vi.stubEnv('GEMINI_API_KEY', 'test-only-gemini-key');
    vi.stubEnv('GEMINI_MODEL', 'gemini-2.5-flash');
    try {
      const { body: disabledTemplate } = await owner.client.get(`${documentsPath}/announcement-template`).expect(200);
      expect(disabledTemplate.draftingAvailable).toBe(false);
      await owner.client.post(route).send(input).expect(503);
      vi.stubEnv('GEMINI_PILOT_ENABLED', 'true');

      await request(app!.getHttpServer()).post(route).send(input).expect(401);
      await owner.client.post(route).send({ ...input, agency: ' ' }).expect(400);
      await owner.client.post(route).send({ ...input, body: null }).expect(400);
      expect(mockGemini).not.toHaveBeenCalled();

      const { body: template } = await owner.client.get(`${documentsPath}/announcement-template`).expect(200);
      expect(template.draftingAvailable).toBe(true);
      mockGemini.mockResolvedValueOnce(providerReply(draft, true, 10));
      const generated = await owner.client.post(route).send({
        ...input, signerName: 'do not send', userId: 'do not send',
      }).expect(200);
      expect(generated.headers['content-type']).toMatch(/application\/x-ndjson/);
      expect(generated.text.trim().split('\n').map((line) => JSON.parse(line))).toEqual([
        { type: 'delta', text: draft.slice(0, 10) },
        { type: 'delta', text: draft.slice(10) },
        { type: 'done', draft },
      ]);
      const [url, options] = mockGemini.mock.calls[0]!;
      expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse');
      expect(options?.headers).toMatchObject({ 'x-goog-api-key': 'test-only-gemini-key' });
      expect(options?.signal).toBeInstanceOf(AbortSignal);
      if (typeof options?.body !== 'string') throw new Error('Expected a JSON Gemini request body');
      expect(JSON.parse(options.body)).toMatchObject({
        systemInstruction: { parts: [{ text: expect.stringContaining('ใช้เฉพาะข้อเท็จจริง') }] },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify(input) }] }],
      });

      mockGemini.mockResolvedValueOnce(providerReply(draft));
      const { body: _details, ...minimum } = input;
      await owner.client.post(route).send(minimum).expect(200);
      const minimumBody = mockGemini.mock.calls[1]?.[1]?.body;
      if (typeof minimumBody !== 'string') throw new Error('Expected a JSON Gemini request body');
      expect(JSON.parse(minimumBody).contents[0].parts[0].text)
        .toBe(JSON.stringify(minimum));

      mockGemini.mockResolvedValueOnce(providerReply('   '));
      await owner.client.post(route).send(input).expect(503);
      mockGemini.mockResolvedValueOnce(new Response('raw provider diagnostic', { status: 429 }));
      const failure = await owner.client.post(route).send(input).expect(503);
      expect(failure.body.message).toBe('AI ยังตอบกลับไม่ได้ กรุณาลองใหม่อีกครั้ง');

      mockGemini.mockResolvedValueOnce(providerReply('ก'.repeat(35_000)));
      await owner.client.post(route).send(input).expect(503);

      mockGemini.mockResolvedValueOnce(providerReply(`ก${'\n'.repeat(42_000)}ข`));
      await owner.client.post(route).send(input).expect(503);

      mockGemini.mockResolvedValueOnce(providerReply(draft, false));
      const incomplete = await owner.client.post(route).send(input).expect(200);
      expect(incomplete.text.trim().split('\n').map((line) => JSON.parse(line))).toEqual([
        { type: 'delta', text: draft },
        { type: 'error', message: 'AI ยังตอบกลับไม่ได้ กรุณาลองใหม่อีกครั้ง' },
      ]);

      const timer = new AbortController();
      const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(timer.signal);
      try {
        mockGemini.mockImplementationOnce(() => {
          timer.abort();
          return Promise.reject(new Error('Mocked Gemini call aborted'));
        });
        const timedOut = await owner.client.post(route).send(input).expect(503);
        expect(timeout).toHaveBeenCalledWith(30_000);
        expect(mockGemini.mock.calls.at(-1)?.[1]?.signal?.aborted).toBe(true);
        expect(timedOut.body.message).toBe('AI ใช้เวลาตอบนานเกินไป กรุณาลองใหม่อีกครั้ง');
      } finally {
        timeout.mockRestore();
      }

      expect((await owner.client.get(documentsPath).expect(200)).body).toEqual([]);
      expect(await prisma!.aiConversation.count({ where: { userId: owner.id } })).toBe(0);

      const confirmed = `${draft} เพื่อบำรุงรักษา`;
      const { body: created } = await owner.client.post(`${documentsPath}/templates/${template.id}`)
        .send({ ...input, body: confirmed }).expect(201);
      const { body: document } = await owner.client.get(`${documentsPath}/${created.id}`).expect(200);
      expect(document.variables.values).toEqual({ ...input, body: confirmed });
      expect(JSON.stringify(document.content)).toContain(confirmed);
      expect(mockGemini).toHaveBeenCalledTimes(8);
    } finally {
      mockGemini.mockRestore();
      vi.stubEnv('GEMINI_PILOT_ENABLED', 'false');
    }
  });

  it('validates the Announcement form and creates a prepared DOCX for its owner', async () => {
    const owner = await signIn();
    const other = await signIn();
    const { body: template } = await owner.client.get(`${documentsPath}/announcement-template`).expect(200);
    expect(template).toMatchObject({
      title: 'ประกาศทั่วไป',
      documentType: { code: 'ANNOUNCEMENT', nameTh: 'ประกาศ' },
      variableDefinitions: [
        { key: 'agency', label: 'ประกาศ', required: true },
        { key: 'subject', label: 'เรื่อง', required: true },
        { key: 'body', label: 'ข้อความ', required: false },
        { key: 'date', label: 'วันที่', type: 'DATE', required: false },
        { key: 'signerName', label: 'ชื่อจริง', type: 'STRING', required: false },
        { key: 'position', label: 'ตำแหน่ง', type: 'STRING', required: false },
      ],
    });
    const route = `${documentsPath}/templates/${template.id}`;
    await owner.client.post(route).send({ agency: ' ', subject: 'เรื่องทดสอบ' }).expect(400);
    await owner.client.post(route).send({ agency: 'หน่วยงาน ก' }).expect(400);
    const emptyList = await owner.client.get(documentsPath).expect(200);
    expect(emptyList.body).toEqual([]);

    const { body: created } = await owner.client.post(route).send({
      agency: ' หน่วยงาน ก ',
      subject: ' งานวิจัย & พัฒนา <ทดสอบ> ',
      userId: other.id,
      documentTypeId,
    }).expect(201);
    const doc = await owner.client.get(`${documentsPath}/${created.id}`).expect(200);
    expect(doc.body).toMatchObject({
      userId: owner.id,
      templateId: template.id,
      documentType: { code: 'ANNOUNCEMENT' },
      title: 'งานวิจัย & พัฒนา <ทดสอบ>',
      status: 'DRAFT',
      editorRevision: 0,
      variables: {
        definitions: template.variableDefinitions,
        values: { agency: 'หน่วยงาน ก', subject: 'งานวิจัย & พัฒนา <ทดสอบ>' },
      },
    });
    expect(doc.body.content.map((block: { content: string }) => block.content)).toEqual(
      expect.arrayContaining(['ประกาศหน่วยงาน ก', 'เรื่อง งานวิจัย & พัฒนา <ทดสอบ>']),
    );
    await other.client.get(`${documentsPath}/${created.id}`).expect(403);
    await other.client.get(`${documentsPath}/${created.id}/docx?revision=0`).expect(403);

    const docx = await owner.client.get(`${documentsPath}/${created.id}/docx?revision=0`)
      .buffer(true).parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
        res.on('error', done);
      }).expect(200);
    const generated = unzipSync(docx.body);
    const source = unzipSync(await readFile(
      new URL('../src/modules/documents/announcement.docx', import.meta.url),
    ));
    const bodyPath = 'word/document.xml';
    const originalXml = strFromU8(source[bodyPath]);
    const expectedXml = originalXml
      .replace(/<w:t>…+<\/w:t>/, '<w:t>หน่วยงาน ก</w:t>')
      .replace(/<w:t>…+<\/w:t>/, '<w:t>งานวิจัย &amp; พัฒนา &lt;ทดสอบ&gt;</w:t>');
    const canonicalXml = new XMLSerializer().serializeToString(
      new DOMParser().parseFromString(expectedXml, 'application/xml'),
    );
    expect(strFromU8(generated[bodyPath])).toBe(canonicalXml);
    expect(Object.keys(generated).sort()).toEqual(Object.keys(source).sort());
    for (const path of Object.keys(source).filter((path) => path !== bodyPath)) {
      expect(generated[path]).toEqual(source[path]);
    }

    for (const body of ['', ' \n \t ']) {
      const { body: empty } = await owner.client.post(route)
        .send({ agency: 'หน่วยงาน ก', subject: 'งานวิจัย & พัฒนา <ทดสอบ>', body }).expect(201);
      const { body: bytes } = await owner.client.get(`${documentsPath}/${empty.id}/docx?revision=0`)
        .responseType('blob').expect(200);
      expect(strFromU8(unzipSync(bytes)[bodyPath])).toBe(canonicalXml);
    }

    if (!prisma) throw new Error('Expected the database to be initialized');
    await prisma.template.update({
      where: { id: template.id },
      data: { isActive: false, variableDefinitions: [] },
    });
    try {
      await owner.client.post(route).send({ agency: 'หน่วยงาน ก', subject: 'เรื่องทดสอบ' }).expect(404);
      const afterEdit = await owner.client.get(`${documentsPath}/${created.id}`).expect(200);
      expect(afterEdit.body.variables).toEqual(doc.body.variables);
      expect(afterEdit.body.content).toEqual(doc.body.content);
    } finally {
      await prisma.template.update({
        where: { id: template.id },
        data: { isActive: true, variableDefinitions: template.variableDefinitions },
      });
    }
  });

  it('creates editable Announcement body paragraphs and keeps their block IDs on save', async () => {
    const { client } = await signIn();
    const { body: template } = await client.get(`${documentsPath}/announcement-template`).expect(200);
    const paragraphs = [
      'แจ้งผลการทดสอบ & <ข้อมูล>',
      'รายละเอียดการดำเนินงาน '.repeat(20) + 'ตามกำหนด',
      '',
      'ให้ทราบโดยทั่วกัน 😀',
      'จึงประกาศมาเพื่อทราบ',
    ];
    const body = paragraphs.join('\r\n');
    const fields = {
      agency: 'หน่วยงาน ก',
      subject: 'ผลการทดสอบ',
      body,
      date: { year: 2026, month: 12, day: 17 },
      signerName: 'สมใจ ใจดี',
      position: 'ผู้อำนวยการ',
    };
    const { body: created } = await client.post(`${documentsPath}/templates/${template.id}`)
      .send(fields).expect(201);
    const path = `${documentsPath}/${created.id}`;
    const initial = await client.get(path).expect(200);
    const readDocx = (revision: number) => client.get(`${path}/docx?revision=${revision}`)
      .buffer(true).parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
        res.on('error', done);
      }).expect(200);

    const xmlPath = 'word/document.xml';
    const initialDocx = await readDocx(0);
    const parts = unzipSync(initialDocx.body);
    const xml = strFromU8(parts[xmlPath]);
    const parsed = new DOMParser().parseFromString(xml, 'application/xml');
    const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const wordBody = parsed.getElementsByTagNameNS(word, 'body').item(0)!;
    const wordParagraphs = Array.from(wordBody.getElementsByTagNameNS(word, 'p'));
    const wordTexts = wordParagraphs.map((paragraph) =>
      Array.from(paragraph.getElementsByTagNameNS(word, 't')).map((node) => node.textContent).join(''),
    );
    const bodyStart = wordTexts.indexOf(paragraphs[0]);
    expect(bodyStart).toBeGreaterThan(0);
    const source = unzipSync(await readFile(
      new URL('../src/modules/documents/announcement.docx', import.meta.url),
    ));
    const sourceDoc = new DOMParser().parseFromString(strFromU8(source[xmlPath]), 'application/xml');
    const sourceParagraphs = Array.from(sourceDoc.getElementsByTagNameNS(word, 'p'));
    const sourceBodyStart = sourceParagraphs.findIndex(
      (paragraph) => paragraph.textContent.includes('(ข้อความ)'),
    );
    expect(sourceBodyStart).toBeGreaterThan(0);
    const serializer = new XMLSerializer();
    const paragraphProperties = (paragraph: typeof wordParagraphs[number]) =>
      serializer.serializeToString(paragraph.getElementsByTagNameNS(word, 'pPr').item(0)!);
    const isThaiDistributed = (paragraph: typeof wordParagraphs[number]) =>
      paragraph.getElementsByTagNameNS(word, 'pPr').item(0)
        ?.getElementsByTagNameNS(word, 'jc').item(0)?.getAttributeNS(word, 'val') === 'thaiDistribute';
    expect(sourceParagraphs.flatMap((paragraph, index) => isThaiDistributed(paragraph) ? [index] : []))
      .toEqual([sourceBodyStart, sourceBodyStart + 1, sourceBodyStart + 2]);
    expect(wordParagraphs.map(isThaiDistributed)).toEqual(
      wordParagraphs.map((_, index) => index >= bodyStart && index < bodyStart + paragraphs.length),
    );
    for (const paragraph of wordParagraphs.slice(bodyStart, bodyStart + paragraphs.length)) {
      for (const properties of Array.from(paragraph.getElementsByTagNameNS(word, 'rPr'))) {
        expect(properties.getElementsByTagNameNS(word, 'cs').length).toBe(1);
        expect(properties.getElementsByTagNameNS(word, 'lang').item(0)?.getAttributeNS(word, 'bidi'))
          .toBe('th-TH');
      }
    }
    expect(paragraphProperties(wordParagraphs[bodyStart]))
      .toBe(paragraphProperties(sourceParagraphs[sourceBodyStart]));
    for (const paragraph of wordParagraphs.slice(bodyStart + 1, bodyStart + paragraphs.length)) {
      expect(paragraphProperties(paragraph)).toBe(paragraphProperties(sourceParagraphs[sourceBodyStart + 1]));
    }

    expect(wordTexts[bodyStart - 1]).toMatch(/^-+$/);
    expect(wordTexts.slice(bodyStart, bodyStart + paragraphs.length)).toEqual(paragraphs);
    expect(wordTexts.slice(bodyStart + paragraphs.length)).toEqual(expect.arrayContaining([
      'ประกาศ ณ วันที่ 17 ธันวาคม 2569',
      '          (สมใจ ใจดี)',
      '    ผู้อำนวยการ',
    ]));
    expect(wordTexts[bodyStart + paragraphs.length]).toBe('ประกาศ ณ วันที่ 17 ธันวาคม 2569');
    expect(wordTexts.some((paragraph) => paragraph.includes('(ข้อความ)'))).toBe(false);
    expect(wordParagraphs[bodyStart + 1].getElementsByTagNameNS(word, 'br').length).toBe(0);
    expect(initial.body.content.slice(bodyStart, bodyStart + paragraphs.length))
      .toEqual(paragraphs.map((content) => expect.objectContaining({
        id: expect.any(String), type: 'paragraph', content,
      })));
    expect(initial.body.variables).toEqual({ definitions: template.variableDefinitions, values: fields });

    const revisedText = 'ปรับปรุงผลการทดสอบ';
    wordParagraphs[bodyStart].getElementsByTagNameNS(word, 't').item(0)!.textContent = revisedText;
    parts[xmlPath] = strToU8(new XMLSerializer().serializeToString(parsed));
    const revisionBytes = Buffer.from(zipSync(parts));
    const saved = await client.put(`${path}/docx`).field('revision', '0')
      .field('title', 'ผลการทดสอบ').attach('docx', revisionBytes, 'document.docx').expect(200);
    expect(saved.body).toEqual({ editorRevision: 1 });
    const reopened = await client.get(path).expect(200);
    expect(reopened.body.editorRevision).toBe(1);
    expect(reopened.body.content).toEqual(initial.body.content.map(
      (block: { content: string }, index: number) =>
        index === bodyStart ? { ...block, content: revisedText } : block,
    ));
    expect(reopened.body.variables).toEqual(initial.body.variables);
    expect((await readDocx(1)).body).toEqual(revisionBytes);
  });

  it('creates and reopens an Announcement with a handwritten day slot', async () => {
    const { client } = await signIn();
    const { body: template } = await client.get(`${documentsPath}/announcement-template`).expect(200);
    const route = `${documentsPath}/templates/${template.id}`;
    const fields = {
      agency: 'เทศบาล',
      subject: 'ประกาศทดสอบ',
      date: { year: 2026, month: 12, day: null },
      position: 'ผู้อำนวยการ',
    };
    const { body: created } = await client.post(route).send(fields).expect(201);
    const detailPath = `${documentsPath}/${created.id}`;
    const { body: detail } = await client.get(detailPath).expect(200);
    expect(detail.variables).toEqual({ definitions: template.variableDefinitions, values: fields });
    const paragraphs = detail.content.map((block: { content: string }) => block.content);
    expect(paragraphs).toEqual(expect.arrayContaining([
      expect.stringMatching(/^ประกาศ ณ วันที่\u00a0{6,}ธันวาคม 2569$/u),
      '    ผู้อำนวยการ',
      '          (…………………………)',
      '(ลงชื่อ) ',
    ]));

    const docx = await client.get(`${detailPath}/docx?revision=0`)
      .buffer(true).parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
        res.on('error', done);
      }).expect(200);
    const xml = strFromU8(unzipSync(docx.body)['word/document.xml']);
    expect(xml).toMatch(/<w:t xml:space="preserve">\u00a0{6,}ธันวาคม 2569<\/w:t>/u);

    await client.put(`${detailPath}/docx`)
      .field('revision', '0')
      .field('title', fields.subject)
      .attach('docx', docx.body, 'document.docx')
      .expect(200);
    const { body: reopened } = await client.get(detailPath).expect(200);
    expect(reopened.editorRevision).toBe(1);
    expect(reopened.variables).toEqual(detail.variables);
    expect(reopened.content).toEqual(detail.content);
  });

  it('prints a full Thai date and places the supplied name inside the existing parentheses', async () => {
    const { client } = await signIn();
    const { body: template } = await client.get(`${documentsPath}/announcement-template`).expect(200);
    const fields = {
      agency: 'เทศบาล',
      subject: 'ประกาศทดสอบ',
      date: { year: 2026, month: 12, day: 17 },
      signerName: ' สมใจ ใจดี ',
      position: ' ',
    };
    const { body: created } = await client.post(`${documentsPath}/templates/${template.id}`)
      .send(fields).expect(201);
    const { body: detail } = await client.get(`${documentsPath}/${created.id}`).expect(200);
    expect(detail.variables).toEqual({
      definitions: template.variableDefinitions,
      values: { agency: fields.agency, subject: fields.subject, date: fields.date, signerName: 'สมใจ ใจดี' },
    });
    expect(detail.content.map((block: { content: string }) => block.content)).toEqual(expect.arrayContaining([
      'ประกาศ ณ วันที่ 17 ธันวาคม 2569',
      '(ลงชื่อ) ',
      '          (สมใจ ใจดี)',
      '    (ตำแหน่ง)',
    ]));
  });

  it('rejects invalid Announcement dates before creating a document', async () => {
    const { client } = await signIn();
    const { body: template } = await client.get(`${documentsPath}/announcement-template`).expect(200);
    const route = `${documentsPath}/templates/${template.id}`;
    const fields = { agency: 'เทศบาล', subject: 'ประกาศทดสอบ' };
    for (const date of [
      null,
      [],
      { year: 2026, month: 2 },
      { year: 2026, month: 2, day: 29 },
      { year: 2026, month: 13, day: null },
      { year: '2026', month: 2, day: 1 },
    ]) {
      await client.post(route).send({ ...fields, date }).expect(400);
    }
    await client.post(route).send({ ...fields, signerName: 'สมใจ\nใจดี' }).expect(400);
    await client.post(route).send({ ...fields, position: ['ผู้อำนวยการ'] }).expect(400);
    expect((await client.get(documentsPath).expect(200)).body).toEqual([]);
  });

  it('rejects fields that cannot round trip as single-line DOCX text', async () => {
    const { client } = await signIn();
    const { body: template } = await client.get(`${documentsPath}/announcement-template`).expect(200);
    const route = `${documentsPath}/templates/${template.id}`;
    for (const separator of ['\r', '\n', '\uD800', '\uDC00', '\uFFFD', '\u0000']) {
      const invalid = `A${separator}B`;
      await client.post(route).send({ agency: invalid, subject: 'Test subject' }).expect(400);
      await client.post(route).send({ agency: 'Test agency', subject: invalid }).expect(400);
    }
    const list = await client.get(documentsPath).expect(200);
    expect(list.body).toEqual([]);

    const agency = 'หน่วยงาน 𠀋';
    const subject = 'เรื่องทดสอบ 😀';
    const { body: draft } = await client.post(route).send({ agency, subject }).expect(201);
    const { body: detail } = await client.get(`${documentsPath}/${draft.id}`).expect(200);
    expect(detail.title).toBe(subject);
    expect(detail.variables.values).toEqual({ agency, subject });
    expect(detail.content.map((block: { content: string }) => block.content)).toEqual(
      expect.arrayContaining([`ประกาศ${agency}`, `เรื่อง ${subject}`]),
    );
  });

  it('requires the dedicated Announcement endpoint regardless of template UUID casing', async () => {
    const { client } = await signIn();
    const { body: template } = await client.get(`${documentsPath}/announcement-template`).expect(200);
    const upperCaseId = template.id.toUpperCase();
    for (const templateId of [template.id, upperCaseId]) {
      await client.post(documentsPath).send({ documentTypeId: template.documentTypeId, templateId }).expect(400);
    }
    const list = await client.get(documentsPath).expect(200);
    expect(list.body).toEqual([]);
    const { body: draft } = await client.post(`${documentsPath}/templates/${upperCaseId}`)
      .send({ agency: 'Test agency', subject: 'Test subject' }).expect(201);
    const detail = await client.get(`${documentsPath}/${draft.id}`).expect(200);
    expect(detail.body).toMatchObject({ templateId: template.id, title: 'Test subject' });
  });

  it('keeps the Announcement template unavailable when required field definitions are malformed', async () => {
    const { client } = await signIn();
    const { body: template } = await client.get(`${documentsPath}/announcement-template`).expect(200);
    if (!prisma) throw new Error('Expected the database to be initialized');

    await prisma.template.update({
      where: { id: template.id },
      data: { variableDefinitions: [null, template.variableDefinitions[1]] },
    });
    try {
      const unavailable = await client.get(`${documentsPath}/announcement-template`).expect(200);
      expect(unavailable.text).toBe('');
      await client.post(`${documentsPath}/templates/${template.id}`)
        .send({ agency: 'Test agency', subject: 'Test subject' }).expect(404);
      const list = await client.get(documentsPath).expect(200);
      expect(list.body).toEqual([]);
    } finally {
      await prisma.template.update({
        where: { id: template.id },
        data: { variableDefinitions: template.variableDefinitions },
      });
    }
  });

  it('atomically stores a DOCX and stable AST, and rejects stale or invalid saves', async () => {
    const owner = await signIn();
    const other = await signIn();
    const original = {
      id: randomUUID(),
      type: 'paragraph' as const,
      content: 'Original',
    };
    const { body: doc } = await owner.client
      .post(documentsPath)
      .send({ documentTypeId, content: [original] })
      .expect(201);
    const route = `${documentsPath}/${doc.id}/docx`;
    const bytes = await renderLegacyDocx([original]);
    const parts = unzipSync(bytes);
    parts['word/document.xml'] = strToU8(
      strFromU8(parts['word/document.xml']).replace('Original', 'Revised'),
    );
    const revisionBytes = Buffer.from(zipSync(parts));

    await other.client.get(`${route}?revision=0`).expect(403);
    const save = (session: typeof owner, revision: string, payload: Buffer) =>
      session.client
        .put(route)
        .field('revision', revision)
        .field('title', 'New title')
        .attach('docx', payload, 'document.docx');

    await save(other, '0', revisionBytes).expect(403);
    const saved = await save(owner, '0', revisionBytes).expect(200);
    expect(saved.body).toEqual({ editorRevision: 1 });
    const detail = await owner.client
      .get(`${documentsPath}/${doc.id}`)
      .expect(200);
    expect(detail.body).toMatchObject({
      title: 'New title',
      editorRevision: 1,
      content: [{ ...original, content: 'Revised' }],
    });
    expect(detail.body).not.toHaveProperty('workingDocx');
    await owner.client
      .get(`${route}?revision=1`)
      .expect(200)
      .expect('Content-Type', WORKING_DOCX_TYPE);

    await save(owner, '0', revisionBytes).expect(409);
    await save(owner, '1', Buffer.from('invalid DOCX')).expect(400);
    await owner.client
      .patch(`${documentsPath}/${doc.id}`)
      .send({ content: [] })
      .expect(409);
    const stored = await prisma!.document.findUniqueOrThrow({
      where: { id: doc.id },
      select: { workingDocx: true, editorRevision: true, content: true },
    });
    expect(Buffer.from(stored.workingDocx!)).toEqual(revisionBytes);
    expect(stored.editorRevision).toBe(1);
    expect(stored.content).toEqual(detail.body.content);

    await owner.client.patch(`${documentsPath}/${doc.id}`)
      .send({ title: 'Renamed draft', expectedRevision: 0 }).expect(409);
    const renamed = await owner.client.patch(`${documentsPath}/${doc.id}`)
      .send({ title: 'Renamed draft', expectedRevision: 1 }).expect(200);
    expect(renamed.body).toMatchObject({ title: 'Renamed draft', editorRevision: 2 });
    const afterRename = await prisma!.document.findUniqueOrThrow({
      where: { id: doc.id },
      select: { workingDocx: true, content: true },
    });
    expect(Buffer.from(afterRename.workingDocx!)).toEqual(revisionBytes);
    expect(afterRename.content).toEqual(stored.content);
    await save(owner, '2', revisionBytes).expect(200);
  });

  it('lists only account B documents and denies access to account A documents', async () => {
    const accountA = await signIn();
    const accountB = await signIn();
    const documentA = await createDocument(accountA.client, 'Draft for A');
    const documentB = await createDocument(accountB.client, 'Draft for B');
    const documentAPath = `${documentsPath}/${documentA}`;

    const list = await accountB.client.get(documentsPath).expect(200);
    expect(list.body).toEqual([expect.objectContaining({ id: documentB, userId: accountB.id })]);
    await accountB.client.get(documentAPath).expect(403);
    await accountB.client.patch(documentAPath).send({ title: 'Changed title' }).expect(403);
    await accountB.client.delete(documentAPath).expect(403);

    const detail = await accountA.client.get(documentAPath).expect(200);
    expect(detail.body).toMatchObject({ title: 'Draft for A', status: 'DRAFT', deletedAt: null });
  });

  it('exports the saved revision and supplied edits as PDF without saving them', async () => {
    const owner = await signIn();
    const other = await signIn();
    const original = { id: randomUUID(), type: 'paragraph' as const, content: 'Saved text' };
    const { body: document } = await owner.client.post(documentsPath)
      .send({ documentTypeId, title: 'PDF test', content: [original] }).expect(201);
    const detail = `${documentsPath}/${document.id}`;
    const route = `${detail}/export/pdf`;
    const current = await renderLegacyDocx([{ ...original, content: 'Unsaved text' }]);
    const exportCurrent = (session: typeof owner) => session.client.post(route)
      .attach('docx', Buffer.from(current), 'document.docx');

    await owner.client.get(`${route}?revision=0`).expect(200).expect('Content-Type', 'application/pdf');
    await exportCurrent(owner).expect(200).expect('Content-Type', 'application/pdf');
    await other.client.get(`${route}?revision=0`).expect(403);
    await exportCurrent(other).expect(403);
    const after = await owner.client.get(detail).expect(200);
    expect(after.body).toMatchObject({ title: 'PDF test', editorRevision: 0, content: [original] });
  });

  it('lets only the owner trash and restore documents while blocking active access', async () => {
    const { client: owner } = await signIn();
    const { client: other } = await signIn();
    const id = await createDocument(owner, 'Final document');
    const detail = `${documentsPath}/${id}`;

    await owner.patch(detail).send({ status: 'TRASH' }).expect(400);
    await owner.patch(detail).send({ status: 'FINAL' }).expect(200);
    await owner.post(`${detail}/restore`).expect(404);
    await other.delete(detail).expect(403);
    await owner.delete(detail).expect(200);

    expect((await owner.get(documentsPath).expect(200)).body).toEqual([]);
    expect((await owner.get(`${documentsPath}/trash`).expect(200)).body).toEqual([
      { id, title: 'Final document', deletedAt: expect.any(String) },
    ]);
    expect((await other.get(`${documentsPath}/trash`).expect(200)).body).toEqual([]);
    await other.post(`${detail}/restore`).expect(404);
    await owner.get(detail).expect(404);
    await owner.patch(detail).send({ title: 'Change while trashed' }).expect(404);
    await owner.get(`${detail}/docx?revision=1`).expect(404);
    await owner.get(`${detail}/export/pdf?revision=1`).expect(404);

    await owner.post(`${detail}/restore`).expect(200);
    expect((await owner.get(detail).expect(200)).body).toMatchObject({
      title: 'Final document', status: 'FINAL', deletedAt: null, statusBeforeTrash: null,
    });
    expect((await owner.get(`${documentsPath}/trash`).expect(200)).body).toEqual([]);
  });

  it('permanently deletes only the owner’s trashed document and cascades to related data', async () => {
    if (!prisma || !app) throw new Error('Expected the test application and database to be initialized');
    const { client: owner, id: userId } = await signIn();
    const { client: other } = await signIn();
    const id = await createDocument(owner, 'Permanent deletion');
    const detail = `${documentsPath}/${id}`;
    const route = `${detail}/permanent`;

    await owner.delete(route).expect(404);
    await owner.delete(detail).expect(200);
    await owner.post(`${detail}/restore`).expect(200);
    await owner.delete(route).expect(404);
    await owner.get(detail).expect(200);
    await owner.delete(detail).expect(200);
    await request(app.getHttpServer()).delete(route).expect(401);
    await other.delete(route).expect(404);

    const version = await prisma.documentVersion.create({
      data: { documentId: id, versionNumber: 1, contentSnapshot: [], variablesSnapshot: {}, createdById: userId },
    });
    const link = await prisma.documentShareLink.create({
      data: { documentId: id, token: randomUUID(), createdById: userId },
    });
    const conversation = await prisma.aiConversation.create({ data: { documentId: id, userId } });
    const message = await prisma.aiMessage.create({
      data: { conversationId: conversation.id, role: 'USER', content: 'Review this document' },
    });
    const suggestion = await prisma.documentSuggestion.create({
      data: { documentId: id, messageId: message.id, blockId: randomUUID(), originalText: 'old', suggestedText: 'new' },
    });

    await owner.delete(route).expect(204);
    expect((await owner.get(`${documentsPath}/trash`).expect(200)).body).toEqual([]);
    await owner.post(`${detail}/restore`).expect(404);
    await owner.delete(route).expect(404);
    expect(await Promise.all([
      prisma.document.findUnique({ where: { id } }),
      prisma.documentVersion.findUnique({ where: { id: version.id } }),
      prisma.documentShareLink.findUnique({ where: { id: link.id } }),
      prisma.aiConversation.findUnique({ where: { id: conversation.id } }),
      prisma.aiMessage.findUnique({ where: { id: message.id } }),
      prisma.documentSuggestion.findUnique({ where: { id: suggestion.id } }),
    ])).toEqual([null, null, null, null, null, null]);
  });

  it('rejects saving a draft that was open in the DOCX editor when it moved to Trash', async () => {
    const { client } = await signIn();
    const id = await createDocument(client, 'Open draft');
    const detail = `${documentsPath}/${id}`;
    await client.get(`${detail}/docx?revision=0`).expect(200);
    const docx = await renderLegacyDocx([]);
    await client.delete(detail).expect(200);
    await client.put(`${detail}/docx`)
      .field('revision', '0')
      .field('title', 'Change while trashed')
      .attach('docx', Buffer.from(docx), { filename: 'document.docx', contentType: WORKING_DOCX_TYPE })
      .expect(404);
  });

  it('lists the newest trashed document first and restores legacy trash to draft', async () => {
    if (!prisma) throw new Error('Expected the test database to be initialized');
    const { client } = await signIn();
    const legacy = await createDocument(client, 'Legacy trash');
    await prisma.document.update({
      where: { id: legacy },
      data: { status: 'TRASH', deletedAt: new Date('2020-01-01T00:00:00Z') },
    });

    const archived = await createDocument(client, 'Archived document');
    await client.patch(`${documentsPath}/${archived}`).send({ status: 'ARCHIVED' }).expect(200);
    await client.delete(`${documentsPath}/${archived}`).expect(200);
    const trash = await client.get(`${documentsPath}/trash`).expect(200);
    expect(trash.body.map((document: { id: string }) => document.id)).toEqual([archived, legacy]);

    await client.post(`${documentsPath}/${archived}/restore`).expect(200);
    await client.post(`${documentsPath}/${legacy}/restore`).expect(200);
    const list = await client.get(documentsPath).expect(200);
    expect(list.body).toHaveLength(2);
    expect(list.body).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: archived, status: 'ARCHIVED' }),
      expect.objectContaining({ id: legacy, status: 'DRAFT' }),
    ]));
  });

  it('returns 401 for document requests after the same client logs out', async () => {
    const { client } = await signIn();
    const id = await createDocument(client, 'Draft before logout');
    await client.post('/api/auth/logout').expect(200);
    await client.get(documentsPath).expect(401);
    await client.get(`${documentsPath}/${id}`).expect(401);
  });

  it('uses the signed-in account as owner regardless of owner fields in the body', async () => {
    const accountA = await signIn();
    const accountB = await signIn();
    const { body } = await accountA.client.post(documentsPath)
      .send({ documentTypeId, userId: accountB.id, ownerId: accountB.id, OwnerID: accountB.id })
      .expect(201);

    expect(body.userId).toBe(accountA.id);
    const detail = await accountA.client.get(`${documentsPath}/${body.id}`).expect(200);
    expect(detail.body.userId).toBe(accountA.id);
    const listB = await accountB.client.get(documentsPath).expect(200);
    expect(listB.body).toEqual([]);
  });
});
