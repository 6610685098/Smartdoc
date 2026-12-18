'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Home, Trash2 } from 'lucide-react';
import type { DocumentDto, DocumentStatus } from '@smartdoc/types';
import { AppShell } from '@/components/app-shell/app-shell';
import { CreateAnnouncementLink } from '@/components/documents/create-announcement-link';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/documents/page-header';
import { LoadingState } from '@/components/documents/loading-state';
import { ErrorState } from '@/components/documents/error-state';
import { EmptyState } from '@/components/documents/empty-state';
import { documentStatusConfig } from '@/components/documents/document-status-badge';
import { listDocuments, listTrashedDocuments, moveDocumentToTrash, DocumentsApiError } from '@/lib/documents-api';
import { useAuth } from '@/hooks/use-auth';
import { DocumentList } from './_components/document-list';

const DOCUMENTS_PER_PAGE = 6;
const PAGES_PER_GROUP = 3;
const thaiTitleCollator = new Intl.Collator('th-TH');
const untitledDocumentName = 'เอกสารไม่มีชื่อ';
const filterStatuses = ['DRAFT', 'FINAL', 'ARCHIVED'] as const satisfies readonly DocumentStatus[];
const filterControlClass = 'rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

const documentSortOptions = [
  { value: 'recent', label: 'แก้ไขล่าสุด' },
  { value: 'oldest', label: 'แก้ไขเก่าสุด' },
  { value: 'title-asc', label: 'ชื่อตามลำดับอักษร' },
  { value: 'title-desc', label: 'ชื่อย้อนลำดับอักษร' },
] as const;

type DocumentSort = (typeof documentSortOptions)[number]['value'];

function compareDocumentTitles(left: DocumentDto, right: DocumentDto) {
  return thaiTitleCollator.compare(left.title || untitledDocumentName, right.title || untitledDocumentName);
}

const compareDocuments: Record<DocumentSort, (left: DocumentDto, right: DocumentDto) => number> = {
  recent: (left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt),
  oldest: (left, right) => Date.parse(left.updatedAt) - Date.parse(right.updatedAt),
  'title-asc': compareDocumentTitles,
  'title-desc': (left, right) => compareDocumentTitles(right, left),
};

