'use client';

import { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DocumentsApiError, downloadDocument, type DocumentExportFormat, type DocumentExportSource } from '@/lib/documents-api';

interface ExportDocumentButtonProps {
  id: string;
  title: string;
  disabled?: boolean;
  format: DocumentExportFormat;
  getSource: () => DocumentExportSource | Promise<DocumentExportSource>;
  onError?: (message: string) => void;
}

export function ExportDocumentButton({ id, title, format, disabled, getSource, onError }: ExportDocumentButtonProps) {
  const pending = useRef(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = format.toUpperCase();

  async function download() {
    if (pending.current) return;
    pending.current = true;
    setExporting(true);
    setError(null);

    try {
      await downloadDocument(id, title, format, await getSource());
    } catch (err) {
      const message = err instanceof DocumentsApiError ? err.message : `ส่งออก ${label} ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง`;
      if (onError) onError(message);
      else setError(message);
    } finally {
      pending.current = false;
      setExporting(false);
    }
  }

  return (
    <div className="relative z-10 shrink-0">
      <Button type="button" variant="outline" size="sm" onClick={download} disabled={disabled || exporting}>
        <Download aria-hidden="true" />
        {exporting ? `กำลังส่งออก ${label}…` : `ส่งออก ${label}`}
      </Button>
      {error && <p role="alert" className="mt-1 max-w-52 text-xs text-destructive">{error}</p>}
    </div>
  );
}
