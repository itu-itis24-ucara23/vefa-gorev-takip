"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { t } from "@/lib/i18n/tr";
import { canManageTeam } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { addWeeks, isValidDay, weekStartOf } from "@/lib/week";
import { getBlockCandidates } from "./queries";
import { isStatus, type TaskRef, type TaskStatus } from "./types";

/**
 * Görev işlemleri. Her action girdiyi doğrular ve kullanıcının kendi oturumuyla
 * (RLS altında) çalışır; asıl yetki kontrolü veritabanındadır.
 */

export type TaskActionResult = { error?: string; id?: string };

export type TaskInput = {
  teamId: string;
  title: string;
  description: string;
  assigneeIds: string[];
  tagIds: string[];
  dueDate: string | null;
  weekStart: string;
};

export type NewTaskInput = TaskInput & {
  status: TaskStatus;
  waitingNote: string;
  outputNote: string;
  outputLinks: string[];
};

export type ProgressInput = {
  status: TaskStatus;
  waitingNote: string;
  blockedByTaskId: string | null;
  outputNote: string;
  outputLinks: string[];
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_TITLE = 200;
const MAX_TEXT = 10_000;

class InputError extends Error {}

async function context() {
  const user = await getCurrentUser();
  if (!user || user.status !== "active") return null;
  return { user, supabase: await createClient() };
}

function uuid(value: unknown): string {
  if (typeof value !== "string" || !UUID_RE.test(value)) throw new InputError(t.common.error);
  return value;
}

function uuids(value: unknown): string[] {
  if (!Array.isArray(value)) throw new InputError(t.common.error);
  return [...new Set(value.map(uuid))];
}

function text(value: unknown, max = MAX_TEXT): string | null {
  if (value == null) return null;
  if (typeof value !== "string") throw new InputError(t.common.error);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new InputError(t.task.errors.tooLong);
  return trimmed || null;
}

/** Linkleri temizler; şeması yoksa https:// ekler, yalnızca http(s) kabul eder. */
function links(value: unknown): string[] {
  if (!Array.isArray(value)) throw new InputError(t.common.error);
  const result: string[] = [];
  for (const raw of value) {
    if (typeof raw !== "string") throw new InputError(t.common.error);
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
    let url: URL;
    try {
      url = new URL(withScheme);
    } catch {
      throw new InputError(t.task.errors.invalidLink);
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new InputError(t.task.errors.invalidLink);
    }
    if (!result.includes(url.toString())) result.push(url.toString());
  }
  if (result.length > 20) throw new InputError(t.task.errors.tooLong);
  return result;
}

function parseTaskInput(input: TaskInput) {
  const title = text(input.title, MAX_TITLE);
  if (!title) throw new InputError(t.task.errors.titleRequired);
  if (!isValidDay(input.weekStart)) throw new InputError(t.common.error);
  if (input.dueDate !== null && !isValidDay(input.dueDate)) throw new InputError(t.common.error);
  return {
    teamId: uuid(input.teamId),
    title,
    description: text(input.description),
    assigneeIds: uuids(input.assigneeIds),
    tagIds: uuids(input.tagIds),
    dueDate: input.dueDate,
    weekStart: weekStartOf(input.weekStart),
  };
}

function parseProgress(input: Omit<ProgressInput, "blockedByTaskId"> & { blockedByTaskId?: string | null }) {
  if (!isStatus(input.status)) throw new InputError(t.common.error);
  const waitingNote = text(input.waitingNote);
  const outputNote = text(input.outputNote);
  const outputLinks = links(input.outputLinks);
  if (input.status === "waiting" && !waitingNote) {
    throw new InputError(t.task.errors.waitingNoteRequired);
  }
  if (input.status === "done" && !outputNote && outputLinks.length === 0) {
    throw new InputError(t.task.errors.outputRequired);
  }
  const blockedByTaskId =
    input.blockedByTaskId == null || input.blockedByTaskId === "" ? null : uuid(input.blockedByTaskId);
  return { status: input.status, waitingNote, outputNote, outputLinks, blockedByTaskId };
}

/** Veritabanı hatalarını kullanıcıya gösterilecek Türkçe mesaja çevirir. */
function dbError(error: { code?: string; message: string }): string {
  console.error("Görev işlemi hatası:", error.code, error.message);
  if (error.code === "42501") return t.common.forbidden;
  if (error.message.includes("tasks_waiting_requires_note")) return t.task.errors.waitingNoteRequired;
  if (error.message.includes("tasks_done_requires_output")) return t.task.errors.outputRequired;
  if (error.message.includes("tasks_not_blocked_by_self")) return t.task.errors.blockedBySelf;
  if (error.message.includes("Atanan kişi")) return t.task.errors.assigneeNotMember;
  if (error.message.includes("Etiket")) return t.task.errors.tagWrongTeam;
  return t.common.error;
}

function failure(err: unknown): TaskActionResult {
  if (err instanceof InputError) return { error: err.message };
  console.error(err);
  return { error: t.common.error };
}

function revalidate(taskId?: string) {
  revalidatePath("/board");
  revalidatePath("/my");
  if (taskId) revalidatePath(`/tasks/${taskId}`);
}

/** Atanan ve etiket listelerini istenen hale getirir (fazlaları siler, eksikleri ekler). */
async function syncRelations(
  supabase: Awaited<ReturnType<typeof createClient>>,
  taskId: string,
  assigneeIds: string[],
  tagIds: string[],
) {
  const [assigneesRes, tagsRes] = await Promise.all([
    supabase.from("task_assignees").select("user_id").eq("task_id", taskId),
    supabase.from("task_tags").select("tag_id").eq("task_id", taskId),
  ]);
  if (assigneesRes.error) return assigneesRes.error;
  if (tagsRes.error) return tagsRes.error;

  const currentAssignees = assigneesRes.data.map((r) => r.user_id);
  const currentTags = tagsRes.data.map((r) => r.tag_id);

  const removeAssignees = currentAssignees.filter((id) => !assigneeIds.includes(id));
  const addAssignees = assigneeIds.filter((id) => !currentAssignees.includes(id));
  const removeTags = currentTags.filter((id) => !tagIds.includes(id));
  const addTags = tagIds.filter((id) => !currentTags.includes(id));

  if (removeAssignees.length) {
    const { error } = await supabase
      .from("task_assignees")
      .delete()
      .eq("task_id", taskId)
      .in("user_id", removeAssignees);
    if (error) return error;
  }
  if (addAssignees.length) {
    const { error } = await supabase
      .from("task_assignees")
      .insert(addAssignees.map((user_id) => ({ task_id: taskId, user_id })));
    if (error) return error;
  }
  if (removeTags.length) {
    const { error } = await supabase
      .from("task_tags")
      .delete()
      .eq("task_id", taskId)
      .in("tag_id", removeTags);
    if (error) return error;
  }
  if (addTags.length) {
    const { error } = await supabase
      .from("task_tags")
      .insert(addTags.map((tag_id) => ({ task_id: taskId, tag_id })));
    if (error) return error;
  }
  return null;
}

export async function createTask(input: NewTaskInput): Promise<TaskActionResult> {
  const ctx = await context();
  if (!ctx) return { error: t.common.forbidden };
  try {
    const base = parseTaskInput(input);
    const progress = parseProgress({ ...input, blockedByTaskId: null });
    if (!canManageTeam(ctx.user, base.teamId)) return { error: t.common.forbidden };

    const { data, error } = await ctx.supabase
      .from("tasks")
      .insert({
        team_id: base.teamId,
        title: base.title,
        description: base.description,
        due_date: base.dueDate,
        week_start: base.weekStart,
        status: progress.status,
        waiting_note: progress.waitingNote,
        output_note: progress.outputNote,
        output_links: progress.outputLinks,
      })
      .select("id")
      .single();
    if (error) return { error: dbError(error) };

    const relError = await syncRelations(ctx.supabase, data.id, base.assigneeIds, base.tagIds);
    if (relError) {
      // Yarım kalmış görevi bırakma
      await ctx.supabase.from("tasks").delete().eq("id", data.id);
      return { error: dbError(relError) };
    }

    revalidate();
    return { id: data.id };
  } catch (err) {
    return failure(err);
  }
}

/** Admin/lider: başlık, açıklama, ekip, atananlar, etiketler, teslim tarihi, hafta. */
export async function updateTask(taskId: string, input: TaskInput): Promise<TaskActionResult> {
  const ctx = await context();
  if (!ctx) return { error: t.common.forbidden };
  try {
    const id = uuid(taskId);
    const base = parseTaskInput(input);

    const { data, error } = await ctx.supabase
      .from("tasks")
      .update({
        team_id: base.teamId,
        title: base.title,
        description: base.description,
        due_date: base.dueDate,
        week_start: base.weekStart,
      })
      .eq("id", id)
      .select("id");
    if (error) return { error: dbError(error) };
    if (data.length === 0) return { error: t.common.forbidden };

    const relError = await syncRelations(ctx.supabase, id, base.assigneeIds, base.tagIds);
    if (relError) return { error: dbError(relError) };

    revalidate(id);
    return { id };
  } catch (err) {
    return failure(err);
  }
}

/** Durum, bekleme notu, bağlı görev ve çıktı. Atanan üyeler de kullanabilir. */
export async function updateTaskProgress(
  taskId: string,
  input: ProgressInput,
): Promise<TaskActionResult> {
  const ctx = await context();
  if (!ctx) return { error: t.common.forbidden };
  try {
    const id = uuid(taskId);
    const progress = parseProgress(input);

    const { data, error } = await ctx.supabase
      .from("tasks")
      .update({
        status: progress.status,
        // "Bekliyor"dan çıkınca not silinmez (boş gelirse dokunulmaz); kartta gösterilmez.
        ...(progress.status === "waiting" || progress.waitingNote
          ? { waiting_note: progress.waitingNote }
          : {}),
        blocked_by_task_id: progress.blockedByTaskId,
        output_note: progress.outputNote,
        output_links: progress.outputLinks,
      })
      .eq("id", id)
      .select("id");
    if (error) return { error: dbError(error) };
    if (data.length === 0) return { error: t.common.forbidden };

    revalidate(id);
    return { id };
  } catch (err) {
    return failure(err);
  }
}

export type MoveInput = {
  status: TaskStatus;
  position: number;
  /** Bekliyor'a bırakılırken dialogdan gelir */
  waiting?: { waitingNote: string; blockedByTaskId: string | null };
  /** Tamamlandı'ya bırakılırken dialogdan gelir */
  output?: { outputNote: string; outputLinks: string[] };
};

/**
 * Sürükle-bırak: durum ve sütun içi sıra (+ dialogdan gelen bekleme/çıktı bilgisi).
 * Atanan üyeler de kullanabilir; kurallar (bekleme notu, çıktı) veritabanında da zorunlu.
 */
export async function moveTask(taskId: string, input: MoveInput): Promise<TaskActionResult> {
  const ctx = await context();
  if (!ctx) return { error: t.common.forbidden };
  try {
    const id = uuid(taskId);
    if (!isStatus(input?.status)) throw new InputError(t.common.error);
    if (typeof input.position !== "number" || !Number.isFinite(input.position)) {
      throw new InputError(t.common.error);
    }

    const update: {
      status: TaskStatus;
      position: number;
      waiting_note?: string | null;
      blocked_by_task_id?: string | null;
      output_note?: string | null;
      output_links?: string[];
    } = { status: input.status, position: input.position };

    if (input.waiting) {
      const note = text(input.waiting.waitingNote);
      if (!note) throw new InputError(t.task.errors.waitingNoteRequired);
      update.waiting_note = note;
      update.blocked_by_task_id =
        input.waiting.blockedByTaskId == null ? null : uuid(input.waiting.blockedByTaskId);
    }
    if (input.output) {
      update.output_note = text(input.output.outputNote);
      update.output_links = links(input.output.outputLinks);
      if (input.status === "done" && !update.output_note && update.output_links.length === 0) {
        throw new InputError(t.task.errors.outputRequired);
      }
    }

    const { data, error } = await ctx.supabase.from("tasks").update(update).eq("id", id).select("id");
    if (error) return { error: dbError(error) };
    if (data.length === 0) return { error: t.common.forbidden };

    revalidate(id);
    return { id };
  } catch (err) {
    return failure(err);
  }
}

/**
 * Haftayı devretme: seçilen, o haftadaki ve bitmemiş görevleri sonraki haftaya alır.
 * Yalnızca admin/lider (RLS + guard); `moved_week` olayı trigger ile yazılır.
 */
export async function moveTasksToNextWeek(
  taskIds: string[],
  fromWeek: string,
): Promise<TaskActionResult & { count?: number }> {
  const ctx = await context();
  if (!ctx) return { error: t.common.forbidden };
  try {
    const ids = uuids(taskIds);
    if (ids.length === 0 || ids.length > 500) throw new InputError(t.common.error);
    if (!isValidDay(fromWeek) || weekStartOf(fromWeek) !== fromWeek) throw new InputError(t.common.error);

    const { data, error } = await ctx.supabase
      .from("tasks")
      .update({ week_start: addWeeks(fromWeek, 1) })
      .in("id", ids)
      .eq("week_start", fromWeek)
      .neq("status", "done")
      .select("id");
    if (error) return { error: dbError(error) };
    if (data.length === 0) return { error: t.common.forbidden };

    revalidatePath("/board");
    revalidatePath("/my");
    return { count: data.length };
  } catch (err) {
    return failure(err);
  }
}

/** "Başka bir göreve bağlı" seçicisi için aynı ekibin bitmemiş görevleri. */
export async function listBlockCandidates(taskId: string): Promise<TaskRef[]> {
  const ctx = await context();
  if (!ctx || typeof taskId !== "string" || !UUID_RE.test(taskId)) return [];
  const { data } = await ctx.supabase.from("tasks").select("team_id").eq("id", taskId).maybeSingle();
  if (!data) return [];
  return getBlockCandidates(data.team_id, taskId);
}

export async function deleteTask(taskId: string): Promise<TaskActionResult> {
  const ctx = await context();
  if (!ctx) return { error: t.common.forbidden };
  try {
    const id = uuid(taskId);
    const { data, error } = await ctx.supabase.from("tasks").delete().eq("id", id).select("id");
    if (error) return { error: dbError(error) };
    if (data.length === 0) return { error: t.common.forbidden };
    revalidate(id);
    return {};
  } catch (err) {
    return failure(err);
  }
}
