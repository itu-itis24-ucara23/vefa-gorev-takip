import { CalendarX2, Hourglass, UserX } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardWeekPicker } from "@/components/dashboard/dashboard-week-picker";
import { DueDate, STATUS_STYLE, StatusBadge, StatusDot, TeamBadge } from "@/components/task/badges";
import { UserAvatar } from "@/components/user-avatar";
import { requireActiveUser } from "@/lib/auth";
import {
  emptyCounts,
  getDashboard,
  type AttentionTask,
  type StatusCounts,
} from "@/lib/dashboard/queries";
import { t } from "@/lib/i18n/tr";
import type { Metadata } from "next";
import { canSeeDashboard, displayName, leaderTeamIds } from "@/lib/permissions";
import { getTeamOptions } from "@/lib/tasks/queries";
import { STATUSES, type TeamInfo, type TeamMemberInfo } from "@/lib/tasks/types";
import { cn } from "@/lib/utils";
import { currentWeekStart, formatShortDate, formatWeekRange, isWeekStart } from "@/lib/week";

export const metadata: Metadata = { title: t.dashboard.title };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireActiveUser();
  if (!canSeeDashboard(user)) redirect("/board");

  const params = await searchParams;
  const weekParam = typeof params.week === "string" ? params.week : undefined;
  const week = isWeekStart(weekParam) ? weekParam : currentWeekStart();

  // Admin tüm ekipleri, lider yalnızca liderliğini yaptığı ekipleri görür.
  const options = await getTeamOptions(user);
  const led = new Set(leaderTeamIds(user));
  const teams = options.teams.filter((tm) => user.isAdmin || led.has(tm.id));
  const data = await getDashboard(
    teams.map((tm) => tm.id),
    week,
  );

  const teamById = new Map(teams.map((tm) => [tm.id, tm]));
  const showTeam = teams.length > 1;

  // Kişiler: gösterilen ekiplerin üyeleri (devre dışı olanlar yalnızca açık görevi varsa)
  const people = new Map<string, { person: TeamMemberInfo; teams: TeamInfo[] }>();
  for (const team of teams) {
    for (const m of options.membersByTeam[team.id] ?? []) {
      if (!m.active && !data.openByUser[m.id]) continue;
      const entry = people.get(m.id) ?? { person: m, teams: [] };
      entry.teams.push(team);
      people.set(m.id, entry);
    }
  }
  const load = [...people.values()]
    .map((p) => ({ ...p, counts: data.openByUser[p.person.id] ?? emptyCounts() }))
    .map((p) => ({ ...p, open: p.counts.not_started + p.counts.in_progress + p.counts.waiting }))
    .sort((a, b) => b.open - a.open || displayName(a.person).localeCompare(displayName(b.person), "tr"));
  const personById = new Map([...people.values()].map((p) => [p.person.id, p.person]));

  return (
    <main className="mx-auto w-full max-w-screen-2xl space-y-8 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{t.dashboard.title}</h1>
          <p className="text-sm text-muted-foreground">
            {t.dashboard.subtitle(
              user.isAdmin ? t.dashboard.allTeams : teams.map((tm) => tm.name).join(", "),
            )}
          </p>
        </div>
        <DashboardWeekPicker week={week} />
      </div>

      {/* Ekip kartları */}
      <section aria-labelledby="teams-title" className="space-y-3">
        <h2 id="teams-title" className="sr-only">
          {t.dashboard.teamsTitle}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {teams.map((team) => (
            <TeamCard key={team.id} team={team} week={week} counts={data.countsByTeam[team.id] ?? emptyCounts()} />
          ))}
        </div>
      </section>

      {/* Dikkat gerektirenler */}
      <section aria-labelledby="attention-title" className="space-y-3">
        <div>
          <h2 id="attention-title" className="text-base font-semibold">
            {t.dashboard.attentionTitle}
          </h2>
          <p className="text-xs text-muted-foreground">{t.dashboard.attentionHint}</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <AttentionCard
            title={t.dashboard.overdue}
            icon={<CalendarX2 className="size-4 text-red-600" />}
            count={data.overdue.length}
            empty={t.dashboard.overdueEmpty}
          >
            {data.overdue.map((task) => (
              <TaskRow key={task.id} task={task} team={showTeam ? teamById.get(task.teamId) : undefined} people={personById}>
                <span className="font-medium text-red-600">{t.dashboard.overdueBy(task.daysLate)}</span>
                <span>· {t.dashboard.dueOn(formatShortDate(task.dueDate!))}</span>
              </TaskRow>
            ))}
          </AttentionCard>

          <AttentionCard
            title={t.dashboard.longWaiting}
            icon={<Hourglass className="size-4 text-amber-600" />}
            count={data.longWaiting.length}
            empty={t.dashboard.longWaitingEmpty}
          >
            {data.longWaiting.map((task) => (
              <TaskRow key={task.id} task={task} team={showTeam ? teamById.get(task.teamId) : undefined} people={personById}>
                <span className="font-medium text-amber-700">{t.dashboard.waitingFor(task.waitingDays)}</span>
                {task.waitingNote && (
                  <span className="block w-full truncate text-amber-900">⏳ {task.waitingNote.split("\n")[0]}</span>
                )}
              </TaskRow>
            ))}
          </AttentionCard>

          <AttentionCard
            title={t.dashboard.unassigned}
            icon={<UserX className="size-4 text-slate-500" />}
            count={data.unassigned.length}
            empty={t.dashboard.unassignedEmpty}
          >
            {data.unassigned.map((task) => (
              <TaskRow key={task.id} task={task} team={showTeam ? teamById.get(task.teamId) : undefined} people={personById}>
                <StatusBadge status={task.status} />
                <span>{t.dashboard.weekOf(formatWeekRange(task.weekStart))}</span>
                {task.dueDate && <DueDate date={task.dueDate} />}
              </TaskRow>
            ))}
          </AttentionCard>
        </div>
      </section>

      {/* Kişi bazlı yük */}
      <section aria-labelledby="load-title" className="space-y-3">
        <div>
          <h2 id="load-title" className="text-base font-semibold">
            {t.dashboard.loadTitle}
          </h2>
          <p className="text-xs text-muted-foreground">{t.dashboard.loadHint}</p>
        </div>
        {load.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            {t.dashboard.loadEmpty}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">{t.dashboard.loadPerson}</th>
                  {showTeam && <th scope="col" className="px-3 py-2 font-medium">{t.dashboard.loadTeams}</th>}
                  {(["not_started", "in_progress", "waiting"] as const).map((s) => (
                    <th key={s} scope="col" className="px-3 py-2 text-right font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <StatusDot status={s} />
                        {t.status[s]}
                      </span>
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2 text-right font-medium">{t.dashboard.loadOpen}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {load.map(({ person, teams: personTeams, counts, open }) => {
                  const boardTeam = personTeams.length === 1 ? personTeams[0].slug : "all";
                  const name = displayName(person);
                  return (
                    <tr key={person.id} className={cn(!person.active && "text-muted-foreground")}>
                      <td className="px-3 py-2">
                        <Link
                          href={`/board?team=${boardTeam}&week=${week}&person=${person.id}`}
                          className="flex items-center gap-2 hover:underline"
                          aria-label={t.dashboard.showOnBoard(name)}
                        >
                          <UserAvatar user={person} size="sm" />
                          <span className="truncate">{name}</span>
                        </Link>
                      </td>
                      {showTeam && (
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1">
                            {personTeams.map((tm) => (
                              <TeamBadge key={tm.id} team={tm} />
                            ))}
                          </div>
                        </td>
                      )}
                      {(["not_started", "in_progress", "waiting"] as const).map((s) => (
                        <td
                          key={s}
                          className={cn("px-3 py-2 text-right tabular-nums", counts[s] === 0 && "text-muted-foreground/60")}
                        >
                          {counts[s]}
                        </td>
                      ))}
                      <td className={cn("px-3 py-2 text-right font-semibold tabular-nums", open === 0 && "text-muted-foreground/60")}>
                        {open}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

function TeamCard({ team, week, counts }: { team: TeamInfo; week: string; counts: StatusCounts }) {
  const total = STATUSES.reduce((sum, s) => sum + counts[s], 0);
  const summary = STATUSES.map((s) => `${t.status[s]}: ${counts[s]}`).join(", ");
  return (
    <article className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex items-center gap-2">
        <span className="size-2.5 rounded-full" style={{ backgroundColor: team.color }} aria-hidden />
        <h3 className="font-semibold">
          <Link href={`/board?team=${team.slug}&week=${week}`} className="hover:underline">
            {team.name}
          </Link>
        </h3>
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">
          {total > 0 ? t.dashboard.progress(counts.done, total) : t.dashboard.totalTasks(0)}
        </span>
      </div>

      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={summary}>
        {total > 0 &&
          STATUSES.map((s) =>
            counts[s] > 0 ? (
              <span
                key={s}
                className={cn("h-full", STATUS_STYLE[s].dot)}
                style={{ width: `${(counts[s] / total) * 100}%` }}
              />
            ) : null,
          )}
      </div>

      {total === 0 ? (
        <p className="text-sm text-muted-foreground">{t.dashboard.noTasksThisWeek}</p>
      ) : (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
          {STATUSES.map((s) => (
            <div key={s} className="flex items-center gap-1.5">
              <StatusDot status={s} />
              <dt className="truncate text-muted-foreground">{t.status[s]}</dt>
              <dd className="ml-auto font-medium tabular-nums">{counts[s]}</dd>
            </div>
          ))}
        </dl>
      )}
    </article>
  );
}

function AttentionCard({
  title,
  icon,
  count,
  empty,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  count: number;
  empty: string;
  children: React.ReactNode;
}) {
  return (
    <article className="flex min-w-0 flex-col rounded-lg border bg-card">
      <div className="flex items-center gap-2 border-b px-3 py-2.5">
        {icon}
        <h3 className="text-sm font-medium">{title}</h3>
        <span
          className={cn(
            "ml-auto rounded-full px-2 text-xs font-medium tabular-nums",
            count > 0 ? "bg-foreground text-background" : "bg-muted text-muted-foreground",
          )}
        >
          {count}
        </span>
      </div>
      {count === 0 ? (
        <p className="px-3 py-4 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="max-h-96 divide-y overflow-y-auto">{children}</ul>
      )}
    </article>
  );
}

function TaskRow({
  task,
  team,
  people,
  children,
}: {
  task: AttentionTask;
  team?: TeamInfo;
  people: Map<string, TeamMemberInfo>;
  children: React.ReactNode;
}) {
  const assignees = task.assigneeIds.flatMap((id) => people.get(id) ?? []);
  return (
    <li>
      <Link href={`/tasks/${task.id}`} className="flex gap-2 px-3 py-2.5 hover:bg-muted/60 focus-visible:bg-muted/60">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-medium">{task.title}</span>
            {team && <TeamBadge team={team} className="shrink-0" />}
          </div>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">{children}</div>
        </div>
        {assignees.length > 0 && (
          <div className="flex shrink-0 -space-x-1 self-center">
            {assignees.slice(0, 3).map((p) => (
              <UserAvatar key={p.id} user={p} size="sm" />
            ))}
          </div>
        )}
      </Link>
    </li>
  );
}
