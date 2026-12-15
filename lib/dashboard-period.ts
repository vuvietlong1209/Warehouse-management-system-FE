import type { GoodsIssue } from '@/types/warehouse';

export type DashboardPeriod = { from: string; to: string };
export type ExportTrendPoint = DashboardPeriod & { quantity: number; revenue: number };

const dayMs = 86_400_000;
const utcDay = (date: string) => Date.parse(`${date}T00:00:00Z`);
const dayKey = (time: number) => new Date(time).toISOString().slice(0, 10);

export function inDashboardPeriod(date: string, period: DashboardPeriod) {
  const day = date.slice(0, 10);
  return day >= period.from && day <= period.to;
}

export function buildExportTrend(issues: GoodsIssue[], period: DashboardPeriod) {
  const start = utcDay(period.from);
  const end = utcDay(period.to);
  const days = (end - start) / dayMs + 1;
  const bucketDays = Math.ceil(days / 31);
  const bucketMs = bucketDays * dayMs;
  const points: ExportTrendPoint[] = [];
  for (let time = start; time <= end; time += bucketMs) {
    points.push({ from: dayKey(time), to: dayKey(Math.min(time + bucketMs - dayMs, end)), quantity: 0, revenue: 0 });
  }

  for (const issue of issues) {
    if (issue.issue_status !== 'Confirmed' || !inDashboardPeriod(issue.order_date, period)) continue;
    const bucket = points[Math.floor((utcDay(issue.order_date.slice(0, 10)) - start) / bucketMs)];
    for (const line of issue.items) {
      const quantity = Number(line.quantity_ordered) || 0;
      bucket.quantity += quantity;
      bucket.revenue += quantity * (Number(line.unit_price) || 0);
    }
  }
  return { points, bucketDays };
}
