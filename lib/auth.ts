import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { sortTeams } from "@/lib/teams";
import type { CurrentUser, ProfileStatus, TeamRole } from "@/lib/permissions";

/**
 * Oturumdaki kullanıcıyı profil ve ekip üyelikleriyle döndürür.
 * Aynı istek içinde tekrar çağrılırsa önbellekten gelir.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "id, email, full_name, avatar_url, is_admin, status, team_members(role, teams(id, name, slug, color))",
    )
    .eq("id", userId)
    .maybeSingle();

  if (!profile) return null;

  const teams = sortTeams(
    (profile.team_members ?? [])
      .filter((tm) => tm.teams)
      .map((tm) => ({
        id: tm.teams!.id,
        name: tm.teams!.name,
        slug: tm.teams!.slug,
        color: tm.teams!.color,
        role: tm.role as TeamRole,
      })),
  );

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    avatarUrl: profile.avatar_url,
    isAdmin: profile.is_admin,
    status: profile.status as ProfileStatus,
    teams,
  };
});

/** Oturum yoksa /login'e yönlendirir. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Onaylı değilse /pending'e yönlendirir. */
export async function requireActiveUser(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.status !== "active") redirect("/pending");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireActiveUser();
  if (!user.isAdmin) redirect("/board");
  return user;
}

/**
 * INITIAL_ADMIN_EMAIL ile eşleşen kullanıcı ilk girişinde (status = 'pending')
 * otomatik kaptan yapılır. Devre dışı bırakılmış bir hesap yeniden yükseltilmez.
 */
export async function promoteInitialAdmin(userId: string, email: string | undefined) {
  const initial = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  if (!initial || !email || email.trim().toLowerCase() !== initial) return;

  const admin = createAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({ is_admin: true, status: "active" })
    .eq("id", userId)
    .eq("status", "pending");
  if (error) console.error("İlk admin ataması başarısız:", error.message);
}
