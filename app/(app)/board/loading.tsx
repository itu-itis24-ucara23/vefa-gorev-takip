import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/lib/i18n/tr";

/** Board iskeleti: filtre çubuğu + dört sütun (mobilde sekmeler + tek sütun) */
export default function BoardLoading() {
  return (
    <main
      className="mx-auto flex w-full max-w-screen-2xl flex-1 flex-col gap-4 px-4 py-4"
      aria-busy="true"
      aria-label={t.common.loading}
    >
      <div className="flex gap-2">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-72 max-md:hidden" />
        <Skeleton className="h-8 w-40 max-md:hidden" />
        <Skeleton className="ml-auto h-8 w-24" />
      </div>
      <Skeleton className="h-12 w-full md:hidden" />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, col) => (
          <div key={col} className="space-y-2 rounded-xl bg-muted/50 p-2 max-md:[&:not(:first-child)]:hidden">
            <Skeleton className="h-5 w-28" />
            {Array.from({ length: 3 - (col % 2) }, (_, i) => (
              <Skeleton key={i} className="h-24 w-full bg-background" />
            ))}
          </div>
        ))}
      </div>
    </main>
  );
}
