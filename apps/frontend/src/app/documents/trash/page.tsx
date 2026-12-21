'use client';

import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/app-shell/app-shell';
import { EmptyState } from '@/components/documents/empty-state';
import { ErrorState } from '@/components/documents/error-state';
import { LoadingState } from '@/components/documents/loading-state';
import { PageHeader } from '@/components/documents/page-header';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/hooks/use-auth';
import { deleteDocumentPermanently, DocumentsApiError, listTrashedDocuments, restoreDocument, type TrashedDocument } from '@/lib/documents-api';

const deletionDate = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short' });

export default function TrashPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [documents, setDocuments] = useState<TrashedDocument[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [pendingAction, setPendingAction] = useState<{ id: string; action: 'restore' | 'delete' } | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Pick<TrashedDocument, 'id' | 'title'> | null>(null);
  const confirmation = useRef<HTMLDialogElement>(null);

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

  async function handleAction(id: string, action: 'restore' | 'delete') {
    const deleting = action === 'delete';
    setPendingAction({ id, action });
    setActionMessage('');
    setActionError('');
    try {
      await (deleting ? deleteDocumentPermanently(id) : restoreDocument(id));
      setDocuments((current) => current?.filter((document) => document.id !== id) ?? null);
      setActionMessage(deleting ? 'ลบเอกสารถาวรเรียบร้อยแล้ว' : 'กู้คืนเอกสารเรียบร้อยแล้ว');
    } catch (error) {
      const fallback = deleting ? 'ลบเอกสารถาวรไม่สำเร็จ กรุณาลองใหม่' : 'กู้คืนเอกสารไม่สำเร็จ กรุณาลองใหม่';
      setActionError(error instanceof DocumentsApiError ? error.message : fallback);
      if (error instanceof DocumentsApiError && (error.statusCode === 404 || error.statusCode === 409)) {
        setDocuments(null);
        setLoadAttempt((current) => current + 1);
      }
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <AppShell active="documents" title="ถังขยะ">
      <PageHeader title="ถังขยะ" action={<Link href="/documents" className={buttonVariants({ variant: 'outline' })}>เอกสารของฉัน</Link>} />
      <div role="status" className={actionMessage ? 'mb-4 text-sm' : 'sr-only'}>{actionMessage}</div>
      {actionError && <p role="alert" className="mb-4 text-sm text-destructive">{actionError}</p>}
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
            <li key={id}>
              <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                <div className="min-w-0">
                  <h2 className="break-words font-semibold">{title || 'เอกสารไม่มีชื่อ'}</h2>
                  <p className="text-sm text-muted-foreground">ย้ายไปถังขยะ <time dateTime={deletedAt}>{deletionDate.format(new Date(deletedAt))}</time></p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" disabled={pendingAction !== null} onClick={() => void handleAction(id, 'restore')}>
                    {pendingAction?.id === id && pendingAction.action === 'restore' ? 'กำลังกู้คืน…' : 'กู้คืน'}
                  </Button>
                  <Button type="button" variant="destructive" disabled={pendingAction !== null} onClick={() => {
                    // Render the document title before the dialog moves focus.
                    flushSync(() => setDeleteTarget({ id, title }));
                    confirmation.current?.showModal();
                  }}>
                    {pendingAction?.id === id && pendingAction.action === 'delete' ? 'กำลังลบ…' : 'ลบถาวร'}
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <dialog ref={confirmation} aria-labelledby="permanent-delete-title" aria-describedby="permanent-delete-description"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border bg-card p-6 text-card-foreground backdrop:bg-black/50">
        <h2 id="permanent-delete-title" className="text-lg font-semibold">ลบเอกสารถาวร</h2>
        <p id="permanent-delete-description" className="mt-2 break-words text-sm">
          เอกสาร “{deleteTarget?.title || 'เอกสารไม่มีชื่อ'}” และข้อมูลที่เกี่ยวข้องจะถูกลบและไม่สามารถกู้คืนได้
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" autoFocus onClick={() => confirmation.current?.close()}>ยกเลิก</Button>
          <Button type="button" variant="destructive" onClick={() => {
            confirmation.current?.close();
            if (deleteTarget) void handleAction(deleteTarget.id, 'delete');
          }}>ยืนยันการลบถาวร</Button>
        </div>
      </dialog>
    </AppShell>
  );
}
