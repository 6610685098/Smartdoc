'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/app-shell/app-shell';
import { EmptyState } from '@/components/documents/empty-state';
import { ErrorState } from '@/components/documents/error-state';
import { LoadingState } from '@/components/documents/loading-state';
import { PageHeader } from '@/components/documents/page-header';
import { Button, buttonVariants } from '@/components/ui/button';
import { useAuth } from '@/hooks/use-auth';
import { DocumentsApiError, listTrashedDocuments, restoreDocument, type TrashedDocument } from '@/lib/documents-api';

const deletionDate = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short' });

export default function TrashPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [documents, setDocuments] = useState<TrashedDocument[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [restoreMessage, setRestoreMessage] = useState('');
  const [restoreError, setRestoreError] = useState('');

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();
    listTrashedDocuments(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setDocuments(items);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof DocumentsApiError ? error.message : 'โหลดรายการในถังขยะไม่สำเร็จ');
        }
      });
    return () => controller.abort();
  }, [isAuthenticated, loadAttempt]);

  async function handleRestore(id: string) {
    setRestoringId(id);
    setRestoreMessage('');
    setRestoreError('');
    try {
      await restoreDocument(id);
      setDocuments((current) => current?.filter((document) => document.id !== id) ?? null);
      setRestoreMessage('กู้คืนเอกสารเรียบร้อยแล้ว');
    } catch (error) {
      setRestoreError(error instanceof DocumentsApiError ? error.message : 'กู้คืนเอกสารไม่สำเร็จ กรุณาลองใหม่');
      if (error instanceof DocumentsApiError && (error.statusCode === 404 || error.statusCode === 409)) {
        setDocuments(null);
        setLoadAttempt((current) => current + 1);
      }
    } finally {
      setRestoringId(null);
    }
  }

  return (
    <AppShell active="documents" title="ถังขยะ">
      <PageHeader title="ถังขยะ" action={<Link href="/documents" className={buttonVariants({ variant: 'outline' })}>เอกสารของฉัน</Link>} />
      <div role="status" className={restoreMessage ? 'mb-4 text-sm' : 'sr-only'}>{restoreMessage}</div>
      {restoreError && <p role="alert" className="mb-4 text-sm text-destructive">{restoreError}</p>}
      {loadError ? (
        <ErrorState message={loadError} onRetry={() => {
          setLoadError('');
          setLoadAttempt((current) => current + 1);
        }} />
      ) : !isAuthenticated || documents === null ? (
        <LoadingState message="กำลังโหลดรายการในถังขยะ..." />
      ) : documents.length === 0 ? (
        <EmptyState title="ถังขยะว่าง" description="เอกสารที่ย้ายไปถังขยะจะแสดงที่นี่" showCreateButton={false} />
      ) : (
        <ul className="space-y-3">
          {documents.map(({ id, title, deletedAt }) => (
            <li key={id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
              <div className="min-w-0">
                <h2 className="break-words font-semibold">{title || 'เอกสารไม่มีชื่อ'}</h2>
                <p className="text-sm text-muted-foreground">ย้ายไปถังขยะ <time dateTime={deletedAt}>{deletionDate.format(new Date(deletedAt))}</time></p>
              </div>
              <Button type="button" variant="outline" disabled={restoringId !== null} onClick={() => void handleRestore(id)}>
                {restoringId === id ? 'กำลังกู้คืน…' : 'กู้คืน'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
