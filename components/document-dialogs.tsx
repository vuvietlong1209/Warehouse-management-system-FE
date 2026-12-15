'use client';

import dynamic from 'next/dynamic';

function DialogLoading() {
  return (
    <div role="status" className="pointer-events-none fixed bottom-5 right-5 z-50 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-700 shadow-md">
      Đang mở cửa sổ…
    </div>
  );
}

export const DocumentProcessingDialog = dynamic(
  () => import('@/components/document-processing').then(module => module.DocumentProcessingDialog),
  { ssr: false, loading: DialogLoading },
);
export const DocumentInitialDialog = dynamic(
  () => import('@/components/document-initial-dialog').then(module => module.DocumentInitialDialog),
  { ssr: false, loading: DialogLoading },
);
export const IssueAvailabilityDialog = dynamic(
  () => import('@/components/issue-availability-dialog').then(module => module.IssueAvailabilityDialog),
  { ssr: false, loading: DialogLoading },
);
export const ReplenishmentDialog = dynamic(
  () => import('@/components/replenishment-dialog').then(module => module.ReplenishmentDialog),
  { ssr: false, loading: DialogLoading },
);
