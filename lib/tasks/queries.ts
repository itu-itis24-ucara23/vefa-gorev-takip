import "server-only";
import type { CurrentUser } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { sortTeams } from "@/lib/teams";
import {
  isStatus,
  type BoardTask,
  type Person,
  type TagInfo,
  type TaskDetail,
  type TaskEvent,
  type TaskHistory,
  type TaskRef,
  type TeamInfo,
  type TeamMemberInfo,
  type TeamOptions,
} from "./types";

const BOARD_COLUMNS =
  "id, team_id, title, status, waiting_note, blocked_by_task_id, due_date, week_start, position, output_note, output_links, task_assignees(user_id), task_tags(tag_id)";

type BoardRow = {
  id: string;
  team_id: string;
  title: string;
  status: string;
  waiting_note: string | null;
  blocked_by_task_id: string | null;
  due_date: string | null;
  week_start: string;
  position: number;
  output_note: string | null;
  output_links: string[];
  task_assignees: { user_id: string }[];
  task_tags: { tag_id: string }[];
};

function toBoardTask(row: BoardRow): BoardTask {
  return {
    id: row.id,
    teamId: row.team_id,
    title: row.title,
    status: isStatus(row.status) ? row.status : "not_started",
    waitingNote: row.waiting_note,
    dueDate: row.due_date,
    weekStart: row.week_start,
    position: row.position,
    blockedByTaskId: row.blocked_by_task_id,
    outputNote: row.output_note,
    outputLinks: row.output_links,
    hasOutput: !!row.output_note?.trim() || row.output_links.length > 0,
    assigneeIds: row.task_assignees.map((a) => a.user_id),
    tagIds: row.task_tags.map((t) => t.tag_id),
  };
}

function toPerson(p: {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
}): Person {
  return { id: p.id, email: p.email, fullName: p.full_name, avatarUrl: p.avatar_url };
}

function byName(a: Person, b: Person) {
  return (a.fullName ?? a.email).localeCompare(b.fullName ?? b.email, "tr");
}

/** Kullanıcının görebildiği ekipler (admin: hepsi), üyeleri ve etiketleri. */
export async function getTeamOptions(user: CurrentUser): Promise<TeamOptions> {
  const supabase = await createClient();

  let teams: TeamInfo[];
  if (user.isAdmin) {
    const { data, error } = await supabase.from("teams").select("id, name, slug, color");
    if (error) throw new Error(error.message);
    teams = sortTeams(data);
  } else {
    teams = user.teams.map(({ id, name, slug, color }) => ({ id, name, slug, color }));
  }
  const teamIds = teams.map((t) => t.id);
  if (teamIds.length === 0) return { teams, membersByTeam: {}, tagsByTeam: {} };

  const [membersRes, tagsRes] = await Promise.all([
    supabase
      .from("team_members")
      .select("team_id, role, profiles(id, email, full_name, avatar_url, status)")
      .in("team_id", teamIds),
    supabase.from("tags").select("id, team_id, name, color").in("team_id", teamIds).order("name"),
  ]);
  if (membersRes.error) throw new Error(membersRes.error.message);
  if (tagsRes.error) throw new Error(tagsRes.error.message);

  const membersByTeam: Record<string, TeamMemberInfo[]> = Object.fromEntries(
    teamIds.map((id) => [id, []]),
  );
  for (const m of membersRes.data) {
    if (!m.profiles) continue;
    membersByTeam[m.team_id]?.push({
      ...toPerson(m.profiles),
      role: m.role as TeamMemberInfo["role"],
      active: m.profiles.status === "active",
    });
  }
  for (const list of Object.values(membersByTeam)) list.sort(byName);

  const tagsByTeam: Record<string, TagInfo[]> = Object.fromEntries(teamIds.map((id) => [id, []]));
  for (const tag of tagsRes.data) {
    tagsByTeam[tag.team_id]?.push({
      id: tag.id,
      teamId: tag.team_id,
      name: tag.name,
      color: tag.color,
    });
  }

  return { teams, membersByTeam, tagsByTeam };
}

/** Tüm haftalar görünümünde en fazla bu kadar görev yüklenir (en yeni haftalardan). */
const ALL_WEEKS_LIMIT = 1000;

/** weekStart null ise tüm haftalar. */
export async function getBoardTasks(
  teamIds: string[],
  weekStart: string | null,
): Promise<BoardTask[]> {
  if (teamIds.length === 0) return [];
  const supabase = await createClient();
  let query = supabase.from("tasks").select(BOARD_COLUMNS).in("team_id", teamIds);
  query = weekStart
    ? query.eq("week_start", weekStart)
    : query.order("week_start", { ascending: false }).limit(ALL_WEEKS_LIMIT);
  const { data, error } = await query.order("position", { ascending: true });
  if (error) throw new Error(error.message);
  return (data as BoardRow[]).map(toBoardTask);
}

