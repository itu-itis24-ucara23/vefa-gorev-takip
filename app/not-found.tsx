import { SearchX } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n/tr";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <SearchX className="size-6" />
      </span>
      <div className="space-y-1">
        <h1 className="text-lg font-semibold">{t.errors.notFoundTitle}</h1>
        <p className="text-sm text-muted-foreground">{t.errors.notFoundBody}</p>
      </div>
      <Button nativeButton={false} render={<Link href="/board" />}>
        {t.errors.backToBoard}
      </Button>
    </main>
  );
}
