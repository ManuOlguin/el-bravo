import { Skeleton } from "@/src/components/ui";

export default function GroupLoading() {
  return (
    <div aria-busy="true" aria-label="Cargando grupo">
      <div className="mb-3 flex min-h-11 items-center gap-3">
        <Skeleton className="h-8 w-8 rounded-2xl" />
        <Skeleton className="h-7 w-1/2" />
      </div>
      <div className="mb-4 flex items-start gap-3">
        <Skeleton className="h-18 w-18 shrink-0 rounded-[16px]" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-11 w-32 rounded-2xl" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
        <Skeleton className="h-136 w-full rounded-card" />
        <div className="space-y-3">
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-36 w-full rounded-card" />
          <Skeleton className="h-36 w-full rounded-card" />
        </div>
      </div>
    </div>
  );
}
