import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import type { AnnouncementDateValue } from '@smartdoc/types';

const thaiMonth = new Intl.DateTimeFormat('th-TH', { month: 'long', timeZone: 'UTC' });
const months = Array.from({ length: 12 }, (_, index) => thaiMonth.format(Date.UTC(2000, index, 1)));
const control = 'rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
const dateSegments = [
  { placeholder: 'DD', label: 'วัน' },
  { placeholder: 'MM', label: 'เดือน' },
  { placeholder: 'YYYY', label: 'ปี พ.ศ.' },
];

function parseFullDate(value: string) {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(value)) return undefined;
  const [day, month, buddhistYear] = value.split('/').map(Number);
  const year = buddhistYear - 543;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  if (year < 1 ||
    date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || date.getUTCFullYear() !== year) {
    return undefined;
  }
  return { year, month, day };
}

export function readAnnouncementDate(form: HTMLFormElement): AnnouncementDateValue | undefined {
  const fields = new FormData(form);
  const fullDate = fields.get('fullDate');
  if (typeof fullDate === 'string') {
    const value = fullDate.trim();
    if (!value) return undefined;
    const date = parseFullDate(value);
    if (!date) throw new Error('กรุณาระบุวันที่ให้ถูกต้องในรูปแบบ DD/MM/YYYY (พ.ศ.)');
    return date;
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
  const [mode, setMode] = useState<'full' | 'month'>('full');
  const [segments, setSegments] = useState(['', '', '']);
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const fullDate = segments.some(Boolean) ? segments.join('/') : '';
  const date = parseFullDate(fullDate);
  const calendarValue = date
    ? [String(date.year).padStart(4, '0'), String(date.month).padStart(2, '0'), String(date.day).padStart(2, '0')].join('-')
    : '';

  return (
    <fieldset className="space-y-2" disabled={disabled} aria-describedby={error ? 'date-error' : undefined}>
      <legend className="text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <input className="accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" type="radio" name="datePrecision" checked={mode === 'full'} onChange={() => {
            setMode('full');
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
        {mode === 'full' ? (
          <div role="group" aria-label="วันที่เต็ม DD/MM/YYYY (พ.ศ.)"
            className="inline-flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring"
            onPaste={(event) => {
              const value = event.clipboardData.getData('text').trim();
              if (!/^\d{2}\/\d{2}\/\d{4}$/.test(value)) return;
              event.preventDefault();
              setSegments(value.split('/'));
              onChange();
            }}>
            <input type="hidden" name="fullDate" value={fullDate} />
            <div className="flex items-center gap-0.5 tabular-nums">
              {dateSegments.map(({ placeholder, label }, index) => (
                <div key={placeholder} className="flex items-center gap-0.5">
                  {index > 0 && <span aria-hidden="true">/</span>}
                  <input
                    className="min-w-0 bg-transparent text-center focus:bg-muted focus:outline-none"
                    style={{ width: `${placeholder.length + 1}ch` }}
                    type="text"
                    inputMode="numeric"
                    aria-label={label}
                    placeholder={placeholder}
                    maxLength={placeholder.length}
                    value={segments[index]}
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) => {
                      const value = event.currentTarget.value.replace(/\D/g, '');
                      setSegments(segments.map((segment, position) => position === index ? value : segment));
                      onChange();
                    }}
                  />
                </div>
              ))}
            </div>
            <label className="relative inline-flex items-center rounded-sm focus-within:bg-muted">
              <CalendarDays aria-hidden="true" size={18} />
              <input
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full"
                type="date"
                aria-label="เลือกวันที่จากปฏิทิน"
                min="0001-01-01"
                max="9456-12-31"
                value={calendarValue}
                onClick={(event) => event.currentTarget.showPicker?.()}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  if (!event.currentTarget.showPicker) return;
                  event.preventDefault();
                  event.currentTarget.showPicker();
                }}
                onChange={(event) => {
                  const { value, validity } = event.currentTarget;
                  if (!validity.valid) return;
                  const [calendarYear, calendarMonth, day] = value.split('-');
                  setSegments(value
                    ? [day, calendarMonth, String(Number(calendarYear) + 543).padStart(4, '0')]
                    : ['', '', '']);
                  onChange();
                }}
              />
            </label>
          </div>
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
      </div>
      {error && <p id="date-error" className="text-sm text-destructive">{error}</p>}
    </fieldset>
  );
}
