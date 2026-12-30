import { cn } from "../../lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-[14px] bg-linen/70", className)}
    />
  );
}

/** Shaped like a real SessionCard (16:10 cover + host + serif title + meta + price/CTA). */
export function SessionCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col overflow-hidden rounded-[20px] border border-linen bg-white shadow-soft"
    >
      <Skeleton className="aspect-[16/10] w-full rounded-none" />
      <div className="space-y-3 p-5">
        <div className="flex items-center gap-2">
          <Skeleton className="h-6 w-6 rounded-full" />
          <Skeleton className="h-3.5 w-28" />
        </div>
        <Skeleton className="h-6 w-4/5" />
        <Skeleton className="h-3.5 w-1/2" />
        <div className="flex items-center justify-between border-t border-ivory pt-4">
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-11 w-24 rounded-full" />
        </div>
      </div>
    </div>
  );
}

/** Shaped like SessionDetailPage (breadcrumb + cover + main content + sticky booking card). */
export function SessionDetailSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-64 w-full rounded-[20px] sm:h-72" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <Skeleton className="h-6 w-32 rounded-full" />
          <Skeleton className="h-10 w-3/4" />
          <div className="flex items-center gap-3 rounded-[20px] border border-linen bg-white p-4">
            <Skeleton className="h-12 w-12 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-36" />
            </div>
          </div>
          <div className="space-y-2.5 rounded-[20px] border border-linen bg-white p-6">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
        <div className="lg:col-span-4">
          <div className="space-y-4 rounded-[20px] border border-linen bg-white p-6">
            <Skeleton className="h-8 w-24" />
            <div className="space-y-3 border-y border-ivory py-4">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-2 w-full rounded-full" />
            </div>
            <Skeleton className="h-[52px] w-full rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Shaped like a booking or creator session list/table row. */
export function TableRowSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-linen bg-white p-5 shadow-soft"
    >
      <div className="min-w-[200px] flex-1 space-y-2">
        <Skeleton className="h-5 w-2/5" />
        <Skeleton className="h-3.5 w-3/5" />
      </div>
      <Skeleton className="h-7 w-24 rounded-full" />
    </div>
  );
}
