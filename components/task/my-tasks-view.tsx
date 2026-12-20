"use client";

import { Hourglass, Paperclip } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { WeekLabel } from "@/components/board/week-picker";
import { useRealtimeRefresh } from "@/components/board/use-realtime-refresh";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n/tr";
import { STATUSES, type BoardTask, type TagInfo, type TeamOptions } from "@/lib/tasks/types";
import { cn } from "@/lib/utils";
import { currentWeekStart } from "@/lib/week";
import { DueDate, StatusBadge, TagBadge, TeamBadge } from "./badges";

/** Görevlerim: haftalara göre gruplu liste (en yeni hafta üstte). */
export function MyTasksView({ tasks, options }: { tasks: BoardTask[]; options: TeamOptions }) {
  useRealtimeRefresh("my-tasks");
  const [hideDone, setHideDone] = useState(false);
  const thisWeek = currentWeekStart();

  const teamsById = useMemo(() => new Map(options.teams.map((tm) => [tm.id, tm])), [options]);
  const tagsById = useMemo(() => {
    const map = new Map<string, TagInfo>();
    for (const list of Object.values(options.tagsByTeam)) for (const tag of list) map.set(tag.id, tag);
    return map;
  }, [options]);

  const weeks = useMemo(() => {
    const byWeek = new Map<string, BoardTask[]>();
    for (const task of tasks) {
      const list = byWeek.get(task.weekStart) ?? [];
      list.push(task);
      byWeek.set(task.weekStart, list);
    }
    return [...byWeek.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([week, list]) => [
        week,
        list.sort(
          (a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || a.position - b.position,
        ),
      ] as const);
  }, [tasks]);

  if (tasks.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        {t.my.empty}
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => setHideDone((v) => !v)} aria-pressed={hideDone}>
          {hideDone ? t.my.showDone : t.my.hideDone}
        </Button>
      </div>

      {weeks.map(([week, list]) => {
        const shown = hideDone ? list.filter((task) => task.status !== "done") : list;
        const open = list.filter((task) => task.status !== "done").length;
        return (
          <section key={week} className="space-y-2" aria-label={week}>
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <span className={cn(week === thisWeek && "text-primary")}>
                <WeekLabel weekStart={week} />
                {week === thisWeek && ` · ${t.board.week.current}`}
              </span>
              <span className="text-xs font-normal text-muted-foreground">{t.my.openCount(open)}</span>
            </h2>
            {shown.length === 0 ? (
              <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{t.my.allDone}</p>
            ) : (
              <ul className="divide-y rounded-lg border bg-card">
                {shown.map((task) => {
                  const team = teamsById.get(task.teamId);
                  const tags = task.tagIds.flatMap((id) => tagsById.get(id) ?? []);
                  const waiting = task.status === "waiting" ? task.waitingNote?.split("\n")[0] : null;
                  return (
                    <li key={task.id}>
                      <Link
                        href={`/tasks/${task.id}`}
                        className={cn(
                          "flex flex-col gap-1.5 p-3 outline-none hover:bg-muted/50 focus-visible:bg-muted sm:flex-row sm:items-center sm:gap-3",
                          task.status === "done" && "text-muted-foreground",
                        )}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="truncate text-sm font-medium">{task.title}</p>
                          {waiting && (
                            <p className="flex items-center gap-1 text-xs text-amber-700">
                              <Hourglass className="size-3 shrink-0" />
                              <span className="truncate">{waiting}</span>
                            </p>
                          )}
                          {tags.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {tags.map((tag) => (
                                <TagBadge key={tag.id} tag={tag} />
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {team && <TeamBadge team={team} />}
                          {task.dueDate && <DueDate date={task.dueDate} done={task.status === "done"} />}
                          {task.status === "done" && task.hasOutput && (
                            <Paperclip className="size-3.5 text-green-700" aria-label={t.board.card.hasOutput} />
                          )}
                          <StatusBadge status={task.status} />
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