/** Kullanıcıya atanmış görevler (Görevlerim). */
export async function getMyTasks(userId: string): Promise<BoardTask[]> {
  const supabase = await createClient();
  const { data: links, error: linkError } = await supabase
    .from("task_assignees")
    .select("task_id")
    .eq("user_id", userId);
  if (linkError) throw new Error(linkError.message);
  const ids = links.map((l) => l.task_id);
  if (ids.length === 0) return [];

  const { data, error } = await supabase
    .from("tasks")
    .select(BOARD_COLUMNS)
    .in("id", ids)
    .order("week_start", { ascending: false })
    .order("position", { ascending: true })
    .limit(ALL_WEEKS_LIMIT);
  if (error) throw new Error(error.message);
  return (data as BoardRow[]).map(toBoardTask);
}

/**
 * Görevi tüm ayrıntılarıyla getirir. RLS görmesine izin vermiyorsa null döner.
 * Atananlar arasında artık ekipte olmayan/devre dışı kişiler de bulunabileceği için
 * profilleri ayrıca döndürülür.
 */
export async function getTaskDetail(
  id: string,
): Promise<{ task: TaskDetail; people: Person[]; history: TaskHistory } | null> {
  const supabase = await createClient();
  const [{ data, error }, history] = await Promise.all([
    supabase
    .from("tasks")
    .select(
      `${BOARD_COLUMNS}, description, completed_at, created_at, updated_at,
       blocked_by:blocked_by_task_id(id, title, status),
       creator:profiles!tasks_created_by_fkey(id, email, full_name, avatar_url),
       assignees:task_assignees(profiles(id, email, full_name, avatar_url))`,
      )
      .eq("id", id)
      .maybeSingle(),
    getTaskHistory(id),
  ]);
  if (error) throw new Error(error.message);
  if (!data) return null;

  const row = data as unknown as BoardRow & {
    description: string | null;
    completed_at: string | null;
    created_at: string;
    updated_at: string;
    blocked_by: { id: string; title: string; status: string } | null;
    creator: { id: string; email: string; full_name: string | null; avatar_url: string | null } | null;
    assignees: {
      profiles: { id: string; email: string; full_name: string | null; avatar_url: string | null } | null;
    }[];
  };

  const blockedBy: TaskRef | null = row.blocked_by
    ? {
        id: row.blocked_by.id,
        title: row.blocked_by.title,
        status: isStatus(row.blocked_by.status) ? row.blocked_by.status : "not_started",
      }
    : null;

  return {
    task: {
      ...toBoardTask(row),
      description: row.description,
      blockedBy,
      createdBy: row.creator ? toPerson(row.creator) : null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      completedAt: row.completed_at,
    },
    people: row.assignees.flatMap((a) => (a.profiles ? [toPerson(a.profiles)] : [])),
    history,
  };
}

/** Görevin geçmişi (eskiden yeniye). RLS görevi göremeyen kişiye boş liste döndürür. */
async function getTaskHistory(taskId: string): Promise<TaskHistory> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("task_events")
    .select("id, event_type, actor_id, from_value, to_value, created_at")
    .eq("task_id", taskId)
    .order("created_at")
    .order("id")
    .limit(500);
  if (error) throw new Error(error.message);

  const events: TaskEvent[] = data.map((e) => ({
    id: e.id,
    type: e.event_type,
    actorId: e.actor_id,
    from: asRecord(e.from_value),
    to: asRecord(e.to_value),
    createdAt: e.created_at,
  }));

  const ids = new Set<string>();
  for (const e of events) {
    if (e.actorId) ids.add(e.actorId);
    for (const v of [e.from?.user_id, e.to?.user_id]) if (typeof v === "string") ids.add(v);
  }
  const people: Record<string, Person> = {};
  if (ids.size > 0) {
    const { data: profiles, error: pErr } = await supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url")
      .in("id", [...ids]);
    if (pErr) throw new Error(pErr.message);
    for (const p of profiles) people[p.id] = toPerson(p);
  }
  return { events, people };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** "Başka bir göreve bağlı" seçicisi için aynı ekibin bitmemiş görevleri. */
export async function getBlockCandidates(teamId: string, excludeId: string): Promise<TaskRef[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, title, status")
    .eq("team_id", teamId)
    .neq("id", excludeId)
    .neq("status", "done")
    .order("week_start", { ascending: false })
    .order("title")
    .limit(200);
  if (error) throw new Error(error.message);
  return data.map((r) => ({
    id: r.id,
    title: r.title,
    status: isStatus(r.status) ? r.status : "not_started",
  }));
}
