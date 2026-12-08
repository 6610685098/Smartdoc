'use client';

import { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DocumentsApiError, downloadDocumentPdf, type DocumentPdfSource } from '@/lib/documents-api';

interface ExportPdfButtonProps {
  id: string;
  title: string;
  disabled?: boolean;
  getSource: () => DocumentPdfSource | Promise<DocumentPdfSource>;
  onError?: (message: string) => void;
}

export function ExportPdfButton({ id, title, disabled, getSource, onError }: ExportPdfButtonProps) {
  const pending = useRef(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    if (pending.current) return;
    pending.current = true;
    setExporting(true);
    setError(null);

    try {
      await downloadDocumentPdf(id, title, await getSource());
    } catch (err) {
      const message = err instanceof DocumentsApiError ? err.message : 'ส่งออก PDF ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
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
        {exporting ? 'กำลังส่งออก…' : 'ส่งออก PDF'}
      </Button>
      {error && <p role="alert" className="mt-1 max-w-52 text-xs text-destructive">{error}</p>}
    </div>
  );
}
