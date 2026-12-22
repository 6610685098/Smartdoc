import type { AnnouncementTemplateDto, CreateAnnouncementRequest, DraftAnnouncementRequest, DocumentDto, DocumentListQuery } from '@smartdoc/types';

export class DocumentsApiError extends Error {
  statusCode: number;
  details?: string[];

  constructor(message: string, statusCode: number = 500, details?: string[]) {
    super(message);
    this.name = 'DocumentsApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

/**
 * Returns the sanitized base URL for backend API calls.
 */
function getApiBaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
  return url.replace(/\/$/, '');
}

/**
 * Parses HTTP error payload from NestJS API and extracts a Thai error message.
 */
function parseErrorMessage(
  data: unknown,
  status: number,
  fallback = 'เกิดข้อผิดพลาดจากระบบในการโหลดเอกสาร กรุณาลองใหม่อีกครั้ง',
): string {
  if (typeof data === 'object' && data !== null) {
    const errorObj = data as Record<string, unknown>;

    if (errorObj.message) {
      if (Array.isArray(errorObj.message)) {
        return errorObj.message.map((m) => String(m)).join(', ');
      }
      return String(errorObj.message);
    }

    if (typeof errorObj.error === 'string') {
      return errorObj.error;
    }
  }

  switch (status) {
    case 401:
      return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง';
    case 403:
      return 'คุณไม่มีสิทธิ์ในการเข้าถึงเอกสารนี้';
    case 404:
      return 'ไม่พบรายการเอกสารที่ร้องขอ';
    case 500:
    default:
      return fallback;
  }
}

export async function getAnnouncementTemplate(signal?: AbortSignal): Promise<AnnouncementTemplateDto | null> {
  const response = await fetch(`${getApiBaseUrl()}/documents/announcement-template`, {
    credentials: 'include',
    cache: 'no-store',
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new DocumentsApiError(parseErrorMessage(data, response.status), response.status);
  }
  return data;
}

export async function draftAnnouncement(
  values: DraftAnnouncementRequest,
  onDelta: (text: string) => void,
  signal: AbortSignal,
): Promise<string> {
  const fallback = 'ร่างเนื้อหาไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
  const response = await fetch(`${getApiBaseUrl()}/documents/announcement-draft`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(values),
    signal,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new DocumentsApiError(parseErrorMessage(data, response.status, fallback), response.status);
  }
  if (!response.body || !response.headers.get('Content-Type')?.startsWith('application/x-ndjson')) {
    throw new DocumentsApiError(fallback);
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const event = JSON.parse(line);
        if (event.type === 'delta' && typeof event.text === 'string') onDelta(event.text);
        if (event.type === 'done' && typeof event.draft === 'string' && event.draft.trim()) return event.draft;
        if (event.type === 'error' && typeof event.message === 'string') {
          throw new DocumentsApiError(event.message);
        }
      }
    }
  } catch (error) {
    if (signal.aborted || error instanceof DocumentsApiError) throw error;
    throw new DocumentsApiError(fallback);
  } finally {
    await reader.cancel().catch(() => {});
  }
  throw new DocumentsApiError(fallback);
}

export async function createAnnouncement(
  templateId: string,
  values: CreateAnnouncementRequest,
): Promise<Pick<DocumentDto, 'id'>> {
  const fallback = 'สร้างประกาศไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
  const response = await fetch(`${getApiBaseUrl()}/documents/templates/${encodeURIComponent(templateId)}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(values),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || typeof data?.id !== 'string' || !data.id.trim()) {
    throw new DocumentsApiError(parseErrorMessage(data, response.status, fallback), response.status);
  }
  return { id: data.id };
}

export async function createBlankDocument(): Promise<Pick<DocumentDto, 'id'>> {
  const fallback = 'สร้างเอกสารไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
  const response = await fetch(`${getApiBaseUrl()}/documents/blank`, {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new DocumentsApiError(parseErrorMessage(data, response.status, fallback), response.status);
  }

  if (typeof data?.id !== 'string' || !data.id.trim()) {
    throw new DocumentsApiError(fallback);
  }

  return { id: data.id };
}

export async function getDocument(id: string, signal?: AbortSignal): Promise<DocumentDto> {
  const fallback = 'เปิดเอกสารไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
  const response = await fetch(`${getApiBaseUrl()}/documents/${encodeURIComponent(id)}`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal,
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new DocumentsApiError(parseErrorMessage(data, response.status, fallback), response.status);
  }

  if (data?.id !== id || typeof data.title !== 'string' || !Array.isArray(data.content)) {
    throw new DocumentsApiError(fallback);
  }

  return data;
}

export type TrashedDocument = Pick<DocumentDto, 'id' | 'title'> & { deletedAt: string };

export async function listTrashedDocuments(signal?: AbortSignal): Promise<TrashedDocument[]> {
  const response = await fetch(`${getApiBaseUrl()}/documents/trash`, {
    credentials: 'include',
    cache: 'no-store',
    signal,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new DocumentsApiError(parseErrorMessage(data, response.status), response.status);
  }
  return data;
}

export async function moveDocumentToTrash(id: string): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/documents/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new DocumentsApiError(parseErrorMessage(data, response.status), response.status);
  }
}

export async function restoreDocument(id: string): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/documents/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new DocumentsApiError(parseErrorMessage(data, response.status), response.status);
  }
}

export async function deleteDocumentPermanently(id: string): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/documents/${encodeURIComponent(id)}/permanent`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new DocumentsApiError(parseErrorMessage(data, response.status), response.status);
  }
}

