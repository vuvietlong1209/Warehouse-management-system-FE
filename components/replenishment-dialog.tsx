'use client';

import { FilterSelect } from '@/components/filter-select';
import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { AlertTriangle, CalendarClock, PackagePlus, RefreshCw, Search, X } from 'lucide-react';
import { Warehouse } from '@/types/warehouse';
import { Button, EmptyState, StatusBadge, formatDateVN, WholeRowViewport } from '@/components/ui';
import { ForecastCoverageNotice, ForecastCoverage, formatForecastValue } from '@/components/forecast-coverage-notice';
import { DocumentItemOrdersDialog, type DocumentItemOrderScope } from '@/components/document-item-orders-dialog';
import { useWarehouse } from '@/context/WarehouseContext';
import { businessDateISO } from '@/lib/business-date';

export type SelectedReplenishmentItem = { itemId: number };

type ReplenishmentRow = {
  item_id: number;
  item_code: string;
  item_name: string;
  current_stock: number;
  safety_stock: number | null;
  current_week_received: number;
  incoming_quantity: number;
  forecast_next_week: number | null;
  recommended_order_quantity: number | null;
  needs_replenishment: boolean | null;
  warehouse_count: number;
  replenishment_location_count: number;
};

type ReplenishmentResponse = {
  data?: ReplenishmentRow[];
  data_coverage?: ForecastCoverage;
  period?: {
    forecast_week_start: string;
    forecast_week_end: string;
  } | null;
  assumptions?: {
    lead_time_days: number;
    safety_stock_window_weeks: number;
  };
  message?: string;
};

const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
type ResultFilter = 'all' | 'needed' | 'not-needed' | 'unavailable';

