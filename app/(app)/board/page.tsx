import { BoardView } from "@/components/board/board-view";
import { requireActiveUser } from "@/lib/auth";
import { ALL_WEEKS, parseBoardFilters } from "@/lib/board-filters";
import { t } from "@/lib/i18n/tr";
import type { Metadata } from "next";
import { getBoardTasks, getTaskDetail, getTeamOptions } from "@/lib/tasks/queries";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const metadata: Metadata = { title: t.board.title };

export default async function BoardPage({ searchParams }: PageProps<"/board">) {
  const user = await requireActiveUser();
  const params = await searchParams;
  const options = await getTeamOptions(user);

  if (options.teams.length === 0) {
    return (
      <main className="mx-auto w-full max-w-screen-2xl px-4 py-10">
        <h1 className="sr-only">{t.board.title}</h1>
        <p className="mx-auto max-w-md rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          {t.board.noTeams}
        </p>
      </main>
    );
  }

  const filters = parseBoardFilters(params, {
    teamSlugs: options.teams.map((tm) => tm.slug),
    isAdmin: user.isAdmin,
  });
  const teamIds = options.teams
    .filter((tm) => filters.team === "all" || tm.slug === filters.team)
    .map((tm) => tm.id);

  const taskParam = typeof params.task === "string" && UUID_RE.test(params.task) ? params.task : null;

  const [tasks, detail] = await Promise.all([
    getBoardTasks(teamIds, filters.week === ALL_WEEKS ? null : filters.week),
    taskParam ? getTaskDetail(taskParam) : Promise.resolve(null),
  ]);

  return (
    <BoardView
      viewer={user}
      filters={filters}
      tasks={tasks}
      options={options}
      openTaskId={taskParam}
      detail={detail}
    />
  );
}