export async function getWorkingDocx(id: string, revision: number, signal?: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(`${getApiBaseUrl()}/documents/${encodeURIComponent(id)}/docx?revision=${revision}`, {
    credentials: 'include', cache: 'no-store', signal,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new DocumentsApiError(parseErrorMessage(data, response.status), response.status);
  }
  return response.arrayBuffer();
}

export async function saveDocumentTitle(id: string, expectedRevision: number, title: string): Promise<number> {
  const response = await fetch(`${getApiBaseUrl()}/documents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, expectedRevision }),
  });
  const data = await response.json().catch(() => null);
  const fallback = 'บันทึกชื่อเอกสารไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
  if (!response.ok || !Number.isInteger(data?.editorRevision)) {
    throw new DocumentsApiError(parseErrorMessage(data, response.status, fallback), response.status);
  }
  return data.editorRevision;
}

export async function saveWorkingDocx(id: string, revision: number, title: string, bytes: ArrayBuffer): Promise<number> {
  const body = new FormData();
  body.set('revision', String(revision));
  body.set('title', title);
  body.set('docx', new Blob([bytes]), 'document.docx');
  const response = await fetch(`${getApiBaseUrl()}/documents/${encodeURIComponent(id)}/docx`, {
    method: 'PUT', credentials: 'include', body,
  });
  const data = await response.json().catch(() => null);
  const fallback = 'บันทึกเอกสารไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
  if (!response.ok || !Number.isInteger(data?.editorRevision)) {
    throw new DocumentsApiError(parseErrorMessage(data, response.status, fallback), response.status);
  }
  return data.editorRevision;
}

export type DocumentExportSource = { docx: ArrayBuffer } | { saved: true };
export type DocumentExportFormat = 'docx' | 'pdf';

export async function downloadDocument(id: string, title: string, format: DocumentExportFormat, source: DocumentExportSource): Promise<void> {
  const latest = 'saved' in source ? await getDocument(id) : { docx: source.docx, title };
  if (format === 'docx') {
    const bytes = 'docx' in latest ? latest.docx : await getWorkingDocx(id, latest.editorRevision);
    downloadBlob(new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    }), latest.title, format);
    return;
  }

  const url = `${getApiBaseUrl()}/documents/${encodeURIComponent(id)}/export/pdf`;
  const fallback = 'ส่งออก PDF ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
  let response: Response;

  if ('docx' in latest) {
    const form = new FormData();
    form.set('docx', new Blob([latest.docx]), 'document.docx');
    response = await fetch(url, { method: 'POST', credentials: 'include', body: form });
  } else {
    response = await fetch(`${url}?revision=${latest.editorRevision}`, { credentials: 'include', cache: 'no-store' });
  }

  if (!response.ok || !response.headers.get('content-type')?.startsWith('application/pdf')) {
    const data = await response.json().catch(() => null);
    throw new DocumentsApiError(parseErrorMessage(data, response.status, fallback), response.status);
  }

  downloadBlob(await response.blob(), latest.title, format);
}

function downloadBlob(blob: Blob, title: string, format: DocumentExportFormat) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  const filename = title.replace(/[<>:"/\\|?*]/g, '_').trim().slice(0, 140);
  link.download = `${filename || 'เอกสาร'}.${format}`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

/**
 * Retrieve user's document list.
 * Calls GET /documents with credentials: 'include' (cookie auth).
 */
export async function listDocuments(query?: DocumentListQuery): Promise<DocumentDto[]> {
  const baseUrl = getApiBaseUrl();
  const searchParams = new URLSearchParams();

  if (query?.status) {
    searchParams.set('status', query.status);
  }
  if (query?.search) {
    searchParams.set('search', query.search);
  }

  const queryString = searchParams.toString();
  const url = `${baseUrl}/documents${queryString ? `?${queryString}` : ''}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
      },
      cache: 'no-store',
    });

    const isJson = response.headers.get('content-type')?.includes('application/json');
    const data = isJson ? await response.json() : null;

    if (!response.ok) {
      const errorMessage = parseErrorMessage(data, response.status);
      throw new DocumentsApiError(errorMessage, response.status);
    }

    return (data ?? []) as DocumentDto[];
  } catch (error) {
    if (error instanceof DocumentsApiError) {
      throw error;
    }

    throw new DocumentsApiError(
      'ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตหรือสถานะเซิร์ฟเวอร์',
      0
    );
  }
}
