'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DocumentDto } from '@smartdoc/types';
import { listDocuments, DocumentsApiError } from '@/lib/documents-api';
import { DocumentCard } from '@/components/documents/document-card';
import { LoadingState } from '@/components/documents/loading-state';
import { ErrorState } from '@/components/documents/error-state';
import { EmptyState } from '@/components/documents/empty-state';

export function RecentAnnouncements() {
  const [documents, setDocuments] = useState<DocumentDto[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const handleRetry = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const data = await listDocuments();
        if (active) {
          setDocuments(data);
          setError(null);
        }
      } catch (err: unknown) {
        console.error('Error fetching recent announcements:', err);
        if (active) {
          if (err instanceof DocumentsApiError) {
            setError(err.message);
          } else if (err instanceof Error) {
            setError(err.message);
          } else {
            setError('เกิดข้อผิดพลาดในการโหลดรายการเอกสาร กรุณาลองใหม่อีกครั้ง');
          }
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [reloadKey]);

  // Sort by updatedAt or createdAt descending
  const sortedDocuments = useMemo(() => {
    return [...documents].sort((a, b) => {
      const timeA = new Date(a.updatedAt || a.createdAt).getTime();
      const timeB = new Date(b.updatedAt || b.createdAt).getTime();
      return timeB - timeA;
    });
  }, [documents]);

  return (
    <section id="recent-announcements" aria-label="เอกสารล่าสุด" className="space-y-4">
      {/* Section Header */}
      <div className="flex items-baseline justify-between">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          เอกสารล่าสุด
        </h2>
        {!isLoading && !error && (
          <span className="text-xs sm:text-sm text-muted-foreground font-medium">
            {documents.length} รายการ
          </span>
        )}
      </div>

      {/* Content States */}
      {isLoading && (
        <LoadingState count={3} message="กำลังโหลดเอกสาร..." />
      )}

      {!isLoading && error && (
        <ErrorState message={error} onRetry={handleRetry} />
      )}

      {!isLoading && !error && sortedDocuments.length === 0 && (
        <EmptyState
          title="ยังไม่มีเอกสาร"
          description="เริ่มสร้างเอกสารฉบับแรกของคุณได้เลย"
          showCreateButton={true}
        />
      )}

      {!isLoading && !error && sortedDocuments.length > 0 && (
        <ul role="list" className="space-y-3" aria-label="รายการเอกสารล่าสุด">
          {sortedDocuments.map((doc) => (
            <li key={doc.id}>
              <DocumentCard document={doc} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
