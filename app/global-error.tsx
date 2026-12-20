"use client";

import { t } from "@/lib/i18n/tr";
import "./globals.css";

/** Kök layout'un kendisi hata verirse (çok nadir). Kendi html/body'sini çizer. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="tr">
      <body className="flex min-h-screen items-center justify-center bg-background p-4 font-sans text-foreground">
        <main className="max-w-md space-y-4 text-center">
          <h1 className="text-lg font-semibold">{t.errors.title}</h1>
          <p className="text-sm text-muted-foreground">{t.errors.body}</p>
          <div className="flex justify-center gap-2">
            <button
              type="button"
              onClick={() => retry()}
              className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
            >
              {t.errors.retry}
            </button>
            <a href="/board" className="rounded-md border px-3 py-1.5 text-sm font-medium">
              {t.errors.backToBoard}
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
