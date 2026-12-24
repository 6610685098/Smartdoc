'use client';

import { useEffect, useRef, useState } from 'react';
import type { AnnouncementTemplateDto } from '@smartdoc/types';
import { AnnouncementForm } from './announcement-form';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Home } from 'lucide-react';
import { AppShell } from '@/components/app-shell/app-shell';
import { SelectTemplateButton } from '@/components/documents/select-template-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/hooks/use-auth';
import { ncsaTheme } from '@/styles/ncsa/theme';
import { createBlankDocument, DocumentsApiError, getAnnouncementTemplate } from '@/lib/documents-api';

const templateCardClassName = 'grid gap-6 p-6 sm:grid-cols-[224px_1fr] sm:gap-8';
const templatePreviewClassName = 'mx-auto aspect-[210/297] w-full max-w-56 rounded-md border border-border bg-card shadow-md';

export default function NewDocumentPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const creating = useRef(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<AnnouncementTemplateDto | null>();
  const [templateError, setTemplateError] = useState(false);
  const [templateAttempt, setTemplateAttempt] = useState(0);
  const [selected, setSelected] = useState<AnnouncementTemplateDto | null>(null);

  useEffect(() => {
    if (isLoading || !isAuthenticated) return;
    const controller = new AbortController();
    void getAnnouncementTemplate(controller.signal)
      .then((template) => { if (!controller.signal.aborted) setAnnouncement(template); })
      .catch(() => { if (!controller.signal.aborted) setTemplateError(true); });
    return () => controller.abort();
  }, [isAuthenticated, isLoading, templateAttempt]);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated, router]);

  async function handleCreateBlank() {
    if (creating.current) return;

    creating.current = true;
    setIsCreating(true);
    setCreateError(null);

    try {
      const { id } = await createBlankDocument();
      router.replace(`/documents/${encodeURIComponent(id)}`);
    } catch (error) {
      creating.current = false;
      setIsCreating(false);
      setCreateError(error instanceof DocumentsApiError
        ? error.message
        : 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่อีกครั้ง');
    }
  }

  if (isLoading || !isAuthenticated) {
    return (
      <div className={`flex min-h-screen items-center justify-center bg-background ${ncsaTheme}`} role="status">
        <p className="text-sm text-muted-foreground">กำลังตรวจสอบสิทธิ์การใช้งาน...</p>
      </div>
    );
  }

  const breadcrumb = (
    <nav aria-label="แถบนำทางตำแหน่ง" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <Link href="/" className="flex items-center gap-1.5 rounded-md transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <Home className="h-4 w-4" aria-hidden="true" />
        <span>หน้าหลัก</span>
      </Link>
      <span aria-hidden="true">/</span>
      <span className="font-bold text-foreground" aria-current="page">สร้างเอกสารใหม่</span>
    </nav>
  );

  return (
    <AppShell active="documents" title="สร้างเอกสารใหม่" breadcrumb={breadcrumb}>
      <div className="mx-auto max-w-4xl space-y-6">
        <header>
          <h1 className="text-2xl font-bold tracking-tight text-primary">สร้างเอกสารใหม่</h1>
          <ol aria-label="ขั้นตอนการสร้างเอกสาร" className="mt-5 flex items-center gap-4 text-sm">
            <li aria-current={selected ? undefined : 'step'} className="flex items-center gap-2 font-semibold text-primary">
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${selected ? 'bg-secondary text-secondary-foreground' : 'bg-accent text-accent-foreground'}`}>1</span>
              เลือกเทมเพลต
            </li>
            <li aria-current={selected ? 'step' : undefined} className={selected ? 'flex items-center gap-4 font-semibold text-primary' : 'flex items-center gap-4 text-muted-foreground'}>
              <span className="h-px w-8 bg-border sm:w-12" aria-hidden="true" />
              <span className="flex items-center gap-2">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-semibold ${selected ? 'bg-accent text-accent-foreground' : 'bg-secondary'}`}>2</span>
                กรอกข้อมูล
              </span>
            </li>
          </ol>
        </header>

        {selected ? (
          <AnnouncementForm
            template={selected}
            onBack={() => setSelected(null)}
            onCreated={(id) => router.replace(`/documents/${encodeURIComponent(id)}`)}
          />
        ) : (
          <section aria-label="เทมเพลตเอกสาร" className="space-y-6">
            {announcement && (
              <Card className={templateCardClassName}>
                <Image
                  src="/announcement-preview.png"
                  alt={`ตัวอย่างหน้าแรกของเทมเพลต${announcement.title}`}
                  width={448}
                  height={634}
                  loading="eager"
                  className={`${templatePreviewClassName} object-contain`}
                />
                <div className="flex flex-col items-start justify-center py-1">
                  <Badge variant="accent" className="rounded-md">{announcement.documentType.nameTh}</Badge>
                  <h2 className="mt-3 text-xl font-bold text-primary">{announcement.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {announcement.description || 'สร้างประกาศตามแบบมาตรฐาน โดยกรอกชื่อหน่วยงาน เรื่อง เนื้อหา วันที่ และข้อมูลผู้ลงนาม'}
                  </p>
                  <div className="mt-6">
                    <SelectTemplateButton templateTitle={announcement.title} disabled={isCreating} onClick={() => setSelected(announcement)} />
                  </div>
                </div>
              </Card>
            )}
            {!announcement && !templateError && (
              <p role="status" className="text-sm text-muted-foreground">
                {announcement === undefined ? 'กำลังโหลดเทมเพลตประกาศ...' : 'ยังไม่มีเทมเพลตประกาศให้เลือก'}
              </p>
            )}
            {templateError && (
              <div className="space-y-2">
                <p role="alert" className="text-sm text-destructive">โหลดเทมเพลตประกาศไม่สำเร็จ</p>
                <Button type="button" variant="outline" onClick={() => {
                  setTemplateError(false);
                  setTemplateAttempt((attempt) => attempt + 1);
                }}>ลองอีกครั้ง</Button>
              </div>
            )}
            <Card className={templateCardClassName}>
              <div
                role="img"
                aria-label="ตัวอย่างเอกสารเปล่า ยังไม่มีเนื้อหาหรือรูปแบบที่กำหนดไว้"
                className={templatePreviewClassName}
              />
              <div className="flex flex-col items-start justify-center py-1">
                <Badge variant="accent" className="rounded-md">เริ่มต้นใหม่</Badge>
                <h2 className="mt-3 text-xl font-bold text-primary">เอกสารเปล่า</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  เริ่มต้นเอกสารฉบับใหม่จากหน้ากระดาษเปล่า แล้วจัดวางเนื้อหาในแบบของคุณ
                </p>
                <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
                  <li>ไม่มีข้อความหรือเนื้อหาที่กำหนดไว้ล่วงหน้า</li>
                  <li>เหมาะสำหรับเริ่มร่างเอกสารด้วยตนเอง</li>
                </ul>
                <div className="mt-6 space-y-2">
                  <SelectTemplateButton
                    templateTitle="เอกสารเปล่า"
                    isCreating={isCreating}
                    onClick={handleCreateBlank}
                    aria-describedby={createError ? 'blank-document-error' : undefined}
                  />
                  {createError && (
                    <p id="blank-document-error" role="alert" className="text-sm text-destructive">
                      {createError}
                    </p>
                  )}
                </div>
              </div>
            </Card>
          </section>
        )}

        <Link href="/documents" className="inline-flex items-center gap-2 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          กลับไปเอกสารของฉัน
        </Link>
      </div>
    </AppShell>
  );
}
