'use client';

import { useRef, useState } from 'react';
import { DocxEditor, type DocxEditorRef } from '@docx-editor.dev/react';
import '@docx-editor.dev/react/styles.css';
import type { DocumentDto } from '@smartdoc/types';
import { Button } from '@/components/ui/button';
import { DocumentsApiError, saveWorkingDocx } from '@/lib/documents-api';

export default function WorkingDocxEditor({ detail, source }: { detail: DocumentDto; source: ArrayBuffer }) {
  const editor = useRef<DocxEditorRef>(null);
  const saving = useRef(false);
  const revision = useRef(detail.editorRevision);
  const [title, setTitle] = useState(detail.title);
  const [isReady, setIsReady] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const editable = detail.status === 'DRAFT';

  async function save() {
    if (!editable || !isReady || saving.current) return;
    saving.current = true;
    setIsSaving(true);
    setMessage(null);
    try {
      const bytes = await editor.current?.save();
      if (!bytes) throw new Error('Editor did not return a document');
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
    <section aria-label="ตัวแก้ไขเอกสาร" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="block flex-1 space-y-1 text-sm font-medium">
          ชื่อเอกสาร
          <input value={title} onChange={(event) => { setTitle(event.target.value); setMessage(null); }}
            maxLength={500} readOnly={!editable} disabled={isSaving}
            className="block w-full rounded-md border bg-background px-3 py-2" />
        </label>
        {editable && <Button type="button" disabled={!isReady || isSaving} onClick={save}>
          {isSaving ? 'กำลังบันทึก…' : 'บันทึกเอกสาร'}
        </Button>}
      </div>
      {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{message.text}</p>}
      <div className="h-[max(560px,calc(100dvh-13rem))] overflow-hidden rounded-lg border bg-card">
        <DocxEditor ref={editor} document={source} title={title} mode={editable ? 'edit' : 'view'} onSave={save}
          onReady={() => setIsReady(true)}
          onChange={() => setMessage((current) => current?.error ? current : null)} />
      </div>
    </section>
  );
}
