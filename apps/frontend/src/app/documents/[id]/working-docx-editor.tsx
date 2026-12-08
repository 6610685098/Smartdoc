'use client';

import { useRef, useState } from 'react';
import { DocxEditor, type DocxEditorRef } from '@docx-editor.dev/react';
import '@docx-editor.dev/react/styles.css';
import type { DocumentDto } from '@smartdoc/types';
import { AppShell } from '@/components/app-shell/app-shell';
import { ExportDocumentButton } from '@/components/documents/export-document-button';
import { Button } from '@/components/ui/button';
import { DocumentsApiError, saveWorkingDocx } from '@/lib/documents-api';
import { sarabunFonts } from './sarabun-fonts';

export default function WorkingDocxEditor({ detail, source }: { detail: DocumentDto; source: ArrayBuffer }) {
  const editor = useRef<DocxEditorRef>(null);
  const saving = useRef(false);
  const revision = useRef(detail.editorRevision);
  const [title, setTitle] = useState(detail.title);
  const [isReady, setIsReady] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const editable = detail.status === 'DRAFT';

  async function readEditorDocx() {
    const docx = await editor.current?.save();
    if (!docx) throw new Error('Editor did not return a document');
    return docx;
  }

  async function getExportSource() {
    setMessage(null);
    return { docx: await readEditorDocx() };
  }

  async function save() {
    if (!editable || !isReady || saving.current) return;
    saving.current = true;
    setIsSaving(true);
    setMessage(null);
    try {
      const bytes = await readEditorDocx();
      revision.current = await saveWorkingDocx(detail.id, revision.current, title, bytes);
      setMessage({ error: false, text: 'บันทึกเอกสารแล้ว' });
    } catch (error) {
      setMessage({ error: true, text: error instanceof DocumentsApiError ? error.message : 'บันทึกเอกสารไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' });
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return (
    <AppShell active="documents" layout="editor" editorControls={(
      <>
        <input aria-label="ชื่อเอกสาร" value={title} onChange={(event) => { setTitle(event.target.value); setMessage(null); }}
            maxLength={500} readOnly={!editable} disabled={isSaving}
            className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm font-medium" />
        {editable && <Button type="button" className="shrink-0" disabled={!isReady || isSaving} onClick={save}>
          {isSaving ? 'กำลังบันทึก…' : 'บันทึกเอกสาร'}
        </Button>}
        {(['docx', 'pdf'] as const).map((format) => (
          <ExportDocumentButton key={format} format={format} id={detail.id} title={title} disabled={!isReady || isSaving}
            onError={(text) => setMessage({ error: true, text })} getSource={getExportSource} />
        ))}
      </>
    )}>
      <section aria-label="ตัวแก้ไขเอกสาร" className="flex h-full min-w-0 flex-col gap-3">
        {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{message.text}</p>}
        <div className="min-h-80 min-w-0 flex-1 overflow-hidden rounded-lg border bg-card">
          <DocxEditor ref={editor} document={source} title={title} fonts={sarabunFonts} mode={editable ? 'edit' : 'view'} onSave={save}
            onReady={() => setIsReady(true)}
            onChange={() => setMessage((current) => current?.error ? current : null)} />
        </div>
      </section>
    </AppShell>
  );
}
