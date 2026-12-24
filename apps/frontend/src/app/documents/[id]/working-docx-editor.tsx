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
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { DocumentsApiError, saveDocumentTitle, saveWorkingDocx } from '@/lib/documents-api';
import { cn } from '@/lib/utils';
import { ncsaTheme } from '@/styles/ncsa/theme';
import { sarabunFonts } from './sarabun-fonts';
import styles from './working-docx-editor.module.css';

type EditorNavigation = EventTarget & {
  traverseTo: (key: string) => { finished: Promise<unknown> };
};

type EditorNavigateEvent = Event & {
  navigationType: string;
  destination: { key: string; url: string; sameDocument: boolean };
};

export default function WorkingDocxEditor({ detail, source }: { detail: DocumentDto; source: ArrayBuffer }) {
  const editor = useRef<DocxEditorRef>(null);
  const saveRequest = useRef<Promise<boolean> | null>(null);
  const revision = useRef(detail.editorRevision);
  const contentChange = useRef(0);
  const savedContentChange = useRef(0);
  const savedTitle = useRef(detail.title);
  const titleDraft = useRef(detail.title);
  const pendingTitleSave = useRef<Promise<void> | null>(null);
  const pendingExit = useRef<(() => void) | null>(null);
  const exitTrigger = useRef<HTMLElement | null>(null);
  const [title, setTitle] = useState(detail.title);
  const [menuHost, setMenuHost] = useState<HTMLDivElement | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [isAgentPanelOpen, setIsAgentPanelOpen] = useState(true);
  const [isAgentDrawerOpen, setIsAgentDrawerOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showExitDialog, setShowExitDialog] = useState(false);
  const [savingToExit, setSavingToExit] = useState(false);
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

  function hasUnsavedChanges() {
    return editable && (
      contentChange.current !== savedContentChange.current ||
      (titleDraft.current.trim() || savedTitle.current) !== savedTitle.current ||
      pendingTitleSave.current !== null || saveRequest.current !== null
    );
  }

  function requestExit(leave: () => void) {
    if (pendingExit.current) return true;
    if (!hasUnsavedChanges()) return false;
    pendingExit.current = leave;
    exitTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setIsAgentDrawerOpen(false);
    setShowExitDialog(true);
    return true;
  }

  function closeExitDialog() {
    pendingExit.current = null;
    setShowExitDialog(false);
  }

  function confirmExit() {
    const leave = pendingExit.current;
    closeExitDialog();
    leave?.();
  }

  async function saveAndExit() {
    setSavingToExit(true);
    try {
      if (saveRequest.current && !(await saveRequest.current)) return;
      await pendingTitleSave.current;
      if (hasUnsavedChanges() && !(await save())) return;
      if (hasUnsavedChanges()) {
        setErrorMessage('มีการแก้ไขเพิ่มเติมระหว่างบันทึก กรุณาบันทึกอีกครั้ง');
        return;
      }
      confirmExit();
    } finally {
      setSavingToExit(false);
    }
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
    if (!editable || saveRequest.current) return;
    if (!pendingTitleSave.current && value === savedTitle.current) return;
    const request = (pendingTitleSave.current ?? Promise.resolve()).then(async () => {
      const nextTitle = value.trim() || savedTitle.current;
      if (titleDraft.current === value) {
        titleDraft.current = nextTitle;
        setTitle(nextTitle);
      }
      if (nextTitle === savedTitle.current) return;
      try {
        revision.current = await saveDocumentTitle(detail.id, revision.current, nextTitle);
        savedTitle.current = nextTitle;
        setErrorMessage(null);
      } catch (error) {
        setErrorMessage(error instanceof DocumentsApiError ? error.message : 'บันทึกชื่อเอกสารไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      }
    }).finally(() => {
      if (pendingTitleSave.current === request) pendingTitleSave.current = null;
    });
    pendingTitleSave.current = request;
  }

  function save(): Promise<boolean> {
    if (saveRequest.current) return saveRequest.current;
    if (!editable || !isReady) return Promise.resolve(false);
    setSaveStatus('saving');
    setErrorMessage(null);
    const request = (async () => {
      try {
        await pendingTitleSave.current;
        setErrorMessage(null);
        const titleAtSave = titleDraft.current;
        const nextTitle = titleAtSave.trim() || savedTitle.current;
        const changeAtSave = contentChange.current;
        const bytes = await readEditorDocx();
        revision.current = await saveWorkingDocx(detail.id, revision.current, nextTitle, bytes);
        savedTitle.current = nextTitle;
        savedContentChange.current = changeAtSave;
        if (titleDraft.current === titleAtSave) {
          titleDraft.current = nextTitle;
          setTitle(nextTitle);
        }
        setSaveStatus(contentChange.current === changeAtSave && titleDraft.current === nextTitle ? 'saved' : 'idle');
        return true;
      } catch (error) {
        setSaveStatus('idle');
        setErrorMessage(error instanceof DocumentsApiError ? error.message : 'บันทึกเอกสารไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        return false;
      } finally {
        saveRequest.current = null;
      }
    })();
    saveRequest.current = request;
    return request;
  }

  const saveFromShortcut = useEffectEvent(() => {
    if (pendingExit.current) return;
    void save();
  });
  const warnBeforeUnload = useEffectEvent((event: BeforeUnloadEvent) => {
    if (!hasUnsavedChanges()) return;
    event.preventDefault();
    event.returnValue = true;
  });
  const guardHistoryExit = useEffectEvent((leave: () => void) => requestExit(leave));

  useEffect(() => {
    if (!editable) return;
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [editable]);

  useEffect(() => {
    const navigation = (window as Window & { navigation?: EditorNavigation }).navigation;
    if (!editable || !navigation) return;
    let resumeKey: string | null = null;

    const handleNavigate = (event: Event) => {
      const { navigationType, destination } = event as EditorNavigateEvent;
      // shortcut: the browser must allow cancelling same-document Back/Forward, revisit if older browsers need support
      if (navigationType !== 'traverse' || !destination.sameDocument || !event.cancelable ||
          new URL(destination.url).pathname === window.location.pathname) return;
      if (destination.key === resumeKey) {
        resumeKey = null;
        return;
      }
      if (guardHistoryExit(() => {
        resumeKey = destination.key;
        void navigation.traverseTo(destination.key).finished.catch(() => { resumeKey = null; });
      })) event.preventDefault();
    };

    navigation.addEventListener('navigate', handleNavigate);
    return () => navigation.removeEventListener('navigate', handleNavigate);
  }, [editable]);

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
    <AppShell active="documents" layout="editor" onEditorExit={requestExit} editorExitPending={showExitDialog} editorControls={(
      <>
        <div className="flex min-w-0 flex-[1_1_0%] items-center rounded-md px-1.5 focus-within:ring-1 focus-within:ring-ring lg:flex-[0_1_auto]">
          <input aria-label="ชื่อเอกสาร" title={title} value={title}
          onChange={(event) => {
            titleDraft.current = event.target.value;
            setTitle(event.target.value);
            clearSaveConfirmation();
            setErrorMessage(null);
          }}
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
          {errorMessage && !showExitDialog && (
            <p role="alert" className="shrink-0 border-b bg-destructive-soft px-3 py-2 text-sm text-destructive sm:px-4">
              {errorMessage}
            </p>
          )}
          <div className="min-h-0 min-w-0 flex-1 overflow-hidden" onKeyDownCapture={handleHistoryShortcut}>
            <DocxEditor ref={editor} document={source} title={title} fonts={sarabunFonts} mode={editable ? 'edit' : 'view'} onSave={save}
              className={styles.surface} menu={false}
              renderTitleBarLeft={() => menuHost && createPortal(<EditorMenu title={title} onSave={save} />, menuHost)}
              onReady={() => setIsReady(true)} onChange={(change) => {
                if (change.source) return;
                contentChange.current += 1;
                clearSaveConfirmation();
              }} />
          </div>
        </section>
        <aside id="editor-agent-panel" aria-labelledby="editor-agent-title" hidden={!isAgentPanelOpen}
          className={cn('my-2 mr-3 hidden w-[clamp(15rem,22vw,22rem)] shrink-0 overflow-y-auto rounded-2xl bg-card shadow-sm ring-1 ring-border',
            isAgentPanelOpen && 'lg:block')}>
          <AgentPanelContent titleId="editor-agent-title" />
        </aside>
      </div>
      {isAgentDrawerOpen && <AgentDrawer onClose={() => setIsAgentDrawerOpen(false)} />}
      <AlertDialog open={showExitDialog} onOpenChange={(open) => {
        if (!open && !savingToExit) closeExitDialog();
      }}>
        <AlertDialogContent className={cn('w-[calc(100%-2rem)] rounded-lg', ncsaTheme)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (exitTrigger.current?.getClientRects().length) exitTrigger.current.focus();
            else editor.current?.focus();
          }}>
          <AlertDialogHeader>
            <AlertDialogTitle>คุณมีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก</AlertDialogTitle>
            <AlertDialogDescription>หากออกจากตัวแก้ไข การแก้ไขที่ยังไม่ได้บันทึกจะหายไป</AlertDialogDescription>
          </AlertDialogHeader>
          {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
          {savingToExit && <p role="status" className="text-sm text-muted-foreground">กำลังบันทึกเอกสาร…</p>}
          <AlertDialogFooter className="gap-2 sm:space-x-0">
            <AlertDialogCancel disabled={savingToExit}>แก้ไขต่อ</AlertDialogCancel>
            <Button type="button" variant="destructive" disabled={isSaving || savingToExit} onClick={confirmExit}>
              ออกโดยไม่บันทึก
            </Button>
            <Button type="button" disabled={!isReady || savingToExit} onClick={saveAndExit}>บันทึกแล้วออก</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
