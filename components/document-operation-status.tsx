import { stateLabel } from '@/lib/document-api';

export function OperationStatus({ value }: { value: string }) {
  return <span className={`document-status ${['Completed','Confirmed'].includes(value) ? 'text-emerald-700' : ['Pending','Draft'].includes(value) ? 'text-amber-700' : value === 'Active' ? 'text-blue-700' : 'text-slate-600'}`}>{stateLabel[value] || value}</span>;
}
