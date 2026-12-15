export default function Loading() {
  return (
    <div role="status" className="flex min-h-[40vh] items-center justify-center gap-3 text-sm font-medium text-slate-600">
      <span aria-hidden="true" className="size-5 rounded-full border-2 border-slate-200 border-t-brand-600 motion-safe:animate-spin" />
      Đang mở trang…
    </div>
  );
}
