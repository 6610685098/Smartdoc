'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { DocumentDto } from '@smartdoc/types';
import { AppShell } from '@/components/app-shell/app-shell';
import { ErrorState } from '@/components/documents/error-state';
import { useAuth } from '@/hooks/use-auth';
import { DocumentsApiError, getDocument, getWorkingDocx } from '@/lib/documents-api';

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

const WorkingDocxEditor = dynamic(() => import('./working-docx-editor'), {
  ssr: false,
  loading: () => <p role="status">กำลังเปิดตัวแก้ไขเอกสาร...</p>,
});

function DocumentEditor({ id }: { id: string }) {
  const [loaded, setLoaded] = useState<{ detail: DocumentDto; source: ArrayBuffer } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const detail = await getDocument(id, controller.signal);
        const source = await getWorkingDocx(id, detail.editorRevision, controller.signal);
        if (!controller.signal.aborted) setLoaded({ detail, source });
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof DocumentsApiError ? err.message : 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่อีกครั้ง');
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [id, attempt]);

  if (error) {
    return <ErrorState message={error} onRetry={() => { setError(null); setAttempt((current) => current + 1); }} />;
  }

  if (!loaded) return <p className="text-sm text-muted-foreground" role="status">กำลังโหลดเอกสาร...</p>;

  return <WorkingDocxEditor detail={loaded.detail} source={loaded.source} />;
}