export function ReplenishmentDialog({
  warehouses,
  initialWarehouseId,
  actionLabel = 'Lập đơn nhập',
  onUseSelection,
  onClose,
}: {
  warehouses: Warehouse[];
  initialWarehouseId?: number;
  actionLabel?: string;
  onUseSelection: (selection: SelectedReplenishmentItem[], warehouseId?: number) => void;
  onClose: () => void;
}) {
  const { goodsReceipts, partners } = useWarehouse();
  const [warehouseId, setWarehouseId] = useState(initialWarehouseId ? String(initialWarehouseId) : '');
  const [supplierSelection, setSupplierId] = useState('');
  const [search, setSearch] = useState('');
  const [resultFilter, setResultFilter] = useState<ResultFilter>('needed');
  const [rows, setRows] = useState<ReplenishmentRow[]>([]);
  const [period, setPeriod] = useState<ReplenishmentResponse['period']>(null);
  const [assumptions, setAssumptions] = useState({ lead_time_days: 7, safety_stock_window_weeks: 12 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [coverage, setCoverage] = useState<ForecastCoverage | null>(null);
  const [orderScope, setOrderScope] = useState<DocumentItemOrderScope | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const activeWarehouses = useMemo(() => warehouses.filter(warehouse => warehouse.status), [warehouses]);
  const supplierId = partners.some(partner => partner.status && partner.id === Number(supplierSelection)) ? supplierSelection : '';
  const today = businessDateISO();
  const suppliedItems = useMemo(() => {
    const bySupplier = new Map<number, Set<number>>();
    const warehouseIds = new Set(activeWarehouses.map(warehouse => warehouse.id));
    for (const receipt of goodsReceipts) {
      if (receipt.receipt_status !== 'Confirmed' || receipt.internal_transfer || receipt.order_date.slice(0, 10) > today
        || !warehouseIds.has(receipt.warehouse_id) || (warehouseId && receipt.warehouse_id !== Number(warehouseId))) continue;
      const itemIds = bySupplier.get(receipt.partner_id) || new Set<number>();
      for (const line of receipt.items) if (Number(line.quantity_ordered) > 0) itemIds.add(line.item_id);
      if (itemIds.size) bySupplier.set(receipt.partner_id, itemIds);
    }
    return bySupplier;
  }, [activeWarehouses, goodsReceipts, today, warehouseId]);

  const loadRecommendations = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        ...(warehouseId ? { warehouse_id: warehouseId } : {}),
      });
      const response = await fetch(`/api/forecast${params.size ? `?${params}` : ''}`, { cache: 'no-store', signal: controller.signal });
      const body = await response.json() as ReplenishmentResponse;
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(body.message || 'Không tải được lượng hàng cần nhập');
      setRows(body.data || []);
      setCoverage(body.data_coverage || null);
      const available = new Set((body.data || []).filter(row => row.forecast_next_week != null && row.recommended_order_quantity != null).map(row => row.item_id));
      setSelected(previous => new Set([...previous].filter(id => available.has(id))));
      setPeriod(body.period || null);
      setAssumptions(body.assumptions || { lead_time_days: 7, safety_stock_window_weeks: 12 });
    } catch (cause) {
      if (controller.signal.aborted) return;
      setRows([]);
      setError(cause instanceof Error ? cause.message : 'Không tải được lượng hàng cần nhập');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [warehouseId, warehouses]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadRecommendations(), 250);
    return () => { window.clearTimeout(timer); request.current?.abort(); };
  }, [loadRecommendations]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !orderScope) onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose, orderScope]);

  useEffect(() => {
    if (panel.current) panel.current.inert = orderScope !== null;
  }, [orderScope]);

  const closeOrders = () => {
    if (panel.current) panel.current.inert = false;
    setOrderScope(null);
  };

  const searchedRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('vi');
    return rows.filter(row => `${row.item_code} ${row.item_name}`.toLocaleLowerCase('vi').includes(term));
  }, [rows, search]);
  const supplierOptions = useMemo(() => partners.filter(partner => partner.status
    && (partner.id === Number(supplierId) || searchedRows.some(row => suppliedItems.get(partner.id)?.has(row.item_id)))),
  [partners, searchedRows, suppliedItems, supplierId]);

  const supplierItems = suppliedItems.get(Number(supplierId));
  const visibleRows = useMemo(
    () => searchedRows.filter(row => {
      const matchesResult = resultFilter === 'all'
        || (resultFilter === 'needed' && row.recommended_order_quantity != null && row.recommended_order_quantity > 0)
        || (resultFilter === 'not-needed' && row.recommended_order_quantity != null && row.recommended_order_quantity <= 0)
        || (resultFilter === 'unavailable' && row.recommended_order_quantity == null);
      return matchesResult && (!supplierId || supplierItems?.has(row.item_id));
    }),
    [resultFilter, searchedRows, supplierId, supplierItems],
  );
  const totalRecommended = useMemo(
    () => visibleRows.some(row => row.recommended_order_quantity == null) ? null
      : visibleRows.reduce((total, row) => total + Number(row.recommended_order_quantity), 0),
    [visibleRows],
  );
  const totalSafetyStock = useMemo(
    () => visibleRows.some(row => row.safety_stock == null) ? null
      : visibleRows.reduce((total, row) => total + Number(row.safety_stock), 0),
    [visibleRows],
  );
  const selectedWarehouse = warehouseId
    ? activeWarehouses.find(warehouse => warehouse.id === Number(warehouseId))?.name || 'Kho đang chọn'
    : 'Tất cả kho hàng';
  const selectedItems = [...selected].filter(id => (!supplierId || supplierItems?.has(id))
    && rows.some(row => row.item_id === id && row.forecast_next_week != null && row.recommended_order_quantity != null));

  const toggleSelection = (itemId: number) => {
    setSelected(previous => {
      const next = new Set(previous);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  return <>
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div ref={panel} role="dialog" aria-modal="true" aria-hidden={orderScope ? true : undefined} aria-labelledby="replenishment-title" className="ui-dialog proposal-dialog flex max-h-[92vh] w-full max-w-[1440px] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <h2 id="replenishment-title" className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <PackagePlus className="size-5 text-emerald-600" />
            Xem lượng cần nhập
          </h2>
          <button type="button" onClick={onClose} aria-label="Đóng màn hình lượng cần nhập" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
            <X className="size-5" />
          </button>
        </div>

        <div className="grid shrink-0 grid-cols-1 gap-2 border-b border-slate-100 px-4 py-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1.2fr_1fr]">
          <div className="min-w-0">
            <label htmlFor="replenishment-search" className="form-label">Tìm vật tư</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input id="replenishment-search" className="form-control pl-9" placeholder="Mã hoặc tên vật tư..." value={search} onChange={event => setSearch(event.target.value)} />
            </div>
          </div>
          <div className="min-w-0">
            <label htmlFor="replenishment-warehouse" className="form-label">Kho hàng</label>
            <FilterSelect label="Kho hàng cần nhập" id="replenishment-warehouse" className="form-control" value={warehouseId} onChange={value => {
              if (value === warehouseId) return;
              request.current?.abort();
              setLoading(true);
              setWarehouseId(value);
              setSupplierId('');
              setSelected(new Set());
            }}>
              <option value="">Tất cả kho hàng</option>
              {activeWarehouses.map(warehouse => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
            </FilterSelect>
          </div>
          <div className="min-w-0">
            <label htmlFor="replenishment-supplier" className="form-label">Nhà cung cấp</label>
            <FilterSelect label="Nhà cung cấp từng giao hàng" id="replenishment-supplier" className="form-control"
              value={supplierId} disabled={loading || !supplierOptions.length} onChange={value => {
                setSupplierId(value);
                if (value) setSelected(previous => new Set([...previous].filter(id => suppliedItems.get(Number(value))?.has(id))));
              }}>
              <option value="">{!loading && !supplierOptions.length ? 'Không có nhà cung cấp phù hợp' : 'Tất cả nhà cung cấp'}</option>
              {supplierOptions.map(partner => <option key={partner.id} value={partner.id}>{partner.code} · {partner.name}</option>)}
            </FilterSelect>
          </div>
          <div className="min-w-0">
            <label htmlFor="replenishment-result-filter" className="form-label">Trạng thái kết quả</label>
            <FilterSelect label="Trạng thái kết quả nhập hàng" id="replenishment-result-filter" className="form-control" value={resultFilter} onChange={value => setResultFilter(value as ResultFilter)}>
              <option value="all">Tất cả kết quả</option>
              <option value="needed">Cần nhập thêm</option>
              <option value="not-needed">Không cần nhập thêm</option>
              <option value="unavailable">Chưa đủ dữ liệu</option>
            </FilterSelect>
          </div>
          <div className="col-span-full flex flex-wrap items-center justify-end gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <StatusBadge tone="neutral">{selectedWarehouse}</StatusBadge>
              <StatusBadge tone="neutral"><CalendarClock className="size-3.5" /> Lead time {assumptions.lead_time_days} ngày</StatusBadge>
            </div>
          </div>
        </div>

        <div className="proposal-list-body flex min-h-0 flex-1 flex-col px-4 py-3">
          <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs text-slate-600" aria-live="polite">
            <span className="date-value">{period ? `Tuần dự báo ${formatDateVN(period.forecast_week_start)} – ${formatDateVN(period.forecast_week_end)}` : 'Chưa xác định tuần dự báo'}</span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>Hiển thị <strong className="text-slate-900">{visibleRows.length}</strong> vật tư</span>
              <span>Tổng tồn an toàn <strong className="text-blue-700">{formatForecastValue(totalSafetyStock, number)} đơn vị</strong></span>
              <span>Tổng đề xuất <strong className="text-amber-700">{formatForecastValue(totalRecommended, number)} đơn vị</strong></span>
            </div>
          </div>

          {!loading && !error ? <div className="mb-2 shrink-0"><ForecastCoverageNotice coverage={coverage} /></div> : null}

          {error ? (
            <div role="alert" className="mb-3 flex items-center gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <AlertTriangle className="size-5 shrink-0" />
              <span className="flex-1">{error}</span>
              <Button variant="secondary" size="sm" onClick={() => void loadRecommendations()}><RefreshCw className="size-4" />Thử lại</Button>
            </div>
          ) : null}

          <div className="table-container flex min-h-0 flex-col">
            <WholeRowViewport className="min-h-0 flex-1" label="Danh sách lượng cần nhập">
              <table className="document-table proposal-table replenishment-table w-full min-w-[1180px] table-fixed border-collapse text-left">
                <colgroup><col className="w-[4%]" /><col className="w-[10%]" /><col className="w-[16%]" /><col className="w-[8%]" /><col className="w-[8%]" /><col className="w-[9%]" /><col className="w-[9%]" /><col className="w-[10%]" /><col className="w-[11%]" /><col className="w-[15%]" /></colgroup>
                <thead>
                  <tr className="table-header">
                    <th className="px-2 py-2.5 text-center">Chọn</th>
                    <th className="px-2 py-2.5">Mã vật tư</th>
                    <th className="px-2 py-2.5">Tên vật tư</th>
                    <th className="px-2 py-2.5 text-center">Tồn hiện tại</th>
                    <th className="px-2 py-2.5 text-center">Tồn an toàn</th>
                    <th className="px-2 py-2.5 text-center">Hàng đã nhập</th>
                    <th className="px-2 py-2.5 text-center">Hàng đang về</th>
                    <th className="px-2 py-2.5 text-center">Dự báo tuần sau</th>
                    <th className="px-2 py-2.5 text-center">Cần nhập thêm</th>
                    <th className="px-2 py-2.5 text-center">Kết quả</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr><td colSpan={10} className="h-48 text-center text-sm font-medium text-slate-500">Đang tính lượng cần nhập...</td></tr>
                  ) : visibleRows.length === 0 ? (
                    <tr><td colSpan={10}><EmptyState title="Không có kết quả phù hợp" description="Không tìm thấy vật tư phù hợp với bộ lọc hiện tại." /></td></tr>
                  ) : visibleRows.map(row => (
                    <tr key={row.item_id} className="table-row">
                      <td className="px-2 py-2.5 text-center"><input type="checkbox" aria-label={`Chọn ${row.item_code}`} title={row.forecast_next_week == null ? 'Chưa đủ dữ liệu dự báo' : undefined} disabled={row.forecast_next_week == null || row.recommended_order_quantity == null} className="size-4 rounded border-slate-300 disabled:cursor-not-allowed" checked={selected.has(row.item_id)} onChange={() => { if (row.forecast_next_week != null && row.recommended_order_quantity != null) toggleSelection(row.item_id); }} /></td>
                      <td className="whitespace-nowrap px-2 py-2.5">
                        <button type="button" className="document-code text-left hover:underline focus-visible:underline" aria-haspopup="dialog"
                          aria-label={`Xem đơn nhập của ${row.item_code}`}
                          onClick={() => setOrderScope({ kind: 'receipt', warehouseId, warehouseName: selectedWarehouse,
                            item: { id: row.item_id, code: row.item_code, name: row.item_name } })}>
                          {row.item_code}
                        </button>
                      </td>
                      <td className="break-words px-2 py-2.5 font-medium text-slate-900">{row.item_name}</td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-center font-medium tabular-nums">{number.format(row.current_stock)}</td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-center font-semibold tabular-nums text-blue-700">{formatForecastValue(row.safety_stock, number)}</td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-center font-medium tabular-nums">{number.format(row.current_week_received)}</td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-center font-medium tabular-nums">{number.format(row.incoming_quantity)}</td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-center font-semibold tabular-nums text-blue-700" title={row.forecast_next_week == null ? 'Chưa đủ dữ liệu dự báo' : undefined}>{formatForecastValue(row.forecast_next_week, number)}</td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-center font-bold tabular-nums text-amber-700">{formatForecastValue(row.recommended_order_quantity, number)}</td>
                      <td className="px-2 py-2.5 text-center">{row.recommended_order_quantity == null
                        ? <StatusBadge tone="neutral">Chưa đủ dữ liệu</StatusBadge>
                        : row.recommended_order_quantity > 0
                          ? <StatusBadge tone="warning">Cần nhập thêm</StatusBadge>
                          : <StatusBadge tone="success">Không cần nhập thêm</StatusBadge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </WholeRowViewport>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <p className="text-xs font-medium text-slate-600">Đã chọn <strong className="text-slate-900">{selectedItems.length}</strong> sản phẩm</p>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose}>Đóng</Button>
            <Button disabled={loading || !selectedItems.length} onClick={() => {
              if (!loading && selectedItems.length) onUseSelection(selectedItems.map(itemId => ({ itemId })), warehouseId ? Number(warehouseId) : undefined);
            }}><PackagePlus className="size-4" />{actionLabel} ({selectedItems.length})</Button>
          </div>
        </div>
      </div>
    </div>
    {orderScope && <DocumentItemOrdersDialog scope={orderScope} onClose={closeOrders} />}
  </>;
}
