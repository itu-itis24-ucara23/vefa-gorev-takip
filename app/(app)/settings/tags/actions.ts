"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { t } from "@/lib/i18n/tr";
import { canManageTeam } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export type TagActionResult = { error?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const MAX_NAME = 40;

/** Arayüz kontrolü; asıl yetki tags tablosunun RLS politikalarındadır (admin + o ekibin lideri). */
async function context() {
  const user = await getCurrentUser();
  if (!user || user.status !== "active") return null;
  return { user, supabase: await createClient() };
}

function validate(name: unknown, color: unknown): { name: string; color: string | null } | string {
  if (typeof name !== "string" || name.trim() === "") return t.tags.errors.nameRequired;
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (trimmed.length > MAX_NAME) return t.tags.errors.nameTooLong;
  if (color !== null && (typeof color !== "string" || !COLOR_RE.test(color))) return t.tags.errors.invalidColor;
  return { name: trimmed, color: color ? color.toLowerCase() : null };
}

function fail(error: { code?: string; message: string }): TagActionResult {
  if (error.code === "23505") return { error: t.tags.errors.duplicate };
  if (error.code === "42501") return { error: t.common.forbidden };
  console.error(error.message);
  return { error: t.common.error };
}

function refresh() {
  revalidatePath("/settings/tags");
  revalidatePath("/board");
}

export async function createTag(teamId: string, name: string, color: string | null): Promise<TagActionResult> {
  const ctx = await context();
  if (!ctx) return { error: t.common.forbidden };
  if (typeof teamId !== "string" || !UUID_RE.test(teamId)) return { error: t.common.error };
  if (!canManageTeam(ctx.user, teamId)) return { error: t.common.forbidden };
  const v = validate(name, color);
  if (typeof v === "string") return { error: v };

  const { error } = await ctx.supabase.from("tags").insert({ team_id: teamId, name: v.name, color: v.color });
  if (error) return fail(error);
  refresh();
  return {};
}

export async function updateTag(id: string, name: string, color: string | null): Promise<TagActionResult> {
  const ctx = await context();
  if (!ctx) return { error: t.common.forbidden };
  if (typeof id !== "string" || !UUID_RE.test(id)) return { error: t.common.error };
  const v = validate(name, color);
  if (typeof v === "string") return { error: v };

  const { data, error } = await ctx.supabase
    .from("tags")
    .update({ name: v.name, color: v.color })
    .eq("id", id)
    .select("id");
  if (error) return fail(error);
  if (data.length === 0) return { error: t.common.forbidden };
  refresh();
  return {};
}

export async function deleteTag(id: string): Promise<TagActionResult> {
  const ctx = await context();
  if (!ctx) return { error: t.common.forbidden };
  if (typeof id !== "string" || !UUID_RE.test(id)) return { error: t.common.error };

  const { data, error } = await ctx.supabase.from("tags").delete().eq("id", id).select("id");
  if (error) return fail(error);
  if (data.length === 0) return { error: t.common.forbidden };
  refresh();
  return {};
}
