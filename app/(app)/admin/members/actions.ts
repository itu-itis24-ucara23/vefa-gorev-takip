"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { t } from "@/lib/i18n/tr";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { error?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Her action kendi yetkisini doğrular; asıl koruma yine de RLS'tedir. */
async function adminContext() {
  const user = await getCurrentUser();
  if (!user || user.status !== "active" || !user.isAdmin) return null;
  return { user, supabase: await createClient() };
}

function done(error: { message: string } | null): ActionResult {
  if (error) {
    console.error(error.message);
    return { error: t.common.error };
  }
  revalidatePath("/admin/members");
  return {};
}

export async function setMemberStatus(
  userId: string,
  status: "active" | "disabled",
): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx) return { error: t.common.forbidden };
  if (!UUID_RE.test(userId) || !["active", "disabled"].includes(status)) {
    return { error: t.common.error };
  }
  if (userId === ctx.user.id) return { error: t.members.cannotChangeSelf };

  const { error } = await ctx.supabase.from("profiles").update({ status }).eq("id", userId);
  return done(error);
}

export async function setAdmin(userId: string, isAdmin: boolean): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx) return { error: t.common.forbidden };
  if (!UUID_RE.test(userId)) return { error: t.common.error };
  if (userId === ctx.user.id) return { error: t.members.cannotChangeSelf };

  const { error } = await ctx.supabase
    .from("profiles")
    .update({ is_admin: isAdmin })
    .eq("id", userId);
  return done(error);
}

/** role = null → kişiyi ekipten çıkarır */
export async function setTeamRole(
  userId: string,
  teamId: string,
  role: "leader" | "member" | null,
): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx) return { error: t.common.forbidden };
  if (!UUID_RE.test(userId) || !UUID_RE.test(teamId)) return { error: t.common.error };
  if (role !== null && role !== "leader" && role !== "member") return { error: t.common.error };

  const { error } =
    role === null
      ? await ctx.supabase
          .from("team_members")
          .delete()
          .eq("user_id", userId)
          .eq("team_id", teamId)
      : await ctx.supabase
          .from("team_members")
          .upsert({ user_id: userId, team_id: teamId, role }, { onConflict: "team_id,user_id" });
  return done(error);
}
