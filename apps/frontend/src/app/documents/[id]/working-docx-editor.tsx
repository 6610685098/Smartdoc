'use client';

import { useEffect, useRef, useState } from 'react';
import { DocxEditor, type DocxEditorRef } from '@docx-editor.dev/react';
import '@docx-editor.dev/react/styles.css';
import { PanelRight, Save, X } from 'lucide-react';
import type { DocumentDto } from '@smartdoc/types';
import { AppShell } from '@/components/app-shell/app-shell';
import { ExportDocumentMenu } from '@/components/documents/export-document-button';
import { Button } from '@/components/ui/button';
import { DocumentsApiError, saveWorkingDocx } from '@/lib/documents-api';
import { cn } from '@/lib/utils';
import { sarabunFonts } from './sarabun-fonts';

export default function WorkingDocxEditor({ detail, source }: { detail: DocumentDto; source: ArrayBuffer }) {
  const editor = useRef<DocxEditorRef>(null);
  const saving = useRef(false);
  const revision = useRef(detail.editorRevision);
  const [title, setTitle] = useState(detail.title);
  const [isReady, setIsReady] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isAgentPanelOpen, setIsAgentPanelOpen] = useState(true);
  const [isAgentDrawerOpen, setIsAgentDrawerOpen] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const editable = detail.status === 'DRAFT';

  async function readEditorDocx() {
    const docx = await editor.current?.save();
    if (!docx) throw new Error('Editor did not return a document');
    return docx;
  }

  async function getExportSource() {
    setMessage(null);
    return { docx: await readEditorDocx() };
  }

  async function save() {
    if (!editable || !isReady || saving.current) return;
    saving.current = true;
    setIsSaving(true);
    setMessage(null);
    try {
      const bytes = await readEditorDocx();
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
    <AppShell active="documents" layout="editor" editorControls={(
      <>
        <input aria-label="ชื่อเอกสาร" title={title} value={title}
          onChange={(event) => { setTitle(event.target.value); setMessage(null); }}
          maxLength={500} readOnly={!editable} disabled={isSaving}
          className="min-w-0 w-full max-w-lg flex-1 rounded-md border border-transparent px-2 py-1.5 text-sm font-semibold text-foreground hover:border-border focus:border-ring focus:outline-none sm:px-3 sm:text-base" />
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          {editable && (
            <Button type="button" size="sm" className="max-sm:w-8 max-sm:px-0" disabled={!isReady || isSaving} onClick={save}
              aria-label={isSaving ? 'กำลังบันทึกเอกสาร' : 'บันทึกเอกสาร'} title="บันทึกเอกสาร">
              <Save className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">{isSaving ? 'กำลังบันทึก…' : 'บันทึก'}</span>
            </Button>
          )}
          <ExportDocumentMenu id={detail.id} title={title} disabled={!isReady || isSaving}
            onError={(text) => setMessage({ error: true, text })} getSource={getExportSource} />
          <Button type="button" variant={isAgentPanelOpen ? 'secondary' : 'ghost'} size="sm" className="hidden lg:inline-flex"
            aria-expanded={isAgentPanelOpen} aria-controls="editor-agent-panel"
            onClick={() => setIsAgentPanelOpen((current) => !current)}>
            <PanelRight className="size-4" aria-hidden="true" />
            Agent
          </Button>
          <Button type="button" variant="ghost" size="sm" className="max-sm:w-8 max-sm:px-0 lg:hidden"
            aria-haspopup="dialog" aria-label="Agent" title="Agent" onClick={() => setIsAgentDrawerOpen(true)}>
            <PanelRight className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Agent</span>
          </Button>
        </div>
      </>
    )}>
      <div className="flex h-full min-w-0">
        <section aria-label="ตัวแก้ไขเอกสาร" className="flex min-w-0 flex-1 flex-col bg-background">
          {message && (
            <p role={message.error ? 'alert' : 'status'}
              className={`shrink-0 border-b px-3 py-2 text-sm sm:px-4 ${message.error ? 'bg-destructive-soft text-destructive' : 'bg-card text-muted-foreground'}`}>
              {message.text}
            </p>
          )}
          {/* Keep the packaged menu while Smartdoc renders the document title in its header. */}
          <div className="min-h-0 min-w-0 flex-1 overflow-hidden [&_span:has(+.docx-menubar)]:hidden">
            <DocxEditor ref={editor} document={source} title={title} fonts={sarabunFonts} mode={editable ? 'edit' : 'view'} onSave={save}
              onReady={() => setIsReady(true)}
              onChange={() => setMessage((current) => current?.error ? current : null)} />
          </div>
        </section>
        <aside id="editor-agent-panel" aria-labelledby="editor-agent-title" hidden={!isAgentPanelOpen}
          className={cn('hidden w-64 shrink-0 overflow-y-auto border-l border-border bg-card xl:w-72',
            isAgentPanelOpen && 'lg:block')}>
          <AgentPanelContent titleId="editor-agent-title" />
        </aside>
      </div>
      {isAgentDrawerOpen && <AgentDrawer onClose={() => setIsAgentDrawerOpen(false)} />}
    </AppShell>
  );
}

function AgentPanelContent({ titleId, onClose }: { titleId: string; onClose?: () => void }) {
  return (
    <>
      <div className="flex h-12 items-center justify-between border-b border-border px-4">
        <h2 id={titleId} className="text-sm font-semibold">Agent</h2>
        {onClose && (
          <Button type="button" size="icon" variant="ghost" onClick={onClose} aria-label="ปิดแผง Agent">
            <X className="size-4" aria-hidden="true" />
          </Button>
        )}
      </div>
      <p className="p-4 text-sm text-muted-foreground">ฟีเจอร์ Agent กำลังจะมา</p>
    </>
  );
}

function AgentDrawer({ onClose }: { onClose: () => void }) {
  const drawer = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = drawer.current;
    if (!dialog) return;
    dialog.showModal();
    const desktop = window.matchMedia('(min-width: 64rem)');
    const closeOnDesktop = () => { if (desktop.matches) dialog.close(); };
    closeOnDesktop();
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  return (
    <dialog ref={drawer} onClose={onClose} aria-labelledby="editor-agent-drawer-title"
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-80 max-w-[85vw] overflow-y-auto border-l border-border bg-card text-foreground shadow-xl backdrop:bg-foreground/30">
      <AgentPanelContent titleId="editor-agent-drawer-title" onClose={() => drawer.current?.close()} />
    </dialog>
  );
}
