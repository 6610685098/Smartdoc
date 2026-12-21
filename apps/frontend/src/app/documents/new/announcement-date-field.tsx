import { useState } from 'react';
import type { AnnouncementDateValue } from '@smartdoc/types';
import { Button } from '@/components/ui/button';

const thaiMonth = new Intl.DateTimeFormat('th-TH', { month: 'long', timeZone: 'UTC' });
const months = Array.from({ length: 12 }, (_, index) => thaiMonth.format(Date.UTC(2000, index, 1)));
const control = 'rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

function fromCalendar(value: string): AnnouncementDateValue | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  return { year, month, day };
}

export function readAnnouncementDate(form: HTMLFormElement): AnnouncementDateValue | undefined {
  const fields = new FormData(form);
  const calendar = form.elements.namedItem('calendarDate') as HTMLInputElement | null;
  if (calendar) {
    if (!calendar.validity.valid) throw new Error('กรุณาระบุวันที่ให้ถูกต้อง');
    return fromCalendar(calendar.value);
  }

  const month = String(fields.get('dateMonth') ?? '');
  const buddhistYear = String(fields.get('dateYear') ?? '');
  if (!month && !buddhistYear) {
    const year = form.elements.namedItem('dateYear') as HTMLInputElement | null;
    if (!year?.validity.badInput) return undefined;
  }
  const year = Number(buddhistYear) - 543;
  if (!month || !Number.isInteger(year) || year < 1 || year > 9999) {
    throw new Error('กรุณาเลือกเดือนและกรอกปี พ.ศ. ให้ถูกต้อง');
  }
  return { year, month: Number(month), day: null };
}

export function AnnouncementDateField({ label, disabled, error, onChange }: {
  label: string;
  disabled: boolean;
  error?: string;
  onChange: () => void;
}) {
  const [mode, setMode] = useState<'calendar' | 'month'>('calendar');
  const [calendarDate, setCalendarDate] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const calendar = fromCalendar(calendarDate);

  return (
    <fieldset className="space-y-2" disabled={disabled} aria-describedby={error ? 'date-error' : undefined}>
      <legend className="text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <input className="accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" type="radio" name="datePrecision" checked={mode === 'calendar'} onChange={() => {
            setMode('calendar');
            onChange();
          }} />
          วันที่เต็ม
        </label>
        <label className="flex items-center gap-2">
          <input className="accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" type="radio" name="datePrecision" checked={mode === 'month'} onChange={() => {
            setMode('month');
            onChange();
          }} />
          เดือนและปี
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        {mode === 'calendar' ? (
          <input className={control} type="date" name="calendarDate" aria-label="เลือกวันที่จากปฏิทิน"
            min="0001-01-01" max="9999-12-31" value={calendarDate} onChange={(event) => {
              setCalendarDate(event.currentTarget.value);
              onChange();
            }} />
        ) : (
          <>
            <label className="flex flex-col gap-1 text-sm">
              เดือน
              <select className={control} name="dateMonth" value={month} onChange={(event) => {
                setMonth(event.currentTarget.value);
                onChange();
              }}>
                <option value="">เลือกเดือน</option>
                {months.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              ปี พ.ศ.
              <input className={control + ' w-32'} type="number" name="dateYear" min={544} max={10542}
                value={year} onChange={(event) => {
                  setYear(event.currentTarget.value);
                  onChange();
                }} />
            </label>
          </>
        )}
        {(calendarDate || month || year) && (
          <Button type="button" variant="outline" onClick={() => {
            setCalendarDate('');
            setMonth('');
            setYear('');
            onChange();
          }}>ล้างวันที่</Button>
        )}
      </div>
      {mode === 'calendar' && calendar && (
        <p className="text-sm text-muted-foreground">
          {`${calendar.day} ${months[calendar.month - 1]} ${calendar.year + 543}`}
        </p>
      )}
      {error && <p id="date-error" className="text-sm text-destructive">{error}</p>}
    </fieldset>
  );
}
