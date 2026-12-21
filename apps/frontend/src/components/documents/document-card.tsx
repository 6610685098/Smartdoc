import { Clock, FileText, Trash2 } from 'lucide-react';
import Link from 'next/link';
import type { DocumentDto } from '@smartdoc/types';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DocumentStatusBadge } from '@/components/documents/document-status-badge';
import { ExportDocumentMenu } from './export-document-button';

export interface DocumentCardProps {
  document: DocumentDto;
  selected?: boolean;
  onSelect?: (id: string, selected: boolean) => void;
  onMoveToTrash?: (id: string) => void;
  trashPending?: boolean;
}

/**
 * Format ISO date string into readable Thai date/time format.
 * Example: "14 ต.ค. 2569 16:30 น."
 */
function formatThaiDateTime(dateString?: string): string {
  if (!dateString) return '-';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    return (
      new Intl.DateTimeFormat('th-TH', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(date) + ' น.'
    );
  } catch {
    return dateString;
  }
}

export function DocumentCard({ document, selected, onSelect, onMoveToTrash, trashPending }: DocumentCardProps) {
  const title = document.title || 'เอกสารไม่มีชื่อ';
  const documentTypeName = document.documentType?.nameTh || 'เอกสาร';
  const lastUpdatedThai = formatThaiDateTime(document.updatedAt || document.createdAt);

  return (
    <Card
      className="group relative flex items-start justify-between gap-4 p-4 transition-colors hover:border-primary/40 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-ring has-[a:focus-visible]:outline-offset-2 sm:items-center sm:p-5"
    >
      {/* Left: Icon and Document Info */}
      <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
        {onSelect && (
          <label className="relative z-10 flex size-4 shrink-0 cursor-pointer self-center after:absolute after:-inset-x-3 after:-inset-y-5">
            <input
              type="checkbox"
              aria-label={`เลือกเอกสาร ${title}`}
              checked={selected}
              onChange={(event) => onSelect(document.id, event.currentTarget.checked)}
              className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </label>
        )}
        {/* Document Icon */}
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary shadow-2xs mt-0.5 sm:mt-0"
          aria-hidden="true"
        >
          <FileText className="h-5 w-5" />
        </div>

        {/* Title & Metadata */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <h2
            className="text-base font-semibold text-foreground leading-snug break-words"
            title={document.title}
          >
            <Link
              href={`/documents/${encodeURIComponent(document.id)}`}
              className="after:absolute after:inset-0 after:rounded-2xl group-hover:underline"
            >
              {title}
            </Link>
          </h2>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Document Type Badge */}
            <Badge
              variant="outline"
              className="bg-accent-soft text-accent border-accent/30 font-semibold"
            >
              {documentTypeName}
            </Badge>

            {/* Status Badge */}
            <DocumentStatusBadge status={document.status} />

            {/* Version Indicator */}
            {document.currentVersionNumber ? (
              <span className="text-xs font-medium text-muted-foreground">
                v{document.currentVersionNumber}
              </span>
            ) : null}

            {/* Last Modified Date */}
            <span className="flex items-center gap-1 text-muted-foreground text-xs">
              <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" aria-hidden="true" />
              <span>บันทึกล่าสุด {lastUpdatedThai}</span>
            </span>
          </div>
        </div>
      </div>

      <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0 focus-within:z-20">
        <ExportDocumentMenu id={document.id} title={title} variant="ellipsis"
          getSource={() => ({ saved: true })} />
        {onMoveToTrash && (
          <details className="relative z-10">
            <summary className={buttonVariants({ variant: 'outline', size: 'icon', className: 'size-8 list-none text-destructive hover:bg-destructive-soft hover:text-destructive' })} aria-label={`การจัดการเอกสาร ${title}`}>
              <Trash2 className="size-4" aria-hidden="true" />
            </summary>
            <div className="absolute right-0 top-full mt-2 w-max rounded-md border bg-card p-1 shadow-lg">
              <Button type="button" variant="ghost" size="sm" className="text-destructive hover:bg-destructive-soft hover:text-destructive" disabled={trashPending} onClick={() => onMoveToTrash(document.id)}>
                ย้ายไปถังขยะ
              </Button>
            </div>
          </details>
        )}
      </div>
    </Card>
  );
}
