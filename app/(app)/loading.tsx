import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/lib/i18n/tr";

/** Görevlerim, Özet, görev sayfası, Üyeler ve Etiketler için genel iskelet */
export default function Loading() {
  return (
    <main
      className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6"
      aria-busy="true"
      aria-label={t.common.loading}
    >
      <div className="space-y-2">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    </main>
  );
}
