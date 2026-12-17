import { useRef, useState, type FormEvent } from 'react';
import type { AnnouncementTemplateDto, CreateAnnouncementRequest } from '@smartdoc/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { createAnnouncement, DocumentsApiError } from '@/lib/documents-api';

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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating.current) return;
    const form = event.currentTarget;
    const trimmed = { agency: values.agency.trim(), subject: values.subject.trim(), body: values.body };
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

    creating.current = true;
    setIsCreating(true);
    try {
      const { id } = await createAnnouncement(template.id, trimmed);
      onCreated(id);
    } catch (failure) {
      creating.current = false;
      setIsCreating(false);
      setError(failure instanceof DocumentsApiError
        ? failure.message
        : 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่อีกครั้ง');
    }
  }

  return (
    <Card className="max-w-2xl p-6 sm:p-8">
      <h2 className="text-xl font-bold text-foreground">{template.title}</h2>
      <form noValidate onSubmit={submit} className="mt-6 space-y-5">
        {(['agency', 'subject'] as const).map((field) => {
          const label = (Array.isArray(template.variableDefinitions)
            ? template.variableDefinitions.find(({ key }) => key === field)?.label
            : undefined)
            ?? (field === 'agency' ? 'ประกาศ' : 'เรื่อง');
          return (
            <div key={field} className="space-y-2">
              <label htmlFor={field} className="block text-sm font-semibold">{label}</label>
              <input
                className="w-full rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:border-destructive"
                id={field}
                name={field}
                required
                maxLength={500}
                disabled={isCreating}
                value={values[field]}
                aria-invalid={Boolean(fieldErrors[field])}
                aria-describedby={fieldErrors[field] ? `${field}-error` : undefined}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setValues((current) => ({ ...current, [field]: value }));
                  setFieldErrors((current) => ({ ...current, [field]: undefined }));
                }}
              />
              {fieldErrors[field] && (
                <p id={`${field}-error`} className="text-sm text-destructive">{fieldErrors[field]}</p>
              )}
            </div>
          );
        })}
        <div className="space-y-2">
          <label htmlFor="body" className="block text-sm font-semibold">
            {template.variableDefinitions.find(({ key }) => key === 'body')?.label ?? 'ข้อความ'}
          </label>
          <textarea
            className="w-full rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            id="body"
            name="body"
            rows={5}
            disabled={isCreating}
            value={values.body ?? ''}
            onChange={(event) => {
              const body = event.currentTarget.value;
              setValues((current) => ({ ...current, body }));
            }}
          />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={isCreating}>{isCreating ? 'กำลังสร้างประกาศ...' : 'สร้างประกาศ'}</Button>
          <Button type="button" variant="outline" disabled={isCreating} onClick={onBack}>กลับไปเลือกเทมเพลต</Button>
        </div>
      </form>
    </Card>
  );
}
