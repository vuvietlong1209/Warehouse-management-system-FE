'use client';

import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { businessDateISO } from '@/lib/business-date';
import type { DashboardPeriod } from '@/lib/dashboard-period';
import { Button, IconButton, formatDateVN } from '@/components/ui';

const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const minMonth = '0100-01';

export function DashboardDatePicker({ value, onApply }: {
  value: DashboardPeriod | null;
  onApply: (period: DashboardPeriod | null) => void;
}) {
  const today = businessDateISO();
  const currentMonth = today.slice(0, 7);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(currentMonth);
  const [draft, setDraft] = useState<DashboardPeriod | null>(null);
  const [anchor, setAnchor] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const monthInput = useRef<HTMLInputElement>(null);
  const first = new Date(`${month}-01T00:00:00Z`);
  const leading = (first.getUTCDay() + 6) % 7;
  const monthLength = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const label = value ? `${formatDateVN(value.from)}${value.from === value.to ? '' : ` – ${formatDateVN(value.to)}`}`
    : `Hôm nay: ${formatDateVN(today)}`;

  useEffect(() => {
    if (!open) return;
    monthInput.current?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };
  const moveMonth = (offset: number) => {
    const next = new Date(`${month}-01T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + offset);
    setMonth(next.toISOString().slice(0, 7));
  };
  const chooseDay = (day: string) => {
    if (!anchor) {
      setDraft({ from: day, to: day });
      setAnchor(day);
      return;
    }
    setDraft(day < anchor ? { from: day, to: anchor } : { from: anchor, to: day });
    setAnchor(null);
  };

  return <div ref={root} onKeyDown={event => {
    if (event.key === 'Escape' && open) { event.stopPropagation(); close(); }
  }}>
    <button type="button" ref={trigger} aria-label={`Ngày xem tổng quan, ${label}`} aria-expanded={open}
      aria-controls={open ? 'dashboard-calendar' : undefined}
      className="date-value flex min-h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[13px] font-medium shadow-xs hover:border-blue-300 hover:bg-blue-50"
      onClick={() => {
        if (open) { close(); return; }
        setDraft(value);
        setAnchor(null);
        setMonth(value?.to.slice(0, 7) || currentMonth);
        setOpen(true);
      }}>
      <Calendar aria-hidden="true" className="size-4 text-slate-500" />
      <span suppressHydrationWarning>{label}</span>
      <ChevronDown aria-hidden="true" className="size-3.5 text-slate-500" />
    </button>
    {open && <div id="dashboard-calendar" role="dialog" aria-label="Chọn ngày xem tổng quan"
      className="absolute right-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-5rem)] space-y-3 rounded-lg border border-slate-200 bg-white p-3 shadow-xl">
      <div className="flex items-center justify-between gap-2">
        <IconButton label="Tháng trước" disabled={month <= minMonth} onClick={() => moveMonth(-1)}><ChevronLeft className="size-4" /></IconButton>
        <input ref={monthInput} aria-label="Chọn tháng và năm" className="form-control min-w-0 text-center" type="month"
          min={minMonth} max={currentMonth} value={month} onChange={event => {
            const next = event.target.value;
            if (/^\d{4}-(0[1-9]|1[0-2])$/.test(next) && next >= minMonth && next <= currentMonth) setMonth(next);
          }} />
        <IconButton label="Tháng sau" disabled={month >= currentMonth} onClick={() => moveMonth(1)}><ChevronRight className="size-4" /></IconButton>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-xs" role="group" aria-label="Các ngày trong tháng">
        {weekdays.map(day => <span key={day} aria-hidden="true" className="py-1 font-semibold text-slate-500">{day}</span>)}
        {Array.from({ length: leading }, (_, index) => <span aria-hidden="true" key={`empty-${index}`} />)}
        {Array.from({ length: monthLength }, (_, index) => {
          const day = `${month}-${String(index + 1).padStart(2, '0')}`;
          const endpoint = day === draft?.from || day === draft?.to;
          const selected = !!draft && day >= draft.from && day <= draft.to;
          return <button type="button" key={day} aria-label={formatDateVN(day)} aria-pressed={selected}
            aria-current={day === today ? 'date' : undefined} disabled={day > today}
            className={`min-h-8 rounded font-medium tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600 disabled:text-slate-300 ${
              endpoint ? 'bg-brand-600 text-white' : selected ? 'bg-brand-50 text-brand-700' : 'text-slate-800 hover:bg-slate-100 disabled:hover:bg-transparent'
            }`} onClick={() => chooseDay(day)}>{index + 1}</button>;
        })}
      </div>
      <p aria-live="polite" className="min-h-8 text-xs leading-4 text-slate-600">
        {draft ? `${formatDateVN(draft.from)}${draft.to !== draft.from ? ` – ${formatDateVN(draft.to)}` : ''}${anchor ? ' · Chọn mốc thứ hai để xem một khoảng ngày.' : ''}`
          : 'Bấm một ngày để xem riêng ngày đó, hoặc bấm hai ngày để chọn khoảng.'}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
        <button type="button" className="px-1 text-xs font-semibold text-brand-700 hover:underline" onClick={() => { onApply(null); close(); }}>Tất cả thời gian</button>
        <Button size="sm" disabled={!draft} onClick={() => { if (draft) { onApply(draft); close(); } }}>Áp dụng</Button>
      </div>
    </div>}
  </div>;
}
