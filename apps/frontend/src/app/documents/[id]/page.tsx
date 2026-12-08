'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { DocumentDto } from '@smartdoc/types';
import { AppShell } from '@/components/app-shell/app-shell';
import { ErrorState } from '@/components/documents/error-state';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/use-auth';
import { DocumentsApiError, getDocument } from '@/lib/documents-api';

export default function DocumentPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) router.replace('/login');
  }, [isLoading, router, user]);

  if (isLoading || !user) {
    return <p className="p-6 text-sm text-muted-foreground" role="status">กำลังตรวจสอบสิทธิ์การใช้งาน...</p>;
  }

  return (
    <AppShell active="documents" title="เอกสาร">
      <div className="mx-auto max-w-4xl space-y-6">
        <Link href="/documents" className="text-sm font-medium text-primary underline">
          กลับไปเอกสารของฉัน
        </Link>
        <DocumentEditor key={`${user.id}:${id}`} id={id} />
      </div>
    </AppShell>
  );
}

function DocumentEditor({ id }: { id: string }) {
  const [document, setDocument] = useState<DocumentDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getDocument(id, controller.signal).then((loaded) => {
      if (!controller.signal.aborted) setDocument(loaded);
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) {
        setError(err instanceof DocumentsApiError ? err.message : 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่อีกครั้ง');
      }
    });
    return () => controller.abort();
  }, [id, attempt]);

  if (error) {
    return <ErrorState message={error} onRetry={() => { setError(null); setAttempt((count) => count + 1); }} />;
  }

  if (!document) {
    return <p className="text-sm text-muted-foreground" role="status">กำลังโหลดเอกสาร...</p>;
  }

  function changeParagraph(blockId: string, content: string) {
    setDocument((current) => current && ({
      ...current,
      content: current.content.map((block) => block.id === blockId ? { ...block, content } : block),
    }));
  }

  function addParagraph() {
    const id = crypto.randomUUID();
    setDocument((current) => current && ({
      ...current,
      content: [...current.content, { id, type: 'paragraph', content: '' }],
    }));
  }

  return (
    <section aria-labelledby="document-editor-heading" className="space-y-5 rounded-lg border bg-card p-6">
      <header className="space-y-1">
        <h1 id="document-editor-heading" className="text-2xl font-bold text-primary">แก้ไขเอกสาร</h1>
        <p className="text-sm text-muted-foreground">การแก้ไขอยู่ในหน้านี้ชั่วคราว การโหลดหน้าใหม่จะคืนข้อมูลเดิม</p>
      </header>
      <label className="block space-y-2 text-sm font-medium">
        ชื่อเอกสาร
        <input className="block w-full rounded-md border bg-background px-3 py-2" value={document.title}
          maxLength={500} onChange={(event) => {
            const title = event.target.value;
            setDocument((current) => current && ({ ...current, title }));
          }} />
      </label>
      <div className="space-y-4">
        {document.content.map((block, index) => (
          block.type === 'paragraph' && typeof block.content === 'string' ? (
            <label key={block.id} className="block space-y-2 text-sm font-medium">
              ย่อหน้า {index + 1}
              <textarea data-block-id={block.id} className="block w-full rounded-md border bg-background px-3 py-2"
                rows={3} value={block.content} onChange={(event) => changeParagraph(block.id, event.target.value)} />
            </label>
          ) : (
            <div key={block.id} className="whitespace-pre-wrap rounded-md border p-3 text-sm">
              {typeof block.content === 'string' ? block.content : 'บล็อกตาราง (อ่านอย่างเดียว)'}
            </div>
          )
        ))}
        <Button type="button" variant="outline" onClick={addParagraph}>เพิ่มย่อหน้า</Button>
      </div>
    </section>
  );
}
