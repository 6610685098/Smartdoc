'use client';

import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { DocxEditor, useTranslation, type DocxEditorRef } from '@docx-editor.dev/react';
import '@docx-editor.dev/react/styles.css';
import { Check, LoaderCircle, PanelRightClose, PanelRightOpen, Save, X } from 'lucide-react';
import type { DocumentDto } from '@smartdoc/types';
import { AppShell } from '@/components/app-shell/app-shell';
import { ExportDocumentMenu } from '@/components/documents/export-document-button';
import { Button } from '@/components/ui/button';
import { DocumentsApiError, saveDocumentTitle, saveWorkingDocx } from '@/lib/documents-api';
import { cn } from '@/lib/utils';
import { sarabunFonts } from './sarabun-fonts';
import styles from './working-docx-editor.module.css';

export default function WorkingDocxEditor({ detail, source }: { detail: DocumentDto; source: ArrayBuffer }) {
  const editor = useRef<DocxEditorRef>(null);
  const saving = useRef(false);
  const revision = useRef(detail.editorRevision);
  const savedTitle = useRef(detail.title);
  const pendingTitleSave = useRef(Promise.resolve());
  const [title, setTitle] = useState(detail.title);
  const [menuHost, setMenuHost] = useState<HTMLDivElement | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [isAgentPanelOpen, setIsAgentPanelOpen] = useState(true);
  const [isAgentDrawerOpen, setIsAgentDrawerOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const editable = detail.status === 'DRAFT';
  const isSaving = saveStatus === 'saving';
  const isSaved = saveStatus === 'saved';
  const SaveIcon = isSaved ? Check : isSaving ? LoaderCircle : Save;
  const AgentPanelIcon = isAgentPanelOpen ? PanelRightClose : PanelRightOpen;
  const agentPanelLabel = isAgentPanelOpen ? 'พับแผงด้านขวา' : 'เปิดแผงด้านขวา';

  useEffect(() => {
    if (!isSaved) return;
    const timeout = window.setTimeout(() => setSaveStatus('idle'), 2000);
    return () => window.clearTimeout(timeout);
  }, [isSaved]);

  function clearSaveConfirmation() {
    setSaveStatus((current) => current === 'saved' ? 'idle' : current);
  }

  async function readEditorDocx() {
    const docx = await editor.current?.save();
    if (!docx) throw new Error('Editor did not return a document');
    return docx;
  }

  async function getExportSource() {
    setErrorMessage(null);
    return { docx: await readEditorDocx() };
  }

  function rename(value: string) {
    if (!editable || saving.current) return;
    pendingTitleSave.current = pendingTitleSave.current.then(async () => {
      const nextTitle = value.trim() || savedTitle.current;
      setTitle((current) => current === value ? nextTitle : current);
      if (nextTitle === savedTitle.current) return;
      try {
        revision.current = await saveDocumentTitle(detail.id, revision.current, nextTitle);
        savedTitle.current = nextTitle;
        setErrorMessage(null);
      } catch (error) {
        setErrorMessage(error instanceof DocumentsApiError ? error.message : 'บันทึกชื่อเอกสารไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      }
    });
  }

  async function save() {
    if (!editable || !isReady || saving.current) return;
    saving.current = true;
    setSaveStatus('saving');
    setErrorMessage(null);
    try {
      await pendingTitleSave.current;
      setErrorMessage(null);
      const nextTitle = title.trim() || savedTitle.current;
      const bytes = await readEditorDocx();
      revision.current = await saveWorkingDocx(detail.id, revision.current, nextTitle, bytes);
      savedTitle.current = nextTitle;
      setTitle(nextTitle);
      setSaveStatus('saved');
    } catch (error) {
      setSaveStatus('idle');
      setErrorMessage(error instanceof DocumentsApiError ? error.message : 'บันทึกเอกสารไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      saving.current = false;
    }
  }

  const saveFromShortcut = useEffectEvent(() => { void save(); });

  useEffect(() => {
    if (!editable) return;

    function handleSaveShortcut(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey ||
          event.isComposing || event.code !== 'KeyS') return;

      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) saveFromShortcut();
    }

    window.addEventListener('keydown', handleSaveShortcut, true);
    return () => window.removeEventListener('keydown', handleSaveShortcut, true);
  }, [editable]);

  function handleHistoryShortcut(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!editable || !isReady || !event.ctrlKey || event.altKey || event.metaKey ||
        event.shiftKey || event.nativeEvent.isComposing) return;
    if (event.code !== 'KeyZ' && event.code !== 'KeyY') return;
    if (!(event.target instanceof Element) ||
        !event.target.closest('[contenteditable], input, textarea, select')?.matches('.docx-pages')) return;

    event.preventDefault();
    event.stopPropagation();
    editor.current?.exec({ type: event.code === 'KeyZ' ? 'undo' : 'redo' });
  }

  return (
    <AppShell active="documents" layout="editor" editorControls={(
      <>
        <div className="flex min-w-0 flex-[1_1_0%] items-center rounded-md px-1.5 focus-within:ring-1 focus-within:ring-ring lg:flex-[0_1_auto]">
          <input aria-label="ชื่อเอกสาร" title={title} value={title}
          onChange={(event) => { setTitle(event.target.value); clearSaveConfirmation(); setErrorMessage(null); }}
          onBlur={(event) => rename(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (!editable || event.key !== 'Enter' || event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.currentTarget.blur();
          }}
          maxLength={500} readOnly={!editable} disabled={isSaving}
            className="w-full min-w-0 py-1.5 text-sm font-semibold text-foreground outline-none lg:max-w-64 lg:[field-sizing:content]" />
          {!/\.docx$/i.test(title.trim()) && <span aria-hidden="true" className="ml-1 shrink-0 text-xs text-muted-foreground">.docx</span>}
        </div>
        <div ref={setMenuHost} className={cn('docx-editor order-last min-w-0 basis-full empty:hidden lg:order-none lg:basis-72', styles.menuHost)} />
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          {editable && (
            <>
              <Button type="button" size="sm" className={cn('max-sm:w-8 max-sm:px-0 sm:min-w-32',
                isSaved && 'bg-success hover:bg-success/90')} disabled={!isReady || isSaving} onClick={save}
                aria-label="บันทึกเอกสาร" aria-keyshortcuts="Control+S Meta+S" title="บันทึกเอกสาร">
                <SaveIcon className={cn('size-4', isSaving && 'motion-safe:animate-spin',
                  isSaved && 'motion-safe:transition-transform motion-safe:starting:scale-75')} aria-hidden="true" />
                <span className="hidden sm:inline">{isSaved ? 'บันทึกแล้ว' : isSaving ? 'กำลังบันทึก…' : 'บันทึก'}</span>
              </Button>
              <span role="status" className="sr-only">{isSaved ? 'บันทึกสำเร็จ' : isSaving ? 'กำลังบันทึก' : ''}</span>
            </>
          )}
          <ExportDocumentMenu id={detail.id} title={title} disabled={!isReady || isSaving}
            onError={setErrorMessage} getSource={getExportSource} />
          <Button type="button" variant="ghost" size="icon" className="hidden size-[30px] rounded-md text-muted-foreground lg:inline-flex"
            aria-expanded={isAgentPanelOpen} aria-controls="editor-agent-panel" aria-label={agentPanelLabel} title={agentPanelLabel}
            onClick={() => setIsAgentPanelOpen((current) => !current)}>
            <AgentPanelIcon className="size-4" aria-hidden="true" />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="size-[30px] rounded-md text-muted-foreground lg:hidden"
            aria-haspopup="dialog" aria-label="เปิดแผงด้านขวา" title="เปิดแผงด้านขวา" onClick={() => setIsAgentDrawerOpen(true)}>
            <PanelRightOpen className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </>
    )}>
      <div className="flex h-full min-w-0 bg-muted">
        <section aria-label="ตัวแก้ไขเอกสาร" className="flex min-w-0 flex-1 flex-col">
          {errorMessage && (
            <p role="alert" className="shrink-0 border-b bg-destructive-soft px-3 py-2 text-sm text-destructive sm:px-4">
              {errorMessage}
            </p>
          )}
          <div className="min-h-0 min-w-0 flex-1 overflow-hidden" onKeyDownCapture={handleHistoryShortcut}>
            <DocxEditor ref={editor} document={source} title={title} fonts={sarabunFonts} mode={editable ? 'edit' : 'view'} onSave={save}
              className={styles.surface} menu={false}
              renderTitleBarLeft={() => menuHost && createPortal(<EditorMenu title={title} onSave={save} />, menuHost)}
              onReady={() => setIsReady(true)} onChange={clearSaveConfirmation} />
          </div>
        </section>
        <aside id="editor-agent-panel" aria-labelledby="editor-agent-title" hidden={!isAgentPanelOpen}
          className={cn('my-2 mr-3 hidden w-[clamp(15rem,22vw,22rem)] shrink-0 overflow-y-auto rounded-2xl bg-card shadow-sm ring-1 ring-border',
            isAgentPanelOpen && 'lg:block')}>
          <AgentPanelContent titleId="editor-agent-title" />
        </aside>
      </div>
      {isAgentDrawerOpen && <AgentDrawer onClose={() => setIsAgentDrawerOpen(false)} />}
    </AppShell>
  );
}

function EditorMenu({ title, onSave }: { title: string; onSave: () => void }) {
  const { t } = useTranslation();
  return <DocxEditor.Menu t={(key) => t(key as Parameters<typeof t>[0])} fileName={title} onSave={onSave} />;
}

function AgentPanelContent({ titleId, onClose }: { titleId: string; onClose?: () => void }) {
  return (
    <>
      <div className="mx-3 mt-3 flex min-h-10 items-center justify-between rounded-lg bg-muted px-3">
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
      className="fixed inset-y-2 right-2 left-auto m-0 h-[calc(100dvh-1rem)] max-h-none w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-2xl bg-card text-foreground shadow-xl backdrop:bg-foreground/30">
      <AgentPanelContent titleId="editor-agent-drawer-title" onClose={() => drawer.current?.close()} />
    </dialog>
  );
}
