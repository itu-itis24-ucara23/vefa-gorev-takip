import { Plane } from "lucide-react";
import { t } from "@/lib/i18n/tr";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-muted/40 px-4 py-12">
      <div className="flex items-center gap-2 text-lg font-semibold">
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Plane className="size-4" />
        </span>
        {t.app.name}
      </div>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
