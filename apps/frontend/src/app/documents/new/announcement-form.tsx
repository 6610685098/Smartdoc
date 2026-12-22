import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import type { AnnouncementTemplateDto, CreateAnnouncementRequest } from '@smartdoc/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { createAnnouncement, DocumentsApiError, draftAnnouncement } from '@/lib/documents-api';
import { cn } from '@/lib/utils';
import { AnnouncementDateField, readAnnouncementDate } from './announcement-date-field';
import styles from './announcement-form.module.css';

const labels = { agency: 'ประกาศ', subject: 'เรื่อง', body: 'ข้อความ', date: 'วันที่', signerName: 'ชื่อจริง', position: 'ตำแหน่ง' };

export function AnnouncementForm({ template, onBack, onCreated }: {
  template: AnnouncementTemplateDto;
  onBack: () => void;
  onCreated: (id: string) => void;
}) {
  const [values, setValues] = useState<CreateAnnouncementRequest>({ agency: '', subject: '' });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof CreateAnnouncementRequest, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const creating = useRef(false);
  const bodyField = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [isDrafting, setIsDrafting] = useState(false);
  const activeDraft = useRef<AbortController | null>(null);
  const canDraft = Boolean(values.agency.trim() && values.subject.trim());
  const showDraftColumn = template.draftingAvailable && Boolean(draft);

  useEffect(() => () => activeDraft.current?.abort(), []);

  useLayoutEffect(() => {
    const field = bodyField.current;
    if (!field || CSS.supports('field-sizing', 'content')) return;

    function resize() {
      if (!field) return;
      field.style.height = 'auto';
      field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`;
    }

    resize();
    let width = field.clientWidth;
    const observer = new ResizeObserver(() => {
      if (field.clientWidth === width) return;
      width = field.clientWidth;
      resize();
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, [values.body]);

  function invalidateDraft() {
    activeDraft.current?.abort();
    activeDraft.current = null;
    setIsDrafting(false);
    setDraft(null);
    setDraftError(null);
  }

  async function requestDraft() {
    if (!canDraft || activeDraft.current || creating.current) return;

    const request = new AbortController();
    activeDraft.current = request;
    setDraft(null);
    setDraftError(null);
    setIsDrafting(true);
    try {
      const result = await draftAnnouncement({
        agency: values.agency.trim(),
        subject: values.subject.trim(),
        body: values.body,
      }, (text) => {
        if (!request.signal.aborted) setDraft((current) => (current ?? '') + text);
      }, request.signal);
      if (!request.signal.aborted) setDraft(result);
    } catch (failure) {
      if (!request.signal.aborted) {
        setDraft(null);
        setDraftError(failure instanceof DocumentsApiError
          ? failure.message
          : 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่อีกครั้ง');
      }
    } finally {
      if (activeDraft.current === request) {
        activeDraft.current = null;
        setIsDrafting(false);
      }
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating.current) return;
    const form = event.currentTarget;
    const trimmed = {
      agency: values.agency.trim(),
      subject: values.subject.trim(),
      body: values.body,
      signerName: values.signerName?.trim() || undefined,
      position: values.position?.trim() || undefined,
    };
    const errors = {
      agency: trimmed.agency ? undefined : 'กรุณากรอกหน่วยงานผู้ออกประกาศ',
      subject: trimmed.subject ? undefined : 'กรุณากรอกเรื่อง',
    };
    setError(null);
    setFieldErrors(errors);
    const invalidField = errors.agency ? 'agency' : errors.subject ? 'subject' : null;
    if (invalidField) {
      (form.elements.namedItem(invalidField) as HTMLInputElement | null)?.focus();
      return;
    }

    let date: CreateAnnouncementRequest['date'];
    try {
      date = readAnnouncementDate(form);
    } catch (failure) {
      setFieldErrors({ date: (failure as Error).message });
      return;
    }

    creating.current = true;
    setIsCreating(true);
    try {
      const { id } = await createAnnouncement(template.id, { ...trimmed, date });
      onCreated(id);
    } catch (failure) {
      creating.current = false;
      setIsCreating(false);
      setError(failure instanceof DocumentsApiError
        ? failure.message
        : 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่อีกครั้ง');
    }
  }

  function label(field: keyof typeof labels) {
    return template.variableDefinitions.find(({ key }) => key === field)?.label ?? labels[field];
  }

  function textField(field: 'agency' | 'subject' | 'signerName' | 'position', required = false) {
    return (
      <div key={field} className="space-y-2">
        <label htmlFor={field} className="block text-sm font-semibold">{label(field)}</label>
        <input
          className="w-full rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:border-destructive"
          id={field}
          name={field}
          required={required}
          maxLength={500}
          disabled={isCreating}
          value={values[field] ?? ''}
          aria-invalid={Boolean(fieldErrors[field])}
          aria-describedby={fieldErrors[field] ? `${field}-error` : undefined}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (field === 'agency' || field === 'subject') invalidateDraft();
            setValues((current) => ({ ...current, [field]: value }));
            setFieldErrors((current) => ({ ...current, [field]: undefined }));
          }}
        />
        {fieldErrors[field] && (
          <p id={`${field}-error`} className="text-sm text-destructive">{fieldErrors[field]}</p>
        )}
      </div>
    );
  }

  return (
    <Card className={cn('p-6 motion-safe:transition-[max-width] motion-safe:duration-200 sm:p-8', showDraftColumn ? 'max-w-5xl' : 'max-w-2xl')}>
      <h2 className="text-xl font-bold text-primary">{template.title}</h2>
      <form noValidate onSubmit={submit} className="mt-6 space-y-5">
        {textField('agency', true)}
        {textField('subject', true)}
        <div className={cn(
          'grid items-start lg:motion-safe:transition-[grid-template-columns,column-gap] lg:motion-safe:duration-200',
          showDraftColumn
            ? 'gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'
            : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,0fr)] lg:gap-x-0',
        )}>
          <div className="min-w-0 space-y-2">
            <label htmlFor="body" className="block text-sm font-semibold">
              {label('body')}
            </label>
            <textarea
              ref={bodyField}
              className="min-h-32 w-full resize-none rounded-md border border-input bg-background px-3 py-2 [field-sizing:content] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              id="body"
              name="body"
              rows={5}
              disabled={isCreating}
              value={values.body ?? ''}
              onChange={(event) => {
                const body = event.currentTarget.value;
                invalidateDraft();
                setValues((current) => ({ ...current, body }));
              }}
            />
            {template.draftingAvailable && (
              <Button type="button" variant="outline" disabled={!canDraft || isDrafting || isCreating} onClick={requestDraft}>
                {isDrafting ? 'กำลังร่างเนื้อหา...' : 'ช่วยร่างเนื้อหา'}
              </Button>
            )}
            {draftError && <p role="alert" className="text-sm text-destructive">{draftError}</p>}
          </div>
          {showDraftColumn && draft && (
            <section aria-labelledby="announcement-draft-title" className={cn('min-w-0 space-y-2 overflow-hidden', styles.preview)}>
              <h3 id="announcement-draft-title" className="text-sm font-semibold">ร่างจาก AI</h3>
              <p className="rounded-md border border-input bg-muted/50 px-3 py-2 whitespace-pre-wrap wrap-anywhere">{draft}</p>
              {!isDrafting && (
                <Button type="button" disabled={isCreating} onClick={() => {
                  invalidateDraft();
                  setValues((current) => ({ ...current, body: draft }));
                  bodyField.current?.focus();
                }}>
                  ใช้ร่างนี้
                </Button>
              )}
            </section>
          )}
        </div>
        <AnnouncementDateField
          label={label('date')}
          disabled={isCreating}
          error={fieldErrors.date}
          onChange={() => setFieldErrors((current) => ({ ...current, date: undefined }))}
        />
        {textField('signerName')}
        {textField('position')}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={isCreating}>{isCreating ? 'กำลังสร้างประกาศ...' : 'สร้างประกาศ'}</Button>
          <Button type="button" variant="outline" disabled={isCreating} onClick={onBack}>กลับไปเลือกเทมเพลต</Button>
        </div>
      </form>
    </Card>
  );
}
