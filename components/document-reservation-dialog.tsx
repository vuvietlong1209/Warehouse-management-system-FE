'use client';

import { useCallback, useEffect, useState } from 'react';
import { PackageCheck, RefreshCw } from 'lucide-react';
import { DocumentModal } from '@/components/document-modal';
import { Button } from '@/components/ui';
import { documentApi, fmt } from '@/lib/document-api';

export type ReservationLine = {
  detail_id: number;
  item_id: number;
  bin_id: number;
  item_code: string;
  item_name: string;
  unit: string;
  bin_code?: string;
  bin_description: string;
  quantity_ordered: number;
  remaining_quantity: number;
  reserved_quantity: number;
  max_reservable_quantity: number;
  minimum?: number;
};

type ReservationChoice = ReservationLine & { quantity: number };
type ReservationOptions = {
  code: string;
  revision: number;
  lifecycle_status: 'Draft' | 'Active';
  items: ReservationLine[];
};

export function ReservationDialog({ title, rows, busy, adjusting = false, loadError, onClose, onReload, onSave }: {
  title: string;
  rows: ReservationLine[] | null;
  busy: boolean;
  adjusting?: boolean;
  loadError?: string;
  onClose: () => void;
  onReload?: () => void;
  onSave: (rows: ReservationChoice[]) => Promise<void>;
}) {
  const [values, setValues] = useState<Record<number, string>>({});
  const [error, setError] = useState('');
  const valueOf = (row: ReservationLine) => values[row.detail_id] ?? String(adjusting ? row.reserved_quantity : row.max_reservable_quantity);
  const choices = (rows || []).map(row => ({ ...row, quantity: valueOf(row) === '' ? NaN : Number(valueOf(row)) }));
  const total = choices.reduce((sum, row) => sum + (Number.isFinite(row.quantity) ? row.quantity : 0), 0);
  const invalid = choices.some(row => !Number.isFinite(row.quantity) || row.quantity < (row.minimum ?? 0)
    || row.quantity > row.max_reservable_quantity);
  const changed = choices.some(row => row.quantity !== row.reserved_quantity);
  const invalidFirst = choices.some(row => (row.minimum || 0) > row.max_reservable_quantity);
  const warning = invalidFirst ? 'Lượng xuất lần đầu vượt mức có thể giữ. Hãy quay lại sửa lượng xuất lần đầu.' : '';
  const canSave = !busy && changed && !invalid && (adjusting || total > 0);

  return <DocumentModal title={title} onClose={onClose} busy={busy} wide className="document-reservation-dialog"
    actions={onReload && <Button size="sm" variant="secondary" disabled={busy}
      onClick={() => { setError(''); setValues({}); onReload(); }}><RefreshCw className="size-3.5" />Làm mới</Button>}>
    <form className="flex min-h-0 flex-col" onSubmit={async event => {
      event.preventDefault();
      if (!canSave) return;
      setError('');
      try { await onSave(choices); }
      catch (e) { setError((e as Error).message); }
    }}>
      {!rows && !loadError && <p role="status" className="px-4 py-5 text-sm text-slate-600">Đang tải số lượng có thể giữ…</p>}
      {!!choices.length && <div className="min-h-0 overflow-auto px-4 pb-3">
        <table className="document-table w-full table-fixed text-left">
          <colgroup>
            <col className="w-11" /><col className="w-[13%]" /><col />
            <col className="w-[8%]" /><col className="w-[24%]" />
            <col className="w-[10%]" /><col className="w-[12%]" /><col className="w-[13%]" />
          </colgroup>
          <thead className="sticky top-0 bg-slate-50"><tr className="table-header">
            <th scope="col" className="text-center">STT</th>
            <th scope="col">Mã sản phẩm</th>
            <th scope="col">Tên sản phẩm</th>
            <th scope="col" className="text-center">Đơn vị tính</th>
            <th scope="col">Vị trí</th>
            <th scope="col" className="text-center">Lượng yêu cầu</th>
            <th scope="col" className="text-center">Có thể giữ tối đa</th>
            <th scope="col" className="text-center">Lượng giữ chỗ</th>
          </tr></thead>
          <tbody>{choices.map((row, index) => <tr key={row.detail_id} className="border-b border-slate-100">
            <td className="text-center tabular-nums">{index + 1}</td>
            <td className="break-words font-semibold text-blue-700">{row.item_code}</td>
            <td className="break-words font-medium">{row.item_name}</td>
            <td className="break-words text-center">{row.unit || '—'}</td>
            <td className="break-words">{[row.bin_code, row.bin_description].filter(Boolean).join(' · ') || '—'}</td>
            <td className="text-center tabular-nums">{fmt(row.quantity_ordered)}</td>
            <td className={`px-2 py-2 text-center font-semibold tabular-nums ${row.max_reservable_quantity < row.remaining_quantity ? 'text-amber-700' : 'text-slate-900'}`}>{fmt(row.max_reservable_quantity)}</td>
            <td className="px-2 py-2 text-center">
              <input type="number" required step="0.01" min={row.minimum ?? 0} max={row.max_reservable_quantity}
                disabled={busy || (row.max_reservable_quantity === 0 && row.reserved_quantity === 0)} value={valueOf(row)}
                aria-label={`Lượng giữ chỗ dòng ${index + 1} · ${row.item_code}`}
                onChange={event => setValues(current => ({ ...current, [row.detail_id]: event.target.value }))}
                className="form-control mx-auto !min-h-8 w-full max-w-24 text-center tabular-nums" />
              {adjusting && <p className="mt-1 text-xs text-slate-600">Đang giữ {fmt(row.reserved_quantity)}</p>}
              {!!row.minimum && <p className="mt-1 text-xs text-slate-600">Xuất lần đầu {fmt(row.minimum)}</p>}
            </td>
          </tr>)}</tbody>
        </table>
      </div>}
      {(error || loadError || warning) && <p role="alert" className="px-4 pb-2 text-sm text-rose-700">{error || loadError || warning}</p>}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-slate-50 px-4 py-2">
        <p className="text-sm">Tổng giữ chỗ <strong className="ml-1 tabular-nums">{fmt(total)}</strong></p>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={busy} onClick={onClose}>Hủy</Button>
          <Button size="sm" type="submit" disabled={!canSave}><PackageCheck className="size-4" />Xác nhận giữ chỗ</Button>
        </div>
      </footer>
    </form>
  </DocumentModal>;
}

export function ExistingReservationDialog({ url, code, busy, onClose, onSave }: {
  url: string;
  code: string;
  busy: boolean;
  onClose: () => void;
  onSave: (body: unknown) => Promise<void>;
}) {
  const [options, setOptions] = useState<ReservationOptions | null>(null);
  const [loadError, setLoadError] = useState('');
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion(value => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    setOptions(null);
    setLoadError('');
    void documentApi<ReservationOptions>(url, 'GET', undefined, controller.signal)
      .then(result => { if (!controller.signal.aborted) setOptions(result); })
      .catch(error => { if (!controller.signal.aborted) setLoadError(error.message); });
    return () => controller.abort();
  }, [url, version]);

  return <ReservationDialog title={`Giữ chỗ · ${code}`} rows={options?.items || null} busy={busy} loadError={loadError}
    adjusting={options?.lifecycle_status === 'Active'} onClose={onClose} onReload={reload}
    onSave={async selected => {
      if (!options) return;
      await onSave({ confirm_reserve: true, base_revision: options.revision,
        items: selected.map(row => ({ detail_id: row.detail_id, quantity: row.quantity, expected_reserved_quantity: row.reserved_quantity })) });
    }} />;
}