export default function DocumentsPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const [documents, setDocuments] = useState<DocumentDto[]>([]);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<DocumentSort>('recent');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<(typeof filterStatuses)[number] | ''>('');
  const [selectedIds, setSelectedIds] = useState(() => new Set<string>());
  const searchInput = useRef<HTMLInputElement>(null);
  const matchingDocuments = useMemo(() => {
    const query = search.trim().normalize('NFKC').toLowerCase();
    return documents
      .filter((document) => (
        (!status || document.status === status) &&
        (document.title || untitledDocumentName).normalize('NFKC').toLowerCase().includes(query)
      ))
      .sort((left, right) => compareDocuments[sort](left, right) || left.id.localeCompare(right.id));
  }, [documents, search, status, sort]);
  const pageStart = useRef<HTMLDivElement>(null);
  const listStart = useRef<HTMLDivElement>(null);
  const pageCount = Math.max(1, Math.ceil(matchingDocuments.length / DOCUMENTS_PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  if (page !== currentPage) setPage(currentPage);
  const firstPageInGroup = Math.floor((currentPage - 1) / PAGES_PER_GROUP) * PAGES_PER_GROUP + 1;
  const lastPageInGroup = Math.min(firstPageInGroup + PAGES_PER_GROUP - 1, pageCount);
  const groupPages = Array.from(
    { length: lastPageInGroup - firstPageInGroup + 1 },
    (_, index) => firstPageInGroup + index,
  );
  const firstIndex = (currentPage - 1) * DOCUMENTS_PER_PAGE;
  // shortcut: paginate the loaded list, switch to API pagination if fetching all documents becomes slow.
  const visibleDocuments = matchingDocuments.slice(firstIndex, firstIndex + DOCUMENTS_PER_PAGE);
  const selectedOnPage = visibleDocuments.filter((document) => selectedIds.has(document.id)).length;
  const allOnPageSelected = visibleDocuments.length > 0 && selectedOnPage === visibleDocuments.length;
  const [isLoadingDocs, setIsLoadingDocs] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [trashPending, setTrashPending] = useState(false);
  const trashInFlight = useRef(false);
  const [bulkTrashOpen, setBulkTrashOpen] = useState(false);
  const bulkTrashTrigger = useRef<HTMLButtonElement>(null);
  const selectedDocuments = documents.filter((document) => selectedIds.has(document.id));
  const [trashMessage, setTrashMessage] = useState('');
  const [trashError, setTrashError] = useState('');

  function updateSelection(ids: string[], selected: boolean) {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      for (const id of ids) {
        if (selected) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  async function handleMoveToTrash(ids: string[], bulk = false) {
    if (trashInFlight.current || ids.length === 0) return;

    trashInFlight.current = true;
    setTrashPending(true);
    setTrashMessage('');
    setTrashError('');
    try {
      const moved = new Set<string>();
      const failed = new Map<string, unknown>();
      for (const id of ids) {
        try {
          await moveDocumentToTrash(id);
          moved.add(id);
        } catch (error) {
          failed.set(id, error);
        }
      }

      const possiblyTrashed = [...failed].filter(([, error]) => (
        error instanceof DocumentsApiError && (error.statusCode === 404 || error.statusCode === 409)
      ));
      const alreadyTrashed = new Set<string>();
      const unavailable = new Set<string>();
      if (possiblyTrashed.length > 0) {
        try {
          const trash = new Set((await listTrashedDocuments()).map((document) => document.id));
          for (const [id] of possiblyTrashed) {
            if (trash.has(id)) alreadyTrashed.add(id);
          }
          const missing = possiblyTrashed.filter(([id, error]) => (
            !alreadyTrashed.has(id) && error instanceof DocumentsApiError && error.statusCode === 404
          ));
          if (missing.length > 0) {
            const active = new Set((await listDocuments()).map((document) => document.id));
            for (const [id] of missing) {
              if (!active.has(id)) unavailable.add(id);
            }
          }
        } catch {
          // Keep unverified entries available for retry.
        }
      }

      const removed = new Set([...moved, ...alreadyTrashed, ...unavailable]);
      setDocuments((current) => current.filter((document) => !removed.has(document.id)));
      updateSelection([...removed], false);

      const summary = [];
      if (moved.size) {
        summary.push(bulk ? `ย้ายไปถังขยะแล้ว ${moved.size} รายการ` : 'ย้ายเอกสารไปถังขยะเรียบร้อยแล้ว');
      }
      if (alreadyTrashed.size) summary.push(`อยู่ในถังขยะแล้ว ${alreadyTrashed.size} รายการ`);
      if (unavailable.size) summary.push(`ไม่พบเอกสารในรายการแล้ว ${unavailable.size} รายการ`);
      setTrashMessage(summary.join(' · '));

      const retryCount = failed.size - alreadyTrashed.size - unavailable.size;
      if (retryCount > 0) {
        const singleError = failed.get(ids[0]);
        setTrashError(bulk
          ? `ย้ายไม่สำเร็จ ${retryCount} รายการ กรุณาลองใหม่`
          : singleError instanceof DocumentsApiError
            ? singleError.message
            : 'ย้ายเอกสารไปถังขยะไม่สำเร็จ กรุณาลองใหม่');
      }
    } finally {
      trashInFlight.current = false;
      setTrashPending(false);
      if (bulk) setBulkTrashOpen(false);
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
      setSelectedIds((previous) => new Set(data.filter((document) => previous.has(document.id)).map((document) => document.id)));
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

  function changePage(nextPage: number) {
    setPage(nextPage);
    listStart.current?.focus({ preventScroll: true });
    listStart.current?.scrollIntoView({ block: 'start' });
  }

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
      <div ref={pageStart} tabIndex={-1} className="space-y-6">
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
          <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex min-w-0 flex-[1_1_14rem] flex-col gap-1.5 text-sm font-medium">
                ค้นหาจากชื่อเอกสาร
                <input
                  ref={searchInput}
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.currentTarget.value);
                    setPage(1);
                  }}
                  className={filterControlClass}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                สถานะ
                <select
                  value={status}
                  onChange={(event) => {
                    setStatus(event.currentTarget.value as typeof status);
                    setPage(1);
                  }}
                  className={filterControlClass}
                >
                  <option value="">ทุกสถานะ</option>
                  {filterStatuses.map((value) => (
                    <option key={value} value={value}>{documentStatusConfig[value].label}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                เรียงตาม
                <select
                  value={sort}
                  onChange={(event) => {
                    setSort(event.currentTarget.value as DocumentSort);
                    setPage(1);
                  }}
                  className={filterControlClass}
                >
                  {documentSortOptions.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {visibleDocuments.length > 0 && (
                <label className="flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    ref={(input) => {
                      if (input) input.indeterminate = selectedOnPage > 0 && !allOnPageSelected;
                    }}
                    onChange={(event) => updateSelection(visibleDocuments.map((document) => document.id), event.currentTarget.checked)}
                    className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  />
                  เลือกทั้งหมดในหน้านี้
                </label>
              )}
              <span role="status">เลือกแล้ว {selectedIds.size} รายการ</span>
              <Button type="button" variant="outline" size="sm" disabled={selectedIds.size === 0} onClick={() => setSelectedIds(new Set())}>
                ล้างการเลือก
              </Button>
              <AlertDialog open={bulkTrashOpen} onOpenChange={(open) => {
                if (!trashInFlight.current) setBulkTrashOpen(open);
              }}>
                <AlertDialogTrigger asChild>
                  <Button ref={bulkTrashTrigger} type="button" variant="outline" size="sm" disabled={selectedDocuments.length === 0 || trashPending}>
                    <Trash2 aria-hidden="true" /> ย้ายรายการที่เลือกไปถังขยะ
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent
                  className="w-[calc(100%-2rem)] rounded-lg"
                  onCloseAutoFocus={(event) => {
                    if (!bulkTrashTrigger.current || bulkTrashTrigger.current.disabled) {
                      event.preventDefault();
                      (listStart.current ?? pageStart.current)?.focus();
                    }
                  }}
                >
                  <AlertDialogHeader>
                    <AlertDialogTitle>ย้ายเอกสาร {selectedDocuments.length} รายการไปถังขยะ</AlertDialogTitle>
                    <AlertDialogDescription>
                      คุณสามารถกู้คืนเอกสารเหล่านี้จากถังขยะได้
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <ul className="max-h-[40dvh] list-disc space-y-1 overflow-y-auto rounded-md border py-3 pl-8 pr-4 text-sm wrap-anywhere" tabIndex={0} aria-label="เอกสารที่เลือก">
                    {selectedDocuments.map((document) => (
                      <li key={document.id}>{document.title || untitledDocumentName}</li>
                    ))}
                  </ul>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={trashPending}>ยกเลิก</AlertDialogCancel>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={trashPending}
                      onClick={() => void handleMoveToTrash(selectedDocuments.map((document) => document.id), true)}
                    >
                      {trashPending ? 'กำลังย้ายไปถังขยะ…' : 'ยืนยันย้ายไปถังขยะ'}
                    </Button>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
            {matchingDocuments.length === 0 ? (
              <Card className="flex flex-col items-center gap-3 border-dashed p-8 text-center">
                <p className="font-semibold">ไม่พบเอกสาร</p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSearch('');
                    setStatus('');
                    setPage(1);
                    searchInput.current?.focus();
                  }}
                >
                  ล้างการค้นหาและตัวกรอง
                </Button>
              </Card>
            ) : (
              <div ref={listStart} tabIndex={-1} role="region" aria-label="รายการเอกสารในหน้านี้" className="space-y-4">
                <DocumentList
                  documents={visibleDocuments}
                  selectedIds={selectedIds}
                  onSelect={(id, selected) => updateSelection([id], selected)}
                  onMoveToTrash={(id) => void handleMoveToTrash([id])}
                  trashPending={trashPending}
                />
                {pageCount > 1 && (
                  <Pagination aria-label="แบ่งหน้าเอกสาร">
                    <span role="status" className="sr-only">หน้า {currentPage} จาก {pageCount}</span>
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious disabled={currentPage === 1} onClick={() => changePage(currentPage - 1)} />
                      </PaginationItem>
                      {firstPageInGroup > 1 && (
                        <>
                          <PaginationItem>
                            <PaginationLink aria-label="หน้า 1" onClick={() => changePage(1)}>1</PaginationLink>
                          </PaginationItem>
                          <PaginationItem><PaginationEllipsis /></PaginationItem>
                        </>
                      )}
                      {groupPages.map((pageNumber) => (
                        <PaginationItem key={pageNumber}>
                          <PaginationLink
                            aria-label={`หน้า ${pageNumber}`}
                            isActive={pageNumber === currentPage}
                            onClick={() => changePage(pageNumber)}
                          >
                            {pageNumber}
                          </PaginationLink>
                        </PaginationItem>
                      ))}
                      {lastPageInGroup < pageCount && (
                        <PaginationItem><PaginationEllipsis /></PaginationItem>
                      )}
                      <PaginationItem>
                        <PaginationNext disabled={currentPage === pageCount} onClick={() => changePage(currentPage + 1)} />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
