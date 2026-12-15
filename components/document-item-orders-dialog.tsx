'use client';

import { useEffect, useState } from 'react';
import { DocumentModal } from '@/components/document-modal';
import { OperationStatus } from '@/components/document-operation-status';
import { Button, CatalogPagination, formatDateVN } from '@/components/ui';
import { documentApi, documentPath, fmt, type ManagedDocument } from '@/lib/document-api';
import type { Bin, Item } from '@/types/warehouse';

export type DocumentItemOrderScope = {
  item: Pick<Item, 'id' | 'code' | 'name'>;
  warehouseName: string;
} & (
  { kind: 'issue'; bin: Pick<Bin, 'id' | 'location_id' | 'description'>; unit: string }
  | { kind: 'receipt'; warehouseId: string }
);

type ItemOrder = Pick<ManagedDocument, 'id' | 'code' | 'order_date' | 'lifecycle_status' | 'fulfilled_quantity'> & {
  quantity_ordered: number;
  reserved_quantity?: number;
  incoming_quantity?: number;
  warehouse_name?: string;
};

type OrderPage = {
  data: ItemOrder[];
  pagination: { page: number; total: number; total_pages: number };
};

export function DocumentItemOrdersDialog({ scope, onClose }: { scope: DocumentItemOrderScope; onClose: () => void }) {
  const { item, kind, warehouseName } = scope;
  const receipt = kind === 'receipt';
  const noun = receipt ? 'nhập' : 'xuất';
  const binId = scope.kind === 'issue' ? scope.bin.id : undefined;
  const warehouseId = scope.kind === 'receipt' ? scope.warehouseId : '';
  const showWarehouse = receipt && !warehouseId;
  const columns = showWarehouse ? 7 : 6;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<OrderPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
    if (binId !== undefined) query.set('bin_id', String(binId));
    if (warehouseId) query.set('warehouse_id', warehouseId);
    setLoading(true);
    setError('');
    void documentApi<OrderPage>(`${documentPath(kind)}/items/${item.id}/orders?${query}`, 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(cause => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : `Không tải được đơn ${noun}.`);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [item.id, kind, noun, binId, warehouseId, page, pageSize, reload]);

  const orders = loading || error ? [] : result?.data || [];

  return (
    <DocumentModal title={`Đơn ${noun} của vật tư ${item.code} · ${item.name}`} onClose={onClose} wide>
      <div className="min-h-0 space-y-3 overflow-y-auto p-4">
        <p className="text-sm text-slate-600">
          <strong className="font-semibold text-slate-800">{warehouseName}</strong>
          {scope.kind === 'issue' && <> · BIN-{scope.bin.location_id}{scope.bin.description ? ` · ${scope.bin.description}` : ''}{scope.unit ? ` · ĐVT ${scope.unit}` : ''}</>}
        </p>
        <div className="data-scroll max-h-[48dvh] rounded-lg border border-slate-200" tabIndex={0} aria-label={`Các đơn ${noun} theo vật tư`} aria-busy={loading}>
          <table className={`document-table w-full text-left ${showWarehouse ? 'min-w-[800px]' : 'min-w-[690px]'}`}>
            <thead className="sticky top-0 z-10"><tr className="table-header">
              <th scope="col" className="px-3 py-2.5">Mã đơn</th>
              <th scope="col" className="px-3 py-2.5">Ngày lập</th>
              {showWarehouse && <th scope="col" className="px-3 py-2.5">Kho hàng</th>}
              <th scope="col" className="px-3 py-2.5">Trạng thái</th>
              <th scope="col" className="px-3 py-2.5 text-right">Lượng yêu cầu</th>
              <th scope="col" className="px-3 py-2.5 text-right" title={receipt ? 'Lượng thuộc các lần nhập đang chờ xác nhận' : undefined}>{receipt ? 'Đang về' : 'Đang giữ chỗ'}</th>
              <th scope="col" className="px-3 py-2.5 text-right" title={receipt ? 'Tổng lượng đã xác nhận của đơn' : undefined}>Đã {noun}</th>
            </tr></thead>
            <tbody>
              {loading && <tr><td colSpan={columns} className="px-4 py-7 text-center text-slate-600" role="status">Đang tải đơn {noun}…</td></tr>}
              {error && <tr><td colSpan={columns} className="px-4 py-5 text-center"><p role="alert" className="mb-3 text-rose-700">{error}</p><Button size="sm" variant="secondary" onClick={() => setReload(value => value + 1)}>Thử lại</Button></td></tr>}
              {!loading && !error && !orders.length && <tr><td colSpan={columns} className="px-4 py-7 text-center text-slate-600">Chưa có đơn {noun} cho vật tư{showWarehouse ? '.' : receipt ? ' tại kho này.' : ' tại vị trí này.'}</td></tr>}
              {orders.map(order => (
                <tr key={order.id} className="table-row">
                  <td className="document-code px-3 py-2.5">{order.code}</td>
                  <td className="document-date px-3 py-2.5">{formatDateVN(order.order_date)}</td>
                  {showWarehouse && <td className="px-3 py-2.5">{order.warehouse_name || '—'}</td>}
                  <td className="px-3 py-2.5"><OperationStatus value={order.lifecycle_status} /></td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{fmt(order.quantity_ordered)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{fmt(receipt ? order.incoming_quantity : order.reserved_quantity)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{fmt(order.fulfilled_quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!error && result && result.pagination.total > 5 && <CatalogPagination page={result.pagination.page} totalPages={result.pagination.total_pages} pageSize={pageSize} disabled={loading}
          onPageChange={setPage} onPageSizeChange={size => { setPageSize(size); setPage(1); }} />}
      </div>
    </DocumentModal>
  );
}
