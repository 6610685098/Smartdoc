import type { ComponentProps } from 'react';
import { ChevronLeft, ChevronRight, Ellipsis } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// Adapted from shadcn/ui Pagination for client-side page changes.
export function Pagination(props: ComponentProps<'nav'>) {
  return <nav data-slot="pagination" className="mx-auto flex w-full justify-center" {...props} />;
}

export function PaginationContent(props: ComponentProps<'ul'>) {
  return <ul data-slot="pagination-content" className="flex flex-wrap items-center justify-center gap-1" {...props} />;
}

export function PaginationItem(props: ComponentProps<'li'>) {
  return <li data-slot="pagination-item" {...props} />;
}

type PaginationLinkProps = ComponentProps<typeof Button> & { isActive?: boolean };

export function PaginationLink({ isActive, ...props }: PaginationLinkProps) {
  return <Button type="button" size="icon" variant={isActive ? 'secondary' : 'ghost'} aria-current={isActive ? 'page' : undefined} {...props} />;
}

export function PaginationPrevious({ className, ...props }: PaginationLinkProps) {
  return (
    <PaginationLink size="sm" aria-label="ก่อนหน้า" className={cn('gap-1 px-2', className)} {...props}>
      <ChevronLeft aria-hidden="true" />
      <span className="hidden sm:inline">ก่อนหน้า</span>
    </PaginationLink>
  );
}

export function PaginationNext({ className, ...props }: PaginationLinkProps) {
  return (
    <PaginationLink size="sm" aria-label="ถัดไป" className={cn('gap-1 px-2', className)} {...props}>
      <span className="hidden sm:inline">ถัดไป</span>
      <ChevronRight aria-hidden="true" />
    </PaginationLink>
  );
}

export function PaginationEllipsis() {
  return <span aria-hidden="true" className="flex size-7 items-center justify-center"><Ellipsis className="size-4" /></span>;
}
