import { MyTasksView } from "@/components/task/my-tasks-view";
import { requireActiveUser } from "@/lib/auth";
import { t } from "@/lib/i18n/tr";
import type { Metadata } from "next";
import { getMyTasks, getTeamOptions } from "@/lib/tasks/queries";

export const metadata: Metadata = { title: t.my.title };

export default async function MyTasksPage() {
  const user = await requireActiveUser();
  const [tasks, options] = await Promise.all([getMyTasks(user.id), getTeamOptions(user)]);

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6">
      <div>
        <h1 className="text-xl font-semibold">{t.my.title}</h1>
        <p className="text-sm text-muted-foreground">{t.my.subtitle}</p>
      </div>
      <MyTasksView tasks={tasks} options={options} />
    </main>
  );
}
