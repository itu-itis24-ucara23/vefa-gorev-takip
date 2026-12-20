import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isStatus, type TaskStatus } from "@/lib/tasks/types";
import { daysSince, daysUntil } from "@/lib/week";

export type StatusCounts = Record<TaskStatus, number>;

export type AttentionTask = {
  id: string;
  teamId: string;
  title: string;
  status: TaskStatus;
  weekStart: string;
  dueDate: string | null;
  waitingNote: string | null;
  assigneeIds: string[];
};

export type DashboardData = {
  /** Seçili haftada ekip başına durum sayıları */
  countsByTeam: Record<string, StatusCounts>;
  /** Seçili haftada kişi başına açık görev sayıları (duruma göre) */
  openByUser: Record<string, StatusCounts>;
  overdue: (AttentionTask & { daysLate: number })[];
  longWaiting: (AttentionTask & { waitingDays: number })[];
  unassigned: AttentionTask[];
};

export const LONG_WAITING_DAYS = 7;

export function emptyCounts(): StatusCounts {
  return { not_started: 0, in_progress: 0, waiting: 0, done: 0 };
}

type OpenRow = {
  id: string;
  team_id: string;
  title: string;
  status: string;
  week_start: string;
  due_date: string | null;
  waiting_note: string | null;
  created_at: string;
  task_assignees: { user_id: string }[];
};

/**
 * Özet paneli verisi. Görünürlük yine RLS ile sınırlıdır; `teamIds` yalnızca hangi
 * ekiplerin gösterileceğini seçer (admin: hepsi, lider: liderliğini yaptığı ekipler).
 */
export async function getDashboard(teamIds: string[], weekStart: string): Promise<DashboardData> {
  const supabase = await createClient();
  if (teamIds.length === 0) {
    return { countsByTeam: {}, openByUser: {}, overdue: [], longWaiting: [], unassigned: [] };
  }

  const [week, open] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, team_id, status, task_assignees(user_id)")
      .in("team_id", teamIds)
      .eq("week_start", weekStart)
      .limit(2000),
    supabase
      .from("tasks")
      .select(
        "id, team_id, title, status, week_start, due_date, waiting_note, created_at, task_assignees(user_id)",
      )
      .in("team_id", teamIds)
      .neq("status", "done")
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("week_start", { ascending: false })
      .limit(2000),
  ]);
  if (week.error) throw new Error(week.error.message);
  if (open.error) throw new Error(open.error.message);

  // Ekip kartları ve kişi yükü: seçili hafta
  const countsByTeam: Record<string, StatusCounts> = {};
  for (const id of teamIds) countsByTeam[id] = emptyCounts();
  const openByUser: Record<string, StatusCounts> = {};
  for (const row of week.data) {
    const status = isStatus(row.status) ? row.status : "not_started";
    countsByTeam[row.team_id] ??= emptyCounts();
    countsByTeam[row.team_id][status]++;
    if (status === "done") continue;
    for (const a of row.task_assignees) {
      openByUser[a.user_id] ??= emptyCounts();
      openByUser[a.user_id][status]++;
    }
  }

  // Dikkat gerektirenler: tüm haftalardaki bitmemiş görevler
  const rows = open.data as OpenRow[];
  const toTask = (r: OpenRow): AttentionTask => ({
    id: r.id,
    teamId: r.team_id,
    title: r.title,
    status: isStatus(r.status) ? r.status : "not_started",
    weekStart: r.week_start,
    dueDate: r.due_date,
    waitingNote: r.waiting_note,
    assigneeIds: r.task_assignees.map((a) => a.user_id),
  });

  const overdue = rows
    .filter((r) => r.due_date && daysUntil(r.due_date) < 0)
    .map((r) => ({ ...toTask(r), daysLate: -daysUntil(r.due_date!) }));

  const unassigned = rows.filter((r) => r.task_assignees.length === 0).map(toTask);

  const waitingRows = rows.filter((r) => r.status === "waiting");
  const since = await waitingSince(waitingRows);
  const longWaiting = waitingRows
    .map((r) => ({ ...toTask(r), waitingDays: daysSince(since.get(r.id) ?? r.created_at) }))
    .filter((r) => r.waitingDays > LONG_WAITING_DAYS)
    .sort((a, b) => b.waitingDays - a.waitingDays);

  return { countsByTeam, openByUser, overdue, longWaiting, unassigned };
}

/**
 * Görevin en son ne zaman "Bekliyor"a girdiğini task_events'ten bulur:
 * durumu waiting yapan son status_changed olayı, yoksa waiting olarak oluşturulduğu an.
 */
async function waitingSince(rows: OpenRow[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (rows.length === 0) return result;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("task_events")
    .select("task_id, event_type, to_value, created_at")
    .in(
      "task_id",
      rows.map((r) => r.id),
    )
    .in("event_type", ["status_changed", "created"])
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw new Error(error.message);

  for (const e of data) {
    if (!e.task_id || result.has(e.task_id)) continue;
    const to = e.to_value as { status?: unknown } | null;
    if (to?.status === "waiting") result.set(e.task_id, e.created_at);
  }
  return result;
}
