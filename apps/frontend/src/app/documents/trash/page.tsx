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
const checkboxClassName = 'size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

export default function TrashPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [documents, setDocuments] = useState<TrashedDocument[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [selectedIds, setSelectedIds] = useState(() => new Set<string>());
  const [pendingAction, setPendingAction] = useState<{ id: string | null; action: 'restore' | 'delete' } | null>(null);
  const actionInFlight = useRef(false);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ ids: string[]; label: string } | null>(null);
  const confirmation = useRef<HTMLDialogElement>(null);
  const allSelected = documents !== null && documents.length > 0 && selectedIds.size === documents.length;
  const statusMessage = pendingAction?.action === 'delete' ? 'กำลังลบเอกสารถาวร…' : actionMessage;

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();
    listTrashedDocuments(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setDocuments(items);
          setSelectedIds((previous) => new Set(items.filter(({ id }) => previous.has(id)).map(({ id }) => id)));
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof DocumentsApiError ? error.message : 'โหลดรายการในถังขยะไม่สำเร็จ');
        }
      });
    return () => controller.abort();
  }, [isAuthenticated, loadAttempt]);

  function confirmDelete(ids: string[], label: string) {
    // Render the confirmation text before the dialog moves focus.
    flushSync(() => setDeleteTarget({ ids, label }));
    confirmation.current?.showModal();
  }

  async function handleAction(ids: string[], action: 'restore' | 'delete') {
    if (actionInFlight.current || ids.length === 0) return;

    actionInFlight.current = true;
    const deleting = action === 'delete';
    setPendingAction({ id: ids.length === 1 ? ids[0] : null, action });
    setActionMessage('');
    setActionError('');
    const completed = new Set<string>();
    let firstError: unknown;
    let reloadTrash = false;
    try {
      // shortcut: reuse the per-document API, add a batch endpoint if large trash lists are slow.
      for (const id of ids) {
        try {
          await (deleting ? deleteDocumentPermanently(id) : restoreDocument(id));
          completed.add(id);
        } catch (error) {
          firstError ??= error;
          if (error instanceof DocumentsApiError && (error.statusCode === 404 || error.statusCode === 409)) {
            reloadTrash = true;
          }
        }
      }

      if (completed.size > 0) {
        setDocuments((current) => current?.filter(({ id }) => !completed.has(id)) ?? null);
        setSelectedIds((previous) => new Set([...previous].filter((id) => !completed.has(id))));
        setActionMessage(deleting ? `ลบเอกสารถาวรแล้ว ${completed.size} รายการ` : 'กู้คืนเอกสารเรียบร้อยแล้ว');
      }

      const failedCount = ids.length - completed.size;
      if (failedCount > 0) {
        const fallback = deleting ? `ลบเอกสารถาวรไม่สำเร็จ ${failedCount} รายการ กรุณาลองใหม่` : 'กู้คืนเอกสารไม่สำเร็จ กรุณาลองใหม่';
        setActionError(ids.length === 1 && firstError instanceof DocumentsApiError ? firstError.message : fallback);
      }

      if (reloadTrash) {
        setDocuments(null);
        setLoadAttempt((current) => current + 1);
      }
    } finally {
      actionInFlight.current = false;
      setPendingAction(null);
    }
  }

  return (
    <AppShell active="documents" title="ถังขยะ">
      <PageHeader title="ถังขยะ" action={<Link href="/documents" className={buttonVariants({ variant: 'outline' })}>เอกสารของฉัน</Link>} />
      <div role="status" className={statusMessage ? 'mb-4 text-sm' : 'sr-only'}>{statusMessage}</div>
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
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className={checkboxClassName}
                checked={allSelected}
                disabled={pendingAction !== null}
                ref={(input) => {
                  if (input) input.indeterminate = selectedIds.size > 0 && !allSelected;
                }}
                onChange={(event) => setSelectedIds(new Set(event.currentTarget.checked ? documents.map(({ id }) => id) : []))}
              />
              เลือกทั้งหมด
            </label>
            <span role="status" className="text-sm text-muted-foreground">เลือกแล้ว {selectedIds.size} รายการ</span>
            <div className="flex flex-wrap gap-2 sm:ml-auto">
              <Button type="button" variant="outline" disabled={pendingAction !== null || selectedIds.size === 0}
                onClick={() => confirmDelete([...selectedIds], `เอกสารที่เลือก ${selectedIds.size} รายการ`)}>
                ลบที่เลือก
              </Button>
              <Button type="button" variant="destructive" disabled={pendingAction !== null}
                onClick={() => confirmDelete(documents.map(({ id }) => id), `เอกสารทั้งหมดในถังขยะ ${documents.length} รายการ`)}>
                ลบทั้งหมด
              </Button>
            </div>
          </div>
          <ul className="space-y-3">
            {documents.map(({ id, title, deletedAt }) => (
              <li key={id}>
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                  <div className="flex min-w-0 items-center gap-3">
                    <label className="relative flex size-4 shrink-0 cursor-pointer has-disabled:cursor-default after:absolute after:-inset-x-3 after:-inset-y-5">
                      <input
                        type="checkbox"
                        aria-label={`เลือกเอกสาร ${title || 'เอกสารไม่มีชื่อ'}`}
                        className={checkboxClassName}
                        checked={selectedIds.has(id)}
                        disabled={pendingAction !== null}
                        onChange={(event) => {
                          const checked = event.currentTarget.checked;
                          setSelectedIds((previous) => {
                            const next = new Set(previous);
                            if (checked) next.add(id);
                            else next.delete(id);
                            return next;
                          });
                        }}
                      />
                    </label>
                    <div className="min-w-0">
                      <h2 className="break-words font-semibold">{title || 'เอกสารไม่มีชื่อ'}</h2>
                      <p className="text-sm text-muted-foreground">ย้ายไปถังขยะ <time dateTime={deletedAt}>{deletionDate.format(new Date(deletedAt))}</time></p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" disabled={pendingAction !== null} onClick={() => void handleAction([id], 'restore')}>
                      {pendingAction?.id === id && pendingAction.action === 'restore' ? 'กำลังกู้คืน…' : 'กู้คืน'}
                    </Button>
                    <Button type="button" variant="destructive" disabled={pendingAction !== null}
                      onClick={() => confirmDelete([id], `เอกสาร “${title || 'เอกสารไม่มีชื่อ'}”`)}>
                      {pendingAction?.id === id && pendingAction.action === 'delete' ? 'กำลังลบ…' : 'ลบถาวร'}
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
      <dialog ref={confirmation} aria-labelledby="permanent-delete-title" aria-describedby="permanent-delete-description"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border bg-card p-6 text-card-foreground backdrop:bg-black/50">
        <h2 id="permanent-delete-title" className="text-lg font-semibold">ลบเอกสารถาวร</h2>
        <p id="permanent-delete-description" className="mt-2 break-words text-sm">
          {deleteTarget?.label} และข้อมูลที่เกี่ยวข้องจะถูกลบและไม่สามารถกู้คืนได้
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" autoFocus onClick={() => confirmation.current?.close()}>ยกเลิก</Button>
          <Button type="button" variant="destructive" onClick={() => {
            confirmation.current?.close();
            if (deleteTarget) void handleAction(deleteTarget.ids, 'delete');
          }}>ยืนยันการลบถาวร</Button>
        </div>
      </dialog>
    </AppShell>
  );
}
