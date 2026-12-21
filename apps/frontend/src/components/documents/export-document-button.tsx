'use client';

import { useId, useRef, useState } from 'react';
import { ChevronDown, Download, Ellipsis, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DocumentsApiError, downloadDocument, type DocumentExportFormat, type DocumentExportSource } from '@/lib/documents-api';

interface DocumentExportProps {
  id: string;
  title: string;
  disabled?: boolean;
  getSource: () => DocumentExportSource | Promise<DocumentExportSource>;
  onError?: (message: string) => void;
}

function useDocumentExport({ id, title, getSource, onError }: DocumentExportProps) {
  const pending = useRef(false);
  const [exporting, setExporting] = useState<DocumentExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function download(format: DocumentExportFormat) {
    if (pending.current) return;
    pending.current = true;
    setExporting(format);
    setError(null);

    try {
      await downloadDocument(id, title, format, await getSource());
    } catch (err) {
      const message = err instanceof DocumentsApiError ? err.message : `ส่งออก ${format.toUpperCase()} ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง`;
      if (onError) onError(message);
      else setError(message);
    } finally {
      pending.current = false;
      setExporting(null);
    }
  }

  return { download, error, exporting };
}

export function ExportDocumentMenu({ variant, ...props }: DocumentExportProps & { variant?: 'ellipsis' }) {
  const { download, error, exporting } = useDocumentExport(props);
  const compact = variant === 'ellipsis';
  const TriggerIcon = compact ? Ellipsis : Download;
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const optionsId = useId();

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div className="relative shrink-0"
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close();
        }
      }}>
      <Button ref={trigger} type="button" size={compact ? 'icon' : 'sm'} variant="outline" disabled={props.disabled}
        className={compact ? 'size-8 aria-disabled:cursor-wait' : 'aria-disabled:cursor-wait'}
        aria-disabled={!!exporting} aria-expanded={open} aria-controls={optionsId}
        aria-label="ส่งออกเอกสาร" onClick={() => { if (!exporting) setOpen((current) => !current); }}>
        {exporting
          ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          : <TriggerIcon className="size-4" aria-hidden="true" />}
        {!compact && <>
          <span>ส่งออก</span>
          <ChevronDown className="hidden size-3.5 sm:block" aria-hidden="true" />
        </>}
      </Button>
      <div id={optionsId} hidden={!open} className="absolute right-0 top-full z-10 mt-2 w-36 rounded-lg border bg-card p-1 shadow-lg">
        {(['docx', 'pdf'] as const).map((format) => (
          <Button key={format} type="button" variant="ghost" size="sm" className="w-full justify-start"
            disabled={props.disabled || !!exporting} onClick={() => { close(); void download(format); }}>
            {compact && 'ส่งออก '}{format.toUpperCase()}
          </Button>
        ))}
      </div>
      {exporting && <span role="status" className="sr-only">กำลังส่งออก {exporting.toUpperCase()}…</span>}
      {error && <p role="alert" className="absolute right-0 mt-2 w-48 rounded-md border bg-card p-2 text-xs text-destructive">{error}</p>}
    </div>
  );
}
