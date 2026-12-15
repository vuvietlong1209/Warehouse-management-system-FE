'use client';

import { useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FilterSelect } from '@/components/filter-select';
import { Button, formatDateVN } from '@/components/ui';

export type ForecastDayRange = { from: string; to: string };
type WeekChoice = { week_start: string; week_end: string; is_current: boolean };
const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function addDays(value: string, days: number) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function ForecastWeekPicker({ value, range, weeks, currentWeekStart, onApply }: {
  value: string;
  range: ForecastDayRange | null;
  weeks: WeekChoice[];
  currentWeekStart?: string;
  onApply: (week: string, range: ForecastDayRange | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draftWeek, setDraftWeek] = useState(value);
  const [draftRange, setDraftRange] = useState(range);
  const [anchor, setAnchor] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const liveWeek = weeks.find(week => week.is_current);
  const dataWeek = draftWeek || liveWeek?.week_start || currentWeekStart;
  const days = dataWeek ? weekdays.map((_, index) => addDays(dataWeek, index + 7)) : [];
  const selectedDays = draftRange ? days.filter(day => day >= draftRange.from && day <= draftRange.to) : days;
  const selectedWeekEnd = value ? addDays(value, 6) : liveWeek?.week_end;
  const selectedWeekStart = value || liveWeek?.week_start;
  const weekLabel = selectedWeekStart && selectedWeekEnd
    ? `${formatDateVN(selectedWeekStart)} – ${formatDateVN(selectedWeekEnd)}` : '';
  const label = range ? `${formatDateVN(range.from)} – ${formatDateVN(range.to)}`
    : value ? weekLabel : `Tuần hiện tại${weekLabel ? ` (${weekLabel})` : ''}`;

  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };

  return (
    <div className="relative min-w-0" onKeyDown={event => {
      if (event.key === 'Escape' && open) { event.stopPropagation(); close(); }
    }}>
      <button type="button" ref={trigger} id="forecast-week" aria-label={`Kỳ xem dự báo, ${label}`} aria-expanded={open}
        aria-controls={open ? 'forecast-week-panel' : undefined} title={label}
        className="form-control flex w-full items-center justify-between gap-2 text-left font-medium"
        onClick={() => {
          if (open) { close(); return; }
          setDraftWeek(value); setDraftRange(range); setAnchor(null); setOpen(true);
        }}>
        <span className="min-w-0 truncate">{label}</span><ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-slate-500" />
      </button>
      {open && <div id="forecast-week-panel" role="group" aria-label="Chọn tuần và khoảng ngày dự báo"
        className="absolute right-0 top-full z-40 mt-1.5 w-[min(24rem,calc(100vw-3rem))] space-y-3 rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-xl">
        <div>
          <label htmlFor="forecast-reference-week" className="form-label">Tuần dữ liệu</label>
          <FilterSelect id="forecast-reference-week" label="Tuần dữ liệu" value={draftWeek} className="form-control w-full" onChange={week => {
            setDraftWeek(week); setDraftRange(null); setAnchor(null);
          }}>
            <option value="">Tuần hiện tại{liveWeek ? ` (${formatDateVN(liveWeek.week_start)} – ${formatDateVN(liveWeek.week_end)})` : ''}</option>
            {weeks.filter(week => !week.is_current).map(week => <option key={week.week_start} value={week.week_start}>
              {formatDateVN(week.week_start)} – {formatDateVN(week.week_end)}
            </option>)}
          </FilterSelect>
        </div>
        {!!days.length && <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700">Tuần dự báo {formatDateVN(days[0])} – {formatDateVN(days[6])}</span>
            <button type="button" className="shrink-0 font-semibold text-brand-600 hover:underline" onClick={() => {
              setDraftRange(null); setAnchor(null);
            }}>Cả tuần</button>
          </div>
          <div className="grid grid-cols-7 gap-1" role="group" aria-label="Chọn ngày trong tuần dự báo">
            {days.map((day, index) => {
              const selected = selectedDays.includes(day);
              return <button key={day} type="button" aria-label={`${weekdays[index]} ${formatDateVN(day)}`} aria-pressed={selected}
                className={`flex min-w-0 flex-col items-center gap-0.5 rounded border px-0.5 py-1.5 ${selected ? 'border-brand-200 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}
                onClick={() => {
                  if (!anchor) { setAnchor(day); setDraftRange({ from: day, to: day }); return; }
                  setDraftRange(day < anchor ? { from: day, to: anchor } : { from: anchor, to: day });
                  setAnchor(null);
                }}>
                <span>{weekdays[index]}</span><span className="font-semibold tabular-nums">{day.slice(8)}/{day.slice(5, 7)}</span>
              </button>;
            })}
          </div>
          <p aria-live="polite" className="text-slate-600">
            {draftRange ? <><strong>Đã chọn {selectedDays.length} ngày</strong>{anchor ? '. Chọn ngày kết thúc hoặc bấm Áp dụng.' : ` · ${formatDateVN(draftRange.from)} – ${formatDateVN(draftRange.to)}`}</>
              : 'Chọn hai mốc để xem từ 1 đến 7 ngày liên tiếp.'}
          </p>
        </div>}
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={close}>Hủy</Button>
          <Button size="sm" onClick={() => {
            const fullWeek = draftRange?.from === days[0] && draftRange?.to === days[6];
            onApply(draftWeek, fullWeek ? null : draftRange);
            close();
          }}>Áp dụng</Button>
        </div>
      </div>}
    </div>
  );
}
