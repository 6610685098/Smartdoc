'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Home, Trash2 } from 'lucide-react';
import type { DocumentDto } from '@smartdoc/types';
import { AppShell } from '@/components/app-shell/app-shell';
import { CreateAnnouncementLink } from '@/components/documents/create-announcement-link';
import { buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/documents/page-header';
import { LoadingState } from '@/components/documents/loading-state';
import { ErrorState } from '@/components/documents/error-state';
import { EmptyState } from '@/components/documents/empty-state';
import { listDocuments, moveDocumentToTrash, DocumentsApiError } from '@/lib/documents-api';
import { useAuth } from '@/hooks/use-auth';
import { DocumentList } from './_components/document-list';

export default function DocumentsPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const [documents, setDocuments] = useState<DocumentDto[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [trashPending, setTrashPending] = useState(false);
  const [trashMessage, setTrashMessage] = useState('');
  const [trashError, setTrashError] = useState('');

  async function handleMoveToTrash(id: string) {
    setTrashPending(true);
    setTrashMessage('');
    setTrashError('');
    try {
      await moveDocumentToTrash(id);
      setDocuments((current) => current.filter((document) => document.id !== id));
      setTrashMessage('ย้ายเอกสารไปถังขยะเรียบร้อยแล้ว');
    } catch (error) {
      setTrashError(error instanceof DocumentsApiError ? error.message : 'ย้ายเอกสารไปถังขยะไม่สำเร็จ กรุณาลองใหม่');
      if (error instanceof DocumentsApiError && (error.statusCode === 404 || error.statusCode === 409)) {
        await handleRetry();
      }
    } finally {
      setTrashPending(false);
    }
  }

  // Redirect to login if user is not authenticated
  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      router.replace('/login');
    }
  }, [isAuthLoading, isAuthenticated, router]);

  // Initial fetch effect with clean async lifecycle (avoids synchronous setState in effect body)
  useEffect(() => {
    if (!isAuthenticated) return;

    let ignore = false;

    listDocuments()
      .then((data) => {
        if (!ignore) {
          setDocuments(data);
          setIsLoadingDocs(false);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          if (err instanceof DocumentsApiError) {
            setErrorMessage(err.message);
          } else if (err instanceof Error) {
            setErrorMessage(err.message);
          } else {
            setErrorMessage('เกิดข้อผิดพลาดในการโหลดรายการเอกสาร กรุณาลองใหม่อีกครั้ง');
          }
          setIsLoadingDocs(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [isAuthenticated]);

  // Manual retry handler (invoked by user click, outside effect)
  const handleRetry = useCallback(async () => {
    try {
      setIsLoadingDocs(true);
      setErrorMessage(null);
      const data = await listDocuments();
      setDocuments(data);
    } catch (err: unknown) {
      if (err instanceof DocumentsApiError) {
        setErrorMessage(err.message);
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('เกิดข้อผิดพลาดในการโหลดรายการเอกสาร กรุณาลองใหม่อีกครั้ง');
      }
    } finally {
      setIsLoadingDocs(false);
    }
  }, []);

  // Combined loading indicator
  const isOverallLoading = isAuthLoading || (isLoadingDocs && !errorMessage && documents.length === 0);

  // Breadcrumb navigation back to Home (/)
  const breadcrumbNode = (
    <nav aria-label="แถบนำทางตำแหน่ง" className="flex items-center gap-2 text-sm text-muted-foreground">
      <Link
        href="/"
        className="flex items-center gap-1.5 font-medium hover:text-primary transition-colors"
      >
        <Home className="h-4 w-4" aria-hidden="true" />
        <span>หน้าหลัก</span>
      </Link>
      <span aria-hidden="true" className="text-muted-foreground/50">/</span>
      <span className="font-bold text-foreground" aria-current="page">
        เอกสารของฉัน
      </span>
    </nav>
  );

  return (
    <AppShell active="documents" title="เอกสารของฉัน" breadcrumb={breadcrumbNode}>
      <div className="space-y-6">
        {/* Page header and template selection entry point */}
        <PageHeader
          title="เอกสารของฉัน"
          description="รายการเอกสารราชการทั้งหมดของคุณในระบบสารบรรณ"
          badge={
            isOverallLoading ? (
              <Badge variant="outline" className="text-xs animate-pulse">
                กำลังโหลด...
              </Badge>
            ) : errorMessage ? null : (
              <Badge
                variant="secondary"
                className="px-2.5 py-0.5 text-xs font-semibold"
                aria-label={`จำนวนเอกสารทั้งหมด ${documents.length} รายการ`}
              >
                {documents.length} รายการ
              </Badge>
            )
          }
          action={
            <>
              <Link href="/documents/trash" className={buttonVariants({ variant: 'outline' })}>
                <Trash2 aria-hidden="true" /> ถังขยะ
              </Link>
              <CreateAnnouncementLink />
            </>
          }
        />

        <div role="status" className={trashMessage ? 'text-sm' : 'sr-only'}>{trashMessage}</div>
        {trashError && <p role="alert" className="text-sm text-destructive">{trashError}</p>}

        {/* Content States: Loading, Error, Empty, and Populated List */}
        {isOverallLoading ? (
          <LoadingState count={4} message="กำลังโหลดรายการเอกสารของคุณ..." />
        ) : errorMessage ? (
          <ErrorState message={errorMessage} onRetry={handleRetry} />
        ) : documents.length === 0 ? (
          <EmptyState
            title="ยังไม่มีเอกสารในระบบ"
            description="เริ่มสร้างเอกสารฉบับแรกของคุณได้เลย"
            showCreateButton={true}
          />
        ) : (
          <DocumentList documents={documents} onMoveToTrash={handleMoveToTrash} trashPending={trashPending} />
        )}
      </div>
    </AppShell>
  );
}
