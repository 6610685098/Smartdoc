import React from 'react';
import type { DocumentDto } from '@smartdoc/types';
import { DocumentCard } from '@/components/documents/document-card';

export interface DocumentListProps {
  documents: DocumentDto[];
  selectedIds: ReadonlySet<string>;
  onSelect: (id: string, selected: boolean) => void;
  onMoveToTrash: (id: string) => void;
  trashPending: boolean;
}

/**
 * List container for rendering document cards.
 */
export function DocumentList({ documents, selectedIds, onSelect, onMoveToTrash, trashPending }: DocumentListProps) {
  return (
    <section aria-label="รายการเอกสารราชการ" className="w-full">
      <ul
        role="list"
        aria-label="รายการเอกสารทั้งหมด"
        className="m-0 p-0 list-none space-y-3"
      >
        {documents.map((doc) => (
          <li key={doc.id}>
            <DocumentCard
              document={doc}
              selected={selectedIds.has(doc.id)}
              onSelect={onSelect}
              onMoveToTrash={onMoveToTrash}
              trashPending={trashPending}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
