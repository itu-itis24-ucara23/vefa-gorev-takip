"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n/tr";

/** Uygulama sayfalarındaki beklenmeyen hatalar: üst çubuk yerinde kalır, içerik yerine bu gösterilir. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertTriangle className="size-6" />
      </span>
      <div className="space-y-1">
        <h1 className="text-lg font-semibold">{t.errors.title}</h1>
        <p className="text-sm text-muted-foreground">{t.errors.body}</p>
        {digest && <p className="pt-1 font-mono text-xs text-muted-foreground/70">#{digest}</p>}
      </div>
      <div className="flex gap-2">
        <Button onClick={() => retry()}>
          <RotateCcw />
          {t.errors.retry}
        </Button>
        <Button variant="outline" nativeButton={false} render={<Link href="/board" />}>
          {t.errors.backToBoard}
        </Button>
      </div>
    </main>
  );
}
