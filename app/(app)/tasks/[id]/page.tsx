import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { requireActiveUser } from "@/lib/auth";
import { t } from "@/lib/i18n/tr";
import { getTaskDetail, getTeamOptions } from "@/lib/tasks/queries";
import { TaskPageClient } from "./task-page-client";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Paylaşılabilir görev sayfası. Görevi göremeyen (RLS) kullanıcı "bulunamadı" görür. */
export default async function TaskPage({ params }: PageProps<"/tasks/[id]">) {
  const user = await requireActiveUser();
  const { id } = await params;

  const [detail, options] = await Promise.all([
    UUID_RE.test(id) ? getTaskDetail(id) : Promise.resolve(null),
    getTeamOptions(user),
  ]);

  return (
    <main className="mx-auto w-full max-w-2xl space-y-4 px-4 py-6">
      <Link
        href="/board"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {t.task.backToBoard}
      </Link>
      {detail ? (
        <div className="rounded-xl border bg-card p-5">
          <TaskPageClient detail={detail} options={options} viewer={user} />
        </div>
      ) : (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          {t.task.notFound}
        </p>
      )}
    </main>
  );
}
