'use client';

import { useEffect, useMemo, useState } from 'react';
import type { InitialDocument } from '@/components/document-initial-dialog';
import { documentApi, documentPath, type DocumentKind } from '@/lib/document-api';

type DocumentItem = InitialDocument['items'][number];
export type DraftDocumentItem = Omit<DocumentItem, 'unit_price'> & { manualPrice?: number | null };

type PriceSuggestion = {
  item_id: number;
  unit_price: number;
  source_code: string;
  operation_date: string;
};

type PricedItem = Omit<DocumentItem, 'unit_price'> & {
  unit_price: number | null;
  suggestion?: PriceSuggestion;
};

export function useDocumentPrices(kind: DocumentKind, partnerId: number, orderDate: string, items: DraftDocumentItem[]) {
  const itemKey = [...new Set(items.filter(item => item.manualPrice === undefined).map(item => item.item_id))].sort((a, b) => a - b).join(',');
  const scope = `${kind}:${partnerId}:${orderDate}`;
  const [result, setResult] = useState<{ scope: string; prices: Map<number, PriceSuggestion> } | null>(null);

  useEffect(() => {
    if (!itemKey || !orderDate || !partnerId) return;
    const controller = new AbortController();
    const ids = itemKey.split(',');
    void (async () => {
      for (let offset = 0; offset < ids.length && !controller.signal.aborted; offset += 100) {
        const batch = ids.slice(offset, offset + 100);
        const query = new URLSearchParams({ partner_id: String(partnerId), order_date: orderDate, item_ids: batch.join(',') });
        try {
          const response = await documentApi<{ data: PriceSuggestion[] }>(`${documentPath(kind)}/price-suggestions?${query}`, 'GET', undefined, controller.signal);
          if (controller.signal.aborted) return;
          setResult(previous => {
            const prices = new Map(previous?.scope === scope ? previous.prices : undefined);
            for (const id of batch) prices.delete(Number(id));
            for (const quote of response.data) prices.set(quote.item_id, quote);
            return { scope, prices };
          });
        } catch {
          // Prices are suggestions. The operator can enter them during a lookup failure.
          if (controller.signal.aborted) return;
        }
      }
    })();
    return () => controller.abort();
  }, [kind, itemKey, orderDate, partnerId, scope]);

  return useMemo<PricedItem[]>(() => items.map(({ manualPrice, ...item }) => {
    const suggestion = manualPrice === undefined && result?.scope === scope ? result.prices.get(item.item_id) : undefined;
    return { ...item, unit_price: manualPrice === undefined ? suggestion?.unit_price ?? null : manualPrice, suggestion };
  }), [items, result, scope]);
}

export function pricedDocumentItems(lines: PricedItem[]): DocumentItem[] | null {
  const items: DocumentItem[] = [];
  for (const { item_id, bin_id, quantity_ordered, unit_price } of lines) {
    if (unit_price === null) return null;
    items.push({ item_id, bin_id, quantity_ordered, unit_price });
  }
  return items;
}
